import { requireSupabase } from '../lib/supabase';
import type {
  Channel,
  ChannelPost,
  ChannelPostComment,
  ChannelPostReaction,
} from '../types';
import {
  normalizeChannelHandle,
  validateChannelHandle,
  validateChannelTitle,
} from '../utils/validators';

interface RawChannelRow {
  id: string;
  owner_id: string;
  title: string;
  handle: string;
  description: string;
  avatar_url: string | null;
  cover_url: string | null;
  allow_comments: boolean;
  is_verified?: boolean;
  pinned_post_id: string | null;
  created_at: string;
  updated_at: string;
  owner:
    | {
        id: string;
        username: string | null;
        full_name: string;
        avatar_url: string | null;
      }
    | Array<{
        id: string;
        username: string | null;
        full_name: string;
        avatar_url: string | null;
      }>;
  channel_subscribers?: Array<{ count: number }>;
}

interface RawChannelPostRow {
  id: string;
  channel_id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  views_count: number;
  created_at: string;
  updated_at: string;
  channel_post_comments?: Array<{ count: number }>;
}

const CHANNEL_SELECT = `
  id, owner_id, title, handle, description, avatar_url, cover_url, allow_comments, is_verified, pinned_post_id, created_at, updated_at,
  owner:profiles!channels_owner_id_fkey(id, username, full_name, avatar_url),
  channel_subscribers(count)
`;

const CHANNEL_SELECT_LEGACY = `
  id, owner_id, title, handle, description, avatar_url, cover_url, allow_comments, pinned_post_id, created_at, updated_at,
  owner:profiles!channels_owner_id_fkey(id, username, full_name, avatar_url),
  channel_subscribers(count)
`;

function isVerifiedColumnMissing(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const msg = 'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return code === '42703' || msg.includes('is_verified');
}

const CHANNEL_POST_SELECT = `
  id, channel_id, author_id, content, image_url, audio_url, audio_title, views_count, created_at, updated_at,
  channel_post_comments(count)
`;

export function isChannelsSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const message =
    'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (message.includes('channels') &&
      (message.includes('does not exist') ||
        message.includes('could not find the table') ||
        message.includes('schema cache')))
  );
}

async function hydrateChannels(
  rows: RawChannelRow[],
  currentUserId: string
): Promise<Channel[]> {
  if (rows.length === 0) return [];
  const supabase = requireSupabase();
  const channelIds = rows.map((r) => r.id);

  const [mySubsRes, recentPostsRes] = await Promise.all([
    supabase
      .from('channel_subscribers')
      .select('channel_id')
      .eq('user_id', currentUserId)
      .in('channel_id', channelIds),
    supabase
      .from('channel_posts')
      .select('id, channel_id, content, image_url, audio_url, created_at')
      .in('channel_id', channelIds)
      .order('created_at', { ascending: false })
      .limit(Math.max(40, channelIds.length * 4)),
  ]);

  if (mySubsRes.error) throw mySubsRes.error;
  if (recentPostsRes.error) throw recentPostsRes.error;

  const subscribedIds = new Set(
    (mySubsRes.data || []).map((item) => (item as { channel_id: string }).channel_id)
  );

  const lastPostMap = new Map<string, Channel['last_post']>();
  for (const postRow of (recentPostsRes.data || []) as Array<{
    id: string;
    channel_id: string;
    content: string;
    image_url: string | null;
    audio_url: string | null;
    created_at: string;
  }>) {
    if (!lastPostMap.has(postRow.channel_id)) {
      lastPostMap.set(postRow.channel_id, {
        id: postRow.id,
        content: postRow.content,
        image_url: postRow.image_url,
        audio_url: postRow.audio_url,
        created_at: postRow.created_at,
      });
    }
  }

  return rows.map((row) => {
    const ownerObj = Array.isArray(row.owner) ? row.owner[0] : row.owner;
    return {
      id: row.id,
      owner_id: row.owner_id,
      title: row.title,
      handle: row.handle,
      description: row.description,
      avatar_url: row.avatar_url,
      cover_url: row.cover_url,
      allow_comments: row.allow_comments,
      is_verified: Boolean(row.is_verified),
      pinned_post_id: row.pinned_post_id,
      created_at: row.created_at,
      updated_at: row.updated_at,
      owner: ownerObj || {
        id: row.owner_id,
        username: null,
        full_name: 'Автор канала',
        avatar_url: null,
      },
      subscribers_count: row.channel_subscribers?.[0]?.count ?? 0,
      is_subscribed: subscribedIds.has(row.id),
      last_post: lastPostMap.get(row.id) ?? null,
    };
  });
}

