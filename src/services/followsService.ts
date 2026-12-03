import { requireSupabase } from '../lib/supabase';
import type { FollowUser, ProfileStats } from '../types';

export async function fetchProfileStats(
  targetUserId: string,
  currentUserId: string
): Promise<ProfileStats> {
  const supabase = requireSupabase();

  const [followersRes, followingRes, postsRes, isFollowingRes] = await Promise.all([
    supabase
      .from('follows')
      .select('id', { count: 'exact', head: true })
      .eq('following_id', targetUserId),
    supabase
      .from('follows')
      .select('id', { count: 'exact', head: true })
      .eq('follower_id', targetUserId),
    supabase
      .from('posts')
      .select('id', { count: 'exact', head: true })
      .eq('author_id', targetUserId),
    targetUserId === currentUserId
      ? Promise.resolve({ data: null, error: null })
      : supabase
          .from('follows')
          .select('id')
          .eq('follower_id', currentUserId)
          .eq('following_id', targetUserId)
          .maybeSingle(),
  ]);

  if (followersRes.error) throw followersRes.error;
  if (followingRes.error) throw followingRes.error;
  if (postsRes.error) throw postsRes.error;
  if (isFollowingRes.error) throw isFollowingRes.error;

  return {
    followersCount: followersRes.count ?? 0,
    followingCount: followingRes.count ?? 0,
    postsCount: postsRes.count ?? 0,
    isFollowing: Boolean(isFollowingRes.data),
  };
}

export async function toggleFollowUser(
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (followerId === followingId) {
    throw new Error('Нельзя подписаться на самого себя');
  }
  const supabase = requireSupabase();

  if (currentlyFollowing) {
    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', followerId)
      .eq('following_id', followingId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase
      .from('follows')
      .insert({ follower_id: followerId, following_id: followingId });
    if (error && error.code !== '23505') throw error;
    return true;
  }
}

export async function fetchFollowList(
  targetUserId: string,
  currentUserId: string,
  mode: 'followers' | 'following'
): Promise<FollowUser[]> {
  const supabase = requireSupabase();

  const column = mode === 'followers' ? 'following_id' : 'follower_id';
  const selectJoin =
    mode === 'followers'
      ? 'profile:profiles!follows_follower_id_fkey(id, username, full_name, bio, avatar_url)'
      : 'profile:profiles!follows_following_id_fkey(id, username, full_name, bio, avatar_url)';

  const [{ data, error }, { data: myFollows, error: myFollowsError }] = await Promise.all([
    supabase
      .from('follows')
      .select(selectJoin)
      .eq(column, targetUserId)
      .order('created_at', { ascending: false }),
    supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', currentUserId),
  ]);

  if (error) throw error;
  if (myFollowsError) throw myFollowsError;

  const myFollowingSet = new Set((myFollows || []).map((f) => f.following_id));

  return ((data || []) as unknown as Array<{ profile: FollowUser | FollowUser[] }>)
    .map((row) => (Array.isArray(row.profile) ? row.profile[0] : row.profile))
    .filter(Boolean)
    .map((p) => ({
      id: p.id,
      username: p.username,
      full_name: p.full_name,
      bio: p.bio,
      avatar_url: p.avatar_url,
      is_following: myFollowingSet.has(p.id),
    }));
}
