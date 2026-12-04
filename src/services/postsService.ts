import { requireSupabase } from '../lib/supabase';
import type { Comment, EmbeddedPost, FeedScope, FeedSort, Post } from '../types';

export interface RawPostRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  repost_of_id: string | null;
  created_at: string;
  updated_at: string;
  author:
    | {
        id: string;
        username: string | null;
        full_name: string;
        avatar_url: string | null;
        is_verified?: boolean;
        active_frame?: Post['author']['active_frame'];
      }
    | Array<{
        id: string;
        username: string | null;
        full_name: string;
        avatar_url: string | null;
        is_verified?: boolean;
        active_frame?: Post['author']['active_frame'];
      }>;
  likes: Array<{ count: number }>;
  comments: Array<{ count: number }>;
}

const POST_SELECT = `
  id, author_id, content, image_url, audio_url, audio_title, repost_of_id, created_at, updated_at,
  author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url, is_verified, active_frame),
  likes(count),
  comments(count)
`;

const POST_SELECT_LEGACY = `
  id, author_id, content, image_url, audio_url, audio_title, repost_of_id, created_at, updated_at,
  author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
  likes(count),
  comments(count)
`;

export async function hydratePosts(
  rows: RawPostRow[],
  currentUserId: string
): Promise<Post[]> {
  if (rows.length === 0) return [];
  const supabase = requireSupabase();
  const postIds = rows.map((r) => r.id);
  const repostTargetIds = Array.from(
    new Set(rows.map((r) => r.repost_of_id).filter((id): id is string => Boolean(id)))
  );

  const [myLikesRes, repostsCountRes, embeddedRes] = await Promise.all([
    supabase
      .from('likes')
      .select('post_id')
      .eq('user_id', currentUserId)
      .in('post_id', postIds),
    supabase
      .from('posts')
      .select('repost_of_id')
      .in('repost_of_id', postIds),
    repostTargetIds.length > 0
      ? supabase
          .from('posts')
          .select(
            `
            id, author_id, content, image_url, audio_url, audio_title, created_at,
            author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url)
          `
          )
          .in('id', repostTargetIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (myLikesRes.error) throw myLikesRes.error;
  if (repostsCountRes.error) throw repostsCountRes.error;
  if (embeddedRes.error) throw embeddedRes.error;

  const likedPostIds = new Set((myLikesRes.data || []).map((item) => item.post_id));

  const repostCountMap = new Map<string, number>();
  for (const row of repostsCountRes.data || []) {
    const targetId = (row as { repost_of_id: string | null }).repost_of_id;
    if (targetId) {
      repostCountMap.set(targetId, (repostCountMap.get(targetId) || 0) + 1);
    }
  }

  const embeddedMap = new Map<string, EmbeddedPost>();
  for (const item of (embeddedRes.data || []) as unknown as Array<{
    id: string;
    author_id: string;
    content: string;
    image_url: string | null;
    audio_url: string | null;
    audio_title: string | null;
    created_at: string;
    author: EmbeddedPost['author'] | EmbeddedPost['author'][];
  }>) {
    embeddedMap.set(item.id, {
      id: item.id,
      author_id: item.author_id,
      content: item.content,
      image_url: item.image_url,
      audio_url: item.audio_url,
      audio_title: item.audio_title,
      created_at: item.created_at,
      author: Array.isArray(item.author) ? item.author[0] : item.author,
    });
  }

  return rows.map((row) => {
    const authorObj = Array.isArray(row.author) ? row.author[0] : row.author;
    return {
      id: row.id,
      author_id: row.author_id,
      content: row.content,
      image_url: row.image_url,
      audio_url: row.audio_url,
      audio_title: row.audio_title,
      repost_of_id: row.repost_of_id,
      repost_of: row.repost_of_id ? embeddedMap.get(row.repost_of_id) || null : null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      author: authorObj || {
        id: row.author_id,
        username: null,
        full_name: 'Пользователь',
        avatar_url: null,
      },
      likes_count: row.likes?.[0]?.count ?? 0,
      comments_count: row.comments?.[0]?.count ?? 0,
      reposts_count: repostCountMap.get(row.id) ?? 0,
      liked_by_me: likedPostIds.has(row.id),
    };
  });
}

export async function fetchFeedPosts(params: {
  currentUserId: string;
  scope: FeedScope;
  sort: FeedSort;
  page: number;
  pageSize?: number;
  authorId?: string;
}): Promise<{ posts: Post[]; hasMore: boolean }> {
  const { currentUserId, scope, sort, page, pageSize = 10, authorId } = params;
  const supabase = requireSupabase();

  let allowedAuthorIds: string[] | null = null;

  if (authorId) {
    allowedAuthorIds = [authorId];
  } else if (scope === 'following') {
    const { data: follows, error: followsErr } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', currentUserId);

    if (followsErr) throw followsErr;
    const ids = (follows || []).map((f) => f.following_id);
    ids.push(currentUserId);
    allowedAuthorIds = ids;
  }

  const from = page * pageSize;
  const to = from + pageSize;

  let query = supabase
    .from('posts')
    .select(POST_SELECT)
    .order('created_at', { ascending: sort === 'oldest' })
    .range(from, to);

  if (allowedAuthorIds) {
    query = query.in('author_id', allowedAuthorIds);
  }

  let { data, error } = await query;
  if (error && (error.code === '42703' || error.message?.includes('is_verified'))) {
    let legacyQuery = supabase
      .from('posts')
      .select(POST_SELECT_LEGACY)
      .order('created_at', { ascending: sort === 'oldest' })
      .range(from, to);
    if (allowedAuthorIds) {
      legacyQuery = legacyQuery.in('author_id', allowedAuthorIds);
    }
    const retry = await legacyQuery;
    data = retry.data as typeof data;
    error = retry.error;
  }
  if (error) throw error;

  const rawRows = (data || []) as unknown as RawPostRow[];
  const hasMore = rawRows.length > pageSize;
  const sliced = hasMore ? rawRows.slice(0, pageSize) : rawRows;
  const posts = await hydratePosts(sliced, currentUserId);

  return { posts, hasMore };
}

export async function fetchPostById(
  postId: string,
  currentUserId: string
): Promise<Post | null> {
  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('posts')
    .select(POST_SELECT)
    .eq('id', postId)
    .maybeSingle();

  if (error && (error.code === '42703' || error.message?.includes('is_verified'))) {
    const retry = await supabase
      .from('posts')
      .select(POST_SELECT_LEGACY)
      .eq('id', postId)
      .maybeSingle();
    data = retry.data as typeof data;
    error = retry.error;
  }

  if (error) throw error;
  if (!data) return null;
  const hydrated = await hydratePosts([data as unknown as RawPostRow], currentUserId);
  return hydrated[0] || null;
}

export async function createPost(params: {
  authorId: string;
  content: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  audioTitle?: string | null;
  repostOfId?: string | null;
}): Promise<Post> {
  const trimmed = params.content.trim();
  const imageUrl = params.imageUrl ?? null;
  const audioUrl = params.audioUrl ?? null;
  const audioTitle = params.audioTitle ?? null;
  const repostOfId = params.repostOfId ?? null;

  if (!trimmed && !imageUrl && !audioUrl && !repostOfId) {
    throw new Error('Добавьте текст, фото, MP3 или репост');
  }
  if (trimmed.length > 2000) {
    throw new Error('Текст публикации не должен превышать 2000 символов');
  }

  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: params.authorId,
      content: trimmed,
      image_url: imageUrl,
      audio_url: audioUrl,
      audio_title: audioTitle,
      repost_of_id: repostOfId,
    })
    .select(POST_SELECT)
    .single();

  if (error && (error.code === '42703' || error.message?.includes('is_verified'))) {
    const retry = await supabase
      .from('posts')
      .select(POST_SELECT_LEGACY)
      .eq('author_id', params.authorId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (!retry.error) {
      data = retry.data as typeof data;
      error = null;
    }
  }

  if (error) throw error;
  const hydrated = await hydratePosts([data as unknown as RawPostRow], params.authorId);
  return hydrated[0];
}

export async function updatePost(params: {
  postId: string;
  authorId: string;
  content: string;
}): Promise<Post> {
  const trimmed = params.content.trim();
  if (!trimmed) {
    throw new Error('Текст публикации не может быть пустым');
  }
  if (trimmed.length > 2000) {
    throw new Error('Текст публикации не должен превышать 2000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('posts')
    .update({ content: trimmed })
    .eq('id', params.postId)
    .eq('author_id', params.authorId)
    .select(POST_SELECT)
    .single();

  if (error) throw error;
  const hydrated = await hydratePosts([data as unknown as RawPostRow], params.authorId);
  return hydrated[0];
}

export async function deletePost(postId: string, authorId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', authorId);

  if (error) throw error;
}

export async function togglePostLike(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const supabase = requireSupabase();
  if (currentlyLiked) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase
      .from('likes')
      .insert({ post_id: postId, user_id: userId });
    if (error && error.code !== '23505') {
      throw error;
    }
    return true;
  }
}

export async function fetchComments(postId: string): Promise<Comment[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('comments')
    .select(
      `
      id, post_id, author_id, content, created_at,
      author:profiles!comments_author_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return ((data || []) as unknown as Array<Comment & { author: Comment['author'] | Comment['author'][] }>).map(
    (row) => ({
      ...row,
      author: Array.isArray(row.author) ? row.author[0] : row.author,
    })
  );
}

export async function createComment(
  postId: string,
  authorId: string,
  content: string
): Promise<Comment> {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Введите текст комментария');
  }
  if (trimmed.length > 1000) {
    throw new Error('Комментарий не должен превышать 1000 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('comments')
    .insert({ post_id: postId, author_id: authorId, content: trimmed })
    .select(
      `
      id, post_id, author_id, content, created_at,
      author:profiles!comments_author_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .single();

  if (error) throw error;
  const typed = data as unknown as Comment & { author: Comment['author'] | Comment['author'][] };
  return {
    ...typed,
    author: Array.isArray(typed.author) ? typed.author[0] : typed.author,
  };
}

export async function deleteComment(commentId: string, authorId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    .eq('author_id', authorId);

  if (error) throw error;
}