export async function fetchChannels(currentUserId: string): Promise<Channel[]> {
  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('channels')
    .select(CHANNEL_SELECT)
    .order('updated_at', { ascending: false })
    .limit(120);

  if (error && isVerifiedColumnMissing(error)) {
    const fallback = await supabase
      .from('channels')
      .select(CHANNEL_SELECT_LEGACY)
      .order('updated_at', { ascending: false })
      .limit(120);
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw error;
  return hydrateChannels((data || []) as unknown as RawChannelRow[], currentUserId);
}

export async function fetchChannelById(
  channelId: string,
  currentUserId: string
): Promise<Channel | null> {
  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('channels')
    .select(CHANNEL_SELECT)
    .eq('id', channelId)
    .maybeSingle();

  if (error && isVerifiedColumnMissing(error)) {
    const fallback = await supabase
      .from('channels')
      .select(CHANNEL_SELECT_LEGACY)
      .eq('id', channelId)
      .maybeSingle();
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw error;
  if (!data) return null;
  const hydrated = await hydrateChannels([data as unknown as RawChannelRow], currentUserId);
  return hydrated[0] || null;
}

export async function fetchChannelByHandle(
  handle: string,
  currentUserId: string
): Promise<Channel | null> {
  const normalized = normalizeChannelHandle(handle);
  if (!normalized) return null;
  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('channels')
    .select(CHANNEL_SELECT)
    .ilike('handle', normalized)
    .maybeSingle();

  if (error && isVerifiedColumnMissing(error)) {
    const fallback = await supabase
      .from('channels')
      .select(CHANNEL_SELECT_LEGACY)
      .ilike('handle', normalized)
      .maybeSingle();
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw error;
  if (!data) return null;
  const hydrated = await hydrateChannels([data as unknown as RawChannelRow], currentUserId);
  return hydrated[0] || null;
}

export async function isChannelHandleAvailable(
  handle: string,
  excludeChannelId?: string
): Promise<boolean> {
  const normalized = normalizeChannelHandle(handle);
  if (!normalized) return false;
  const supabase = requireSupabase();
  let query = supabase
    .from('channels')
    .select('id')
    .ilike('handle', normalized)
    .limit(1);

  if (excludeChannelId) {
    query = query.neq('id', excludeChannelId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return !data || data.length === 0;
}

export async function createChannel(params: {
  ownerId: string;
  title: string;
  handle: string;
  description?: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  allowComments?: boolean;
}): Promise<Channel> {
  const titleErr = validateChannelTitle(params.title);
  if (titleErr) throw new Error(titleErr);

  const handleErr = validateChannelHandle(params.handle);
  if (handleErr) throw new Error(handleErr);

  const description = (params.description || '').trim();
  if (description.length > 400) {
    throw new Error('Описание канала не должно превышать 400 символов');
  }

  const normalizedHandle = normalizeChannelHandle(params.handle);
  const supabase = requireSupabase();

  const payload = {
    owner_id: params.ownerId,
    title: params.title.trim(),
    handle: normalizedHandle,
    description,
    avatar_url: params.avatarUrl ?? null,
    cover_url: params.coverUrl ?? null,
    allow_comments: params.allowComments ?? true,
  };

  let { data, error } = await supabase
    .from('channels')
    .insert(payload)
    .select(CHANNEL_SELECT)
    .single();

  if (error && isVerifiedColumnMissing(error)) {
    const fallback = await supabase
      .from('channels')
      .insert(payload)
      .select(CHANNEL_SELECT_LEGACY)
      .single();
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw error;
  const hydrated = await hydrateChannels([data as unknown as RawChannelRow], params.ownerId);
  return {
    ...hydrated[0],
    subscribers_count: Math.max(1, hydrated[0].subscribers_count),
    is_subscribed: true,
  };
}

export async function updateChannel(params: {
  channelId: string;
  currentUserId: string;
  title: string;
  handle: string;
  description: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  allowComments: boolean;
}): Promise<Channel> {
  const titleErr = validateChannelTitle(params.title);
  if (titleErr) throw new Error(titleErr);

  const handleErr = validateChannelHandle(params.handle);
  if (handleErr) throw new Error(handleErr);

  const description = params.description.trim();
  if (description.length > 400) {
    throw new Error('Описание канала не должно превышать 400 символов');
  }

  const supabase = requireSupabase();
  const payload = {
    title: params.title.trim(),
    handle: normalizeChannelHandle(params.handle),
    description,
    avatar_url: params.avatarUrl,
    cover_url: params.coverUrl,
    allow_comments: params.allowComments,
  };

  let { data, error } = await supabase
    .from('channels')
    .update(payload)
    .eq('id', params.channelId)
    .select(CHANNEL_SELECT)
    .single();

  if (error && isVerifiedColumnMissing(error)) {
    const fallback = await supabase
      .from('channels')
      .update(payload)
      .eq('id', params.channelId)
      .select(CHANNEL_SELECT_LEGACY)
      .single();
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw error;
  const hydrated = await hydrateChannels(
    [data as unknown as RawChannelRow],
    params.currentUserId
  );
  return hydrated[0];
}

export async function deleteChannel(channelId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('channels').delete().eq('id', channelId);
  if (error) throw error;
}

export async function pinChannelPost(
  channelId: string,
  postId: string | null
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('channels')
    .update({ pinned_post_id: postId })
    .eq('id', channelId);
  if (error) throw error;
}

export async function toggleChannelSubscription(
  channelId: string,
  userId: string,
  currentlySubscribed: boolean
): Promise<boolean> {
  const supabase = requireSupabase();
  if (currentlySubscribed) {
    const { error } = await supabase
      .from('channel_subscribers')
      .delete()
      .eq('channel_id', channelId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  }

  const { error } = await supabase
    .from('channel_subscribers')
    .insert({ channel_id: channelId, user_id: userId });
  if (error && error.code !== '23505') {
    throw error;
  }
  return true;
}

async function hydrateChannelPosts(rows: RawChannelPostRow[]): Promise<ChannelPost[]> {
  if (rows.length === 0) return [];
  const supabase = requireSupabase();
  const postIds = rows.map((r) => r.id);

  const { data: reactionsData, error: reactErr } = await supabase
    .from('channel_post_reactions')
    .select('id, post_id, user_id, emoji, created_at')
    .in('post_id', postIds)
    .order('created_at', { ascending: true });

  if (reactErr) throw reactErr;

  const reactionsByPost = new Map<string, ChannelPostReaction[]>();
  for (const r of (reactionsData || []) as ChannelPostReaction[]) {
    const list = reactionsByPost.get(r.post_id) || [];
    list.push(r);
    reactionsByPost.set(r.post_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    channel_id: row.channel_id,
    author_id: row.author_id,
    content: row.content,
    image_url: row.image_url,
    audio_url: row.audio_url,
    audio_title: row.audio_title,
    views_count: row.views_count ?? 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
    comments_count: row.channel_post_comments?.[0]?.count ?? 0,
    reactions: reactionsByPost.get(row.id) || [],
  }));
}

export async function fetchChannelPosts(channelId: string): Promise<ChannelPost[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('channel_posts')
    .select(CHANNEL_POST_SELECT)
    .eq('channel_id', channelId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) throw error;
  return hydrateChannelPosts((data || []) as unknown as RawChannelPostRow[]);
}

export async function recordChannelPostViews(postIds: string[]): Promise<void> {
  if (postIds.length === 0) return;
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('record_channel_post_views', {
    p_post_ids: postIds,
  });
  if (error) {
    // Просмотры учитываются фоново; не блокируем чтение канала
    console.warn('Не удалось записать просмотры канала:', error.message);
  }
}

export async function createChannelPost(params: {
  channelId: string;
  authorId: string;
  content: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  audioTitle?: string | null;
}): Promise<ChannelPost> {
  const trimmed = params.content.trim();
  const imageUrl = params.imageUrl ?? null;
  const audioUrl = params.audioUrl ?? null;
  const audioTitle = params.audioTitle ?? null;

  if (!trimmed && !imageUrl && !audioUrl) {
    throw new Error('Добавьте текст, фото или MP3-файл для публикации в канале');
  }
  if (trimmed.length > 4000) {
    throw new Error('Пост канала не должен превышать 4000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('channel_posts')
    .insert({
      channel_id: params.channelId,
      author_id: params.authorId,
      content: trimmed,
      image_url: imageUrl,
      audio_url: audioUrl,
      audio_title: audioTitle,
    })
    .select(CHANNEL_POST_SELECT)
    .single();

  if (error) throw error;
  const hydrated = await hydrateChannelPosts([data as unknown as RawChannelPostRow]);
  return hydrated[0];
}

export async function updateChannelPost(params: {
  postId: string;
  content: string;
}): Promise<ChannelPost> {
  const trimmed = params.content.trim();
  if (trimmed.length > 4000) {
    throw new Error('Пост канала не должен превышать 4000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('channel_posts')
    .update({ content: trimmed })
    .eq('id', params.postId)
    .select(CHANNEL_POST_SELECT)
    .single();

  if (error) throw error;
  const hydrated = await hydrateChannelPosts([data as unknown as RawChannelPostRow]);
  return hydrated[0];
}

export async function deleteChannelPost(postId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('channel_posts').delete().eq('id', postId);
  if (error) throw error;
}

export async function toggleChannelPostReaction(params: {
  postId: string;
  userId: string;
  emoji: string;
  hasReacted: boolean;
}): Promise<ChannelPostReaction | null> {
  const supabase = requireSupabase();
  if (params.hasReacted) {
    const { error } = await supabase
      .from('channel_post_reactions')
      .delete()
      .eq('post_id', params.postId)
      .eq('user_id', params.userId)
      .eq('emoji', params.emoji);
    if (error) throw error;
    return null;
  }

  const { data, error } = await supabase
    .from('channel_post_reactions')
    .insert({
      post_id: params.postId,
      user_id: params.userId,
      emoji: params.emoji,
    })
    .select('id, post_id, user_id, emoji, created_at')
    .single();

  if (error) {
    if (error.code === '23505') return null;
    throw error;
  }
  return data as ChannelPostReaction;
}

export async function fetchChannelComments(
  postId: string
): Promise<ChannelPostComment[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('channel_post_comments')
    .select(
      `
      id, post_id, author_id, content, created_at,
      author:profiles!channel_post_comments_author_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (
    (data || []) as unknown as Array<
      ChannelPostComment & {
        author: ChannelPostComment['author'] | ChannelPostComment['author'][];
      }
    >
  ).map((row) => ({
    ...row,
    author: Array.isArray(row.author) ? row.author[0] : row.author,
  }));
}

export async function createChannelComment(
  postId: string,
  authorId: string,
  content: string
): Promise<ChannelPostComment> {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Введите текст комментария');
  }
  if (trimmed.length > 1000) {
    throw new Error('Комментарий не должен превышать 1000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('channel_post_comments')
    .insert({ post_id: postId, author_id: authorId, content: trimmed })
    .select(
      `
      id, post_id, author_id, content, created_at,
      author:profiles!channel_post_comments_author_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .single();

  if (error) throw error;
  const typed = data as unknown as ChannelPostComment & {
    author: ChannelPostComment['author'] | ChannelPostComment['author'][];
  };
  return {
    ...typed,
    author: Array.isArray(typed.author) ? typed.author[0] : typed.author,
  };
}

export async function deleteChannelComment(commentId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('channel_post_comments')
    .delete()
    .eq('id', commentId);
  if (error) throw error;
}
