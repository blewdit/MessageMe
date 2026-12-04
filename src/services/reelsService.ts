import { requireSupabase } from '../lib/supabase';
import { uploadReelVideo } from './storageService';
import type { Reel, ReelComment } from '../types';

export const REELS_SCHEMA_MISSING_CODE = 'REELS_SCHEMA_MISSING';

function isReelsMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const message =
    'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    ((message.includes('reels') || message.includes('reel_likes') || message.includes('reel_comments')) &&
      (message.includes('does not exist') ||
        message.includes('could not find the table') ||
        message.includes('schema cache')))
  );
}

interface RawReelRow {
  id: string;
  author_id: string;
  video_url: string;
  caption: string;
  music_title: string;
  views_count: number;
  created_at: string;
  updated_at: string;
  author: Reel['author'] | Reel['author'][];
  reel_likes: Array<{ count: number }>;
  reel_comments: Array<{ count: number }>;
}

const REEL_SELECT = `
  id, author_id, video_url, caption, music_title, views_count, created_at, updated_at,
  author:profiles!reels_author_id_fkey(id, username, full_name, avatar_url, is_verified, active_frame),
  reel_likes(count),
  reel_comments(count)
`;

function mapRawReel(row: RawReelRow, likedByMe: boolean): Reel {
  const authorObj = Array.isArray(row.author) ? row.author[0] : row.author;
  return {
    id: row.id,
    author_id: row.author_id,
    video_url: row.video_url,
    caption: row.caption || '',
    music_title: row.music_title || 'Оригинальный звук',
    views_count: Number(row.views_count || 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: authorObj || {
      id: row.author_id,
      username: null,
      full_name: 'Пользователь',
      avatar_url: null,
    },
    likes_count: row.reel_likes?.[0]?.count ?? 0,
    comments_count: row.reel_comments?.[0]?.count ?? 0,
    liked_by_me: likedByMe,
  };
}

export async function fetchReels(currentUserId: string): Promise<Reel[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('reels')
    .select(REEL_SELECT)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) {
    if (isReelsMissingError(error)) {
      throw new Error(REELS_SCHEMA_MISSING_CODE);
    }
    throw error;
  }

  const rows = (data || []) as unknown as RawReelRow[];
  if (rows.length === 0) return [];

  const reelIds = rows.map((r) => r.id);
  const { data: myLikes, error: likesErr } = await supabase
    .from('reel_likes')
    .select('reel_id')
    .eq('user_id', currentUserId)
    .in('reel_id', reelIds);

  if (likesErr && !isReelsMissingError(likesErr)) {
    throw likesErr;
  }

  const likedSet = new Set((myLikes || []).map((l) => l.reel_id));
  return rows.map((row) => mapRawReel(row, likedSet.has(row.id)));
}

export async function createReel(params: {
  authorId: string;
  videoFileOrBlob: File | Blob;
  caption: string;
  musicTitle?: string;
}): Promise<Reel> {
  const caption = params.caption.trim().slice(0, 500);
  const musicTitle = (params.musicTitle || '').trim().slice(0, 80) || 'Оригинальный звук';

  const videoUrl = await uploadReelVideo(params.authorId, params.videoFileOrBlob);
  const supabase = requireSupabase();

  const { data, error } = await supabase
    .from('reels')
    .insert({
      author_id: params.authorId,
      video_url: videoUrl,
      caption,
      music_title: musicTitle,
    })
    .select(REEL_SELECT)
    .single();

  if (error) {
    if (isReelsMissingError(error)) {
      throw new Error(
        'Таблица рилсов ещё не создана. Выполните SQL-миграцию supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase.'
      );
    }
    throw error;
  }

  return mapRawReel(data as unknown as RawReelRow, false);
}

export async function deleteReel(reelId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('reels').delete().eq('id', reelId);
  if (error) throw error;
}

export async function toggleReelLike(
  reelId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const supabase = requireSupabase();
  if (currentlyLiked) {
    const { error } = await supabase
      .from('reel_likes')
      .delete()
      .eq('reel_id', reelId)
      .eq('user_id', userId);
    if (error) throw error;
    return false;
  }

  const { error } = await supabase
    .from('reel_likes')
    .insert({ reel_id: reelId, user_id: userId });
  if (error && error.code !== '23505') throw error;
  return true;
}

export async function fetchReelComments(reelId: string): Promise<ReelComment[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('reel_comments')
    .select(
      `
      id, reel_id, author_id, content, created_at,
      author:profiles!reel_comments_author_id_fkey(id, username, full_name, avatar_url, is_verified)
    `
    )
    .eq('reel_id', reelId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (
    (data || []) as unknown as Array<
      ReelComment & { author: ReelComment['author'] | ReelComment['author'][] }
    >
  ).map((row) => ({
    ...row,
    author: Array.isArray(row.author) ? row.author[0] : row.author,
  }));
}

export async function createReelComment(params: {
  reelId: string;
  authorId: string;
  content: string;
}): Promise<ReelComment> {
  const clean = params.content.trim();
  if (!clean) {
    throw new Error('Введите комментарий');
  }
  if (clean.length > 600) {
    throw new Error('Комментарий не должен превышать 600 символов');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('reel_comments')
    .insert({
      reel_id: params.reelId,
      author_id: params.authorId,
      content: clean,
    })
    .select(
      `
      id, reel_id, author_id, content, created_at,
      author:profiles!reel_comments_author_id_fkey(id, username, full_name, avatar_url, is_verified)
    `
    )
    .single();

  if (error) throw error;
  const row = data as unknown as ReelComment & {
    author: ReelComment['author'] | ReelComment['author'][];
  };
  return {
    ...row,
    author: Array.isArray(row.author) ? row.author[0] : row.author,
  };
}

export async function deleteReelComment(commentId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('reel_comments').delete().eq('id', commentId);
  if (error) throw error;
}

export async function recordReelView(reelId: string): Promise<void> {
  const supabase = requireSupabase();
  await supabase.rpc('increment_reel_views', { p_reel_id: reelId });
}
