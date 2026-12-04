import { requireSupabase } from '../lib/supabase';
import type { FollowUser, Post } from '../types';
import { hydratePosts, type RawPostRow } from './postsService';

export async function searchGlobal(
  queryText: string,
  currentUserId: string
): Promise<{ users: FollowUser[]; posts: Post[] }> {
  const cleaned = queryText.trim().replace(/^@/, '');
  if (!cleaned) {
    return { users: [], posts: [] };
  }

  const supabase = requireSupabase();
  const safeQuery = cleaned.replace(/[(),]/g, ' ').trim();
  if (!safeQuery) {
    return { users: [], posts: [] };
  }
  const escaped = safeQuery.replace(/[%_\\]/g, '\\$&');
  const pattern = `%${escaped}%`;

  let usersRes = await supabase
    .from('profiles')
    .select('id, username, full_name, bio, avatar_url, is_verified')
    .eq('onboarding_completed', true)
    .or(`username.ilike.${pattern},full_name.ilike.${pattern}`)
    .limit(5);

  if (usersRes.error && (usersRes.error.code === '42703' || usersRes.error.message?.includes('is_verified'))) {
    usersRes = (await supabase
      .from('profiles')
      .select('id, username, full_name, bio, avatar_url')
      .eq('onboarding_completed', true)
      .or(`username.ilike.${pattern},full_name.ilike.${pattern}`)
      .limit(5)) as typeof usersRes;
  }

  const [myFollowsRes, postsRes] = await Promise.all([
    supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', currentUserId),
    supabase
      .from('posts')
      .select(
        `
        id, author_id, content, image_url, audio_url, audio_title, repost_of_id, created_at, updated_at,
        author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
        likes(count),
        comments(count)
      `
      )
      .ilike('content', pattern)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (usersRes.error) throw usersRes.error;
  if (myFollowsRes.error) throw myFollowsRes.error;
  if (postsRes.error) throw postsRes.error;

  const followingSet = new Set((myFollowsRes.data || []).map((f) => f.following_id));

  const users: FollowUser[] = (usersRes.data || []).map((u) => ({
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    bio: u.bio,
    avatar_url: u.avatar_url,
    is_verified: Boolean((u as { is_verified?: boolean }).is_verified),
    is_following: followingSet.has(u.id),
  }));

  const posts = await hydratePosts(
    (postsRes.data || []) as unknown as RawPostRow[],
    currentUserId
  );

  return { users, posts };
}
