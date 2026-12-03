import { requireSupabase } from '../lib/supabase';
import type { Post, Profile, UserRole } from '../types';
import { hydratePosts, type RawPostRow } from './postsService';

export interface AdminStats {
  totalUsers: number;
  bannedUsers: number;
  totalPosts: number;
  totalComments: number;
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const supabase = requireSupabase();

  const [usersRes, bannedRes, postsRes, commentsRes] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('is_banned', true),
    supabase.from('posts').select('id', { count: 'exact', head: true }),
    supabase.from('comments').select('id', { count: 'exact', head: true }),
  ]);

  if (usersRes.error) throw usersRes.error;
  if (bannedRes.error) throw bannedRes.error;
  if (postsRes.error) throw postsRes.error;
  if (commentsRes.error) throw commentsRes.error;

  return {
    totalUsers: usersRes.count ?? 0,
    bannedUsers: bannedRes.count ?? 0,
    totalPosts: postsRes.count ?? 0,
    totalComments: commentsRes.count ?? 0,
  };
}

export async function fetchAdminUsers(searchQuery = ''): Promise<Profile[]> {
  const supabase = requireSupabase();
  let query = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  const cleaned = searchQuery.trim().replace(/^@/, '').replace(/[(),]/g, ' ').trim();
  if (cleaned) {
    const escaped = cleaned.replace(/[%_\\]/g, '\\$&');
    const pattern = `%${escaped}%`;
    query = query.or(`username.ilike.${pattern},full_name.ilike.${pattern}`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Profile[];
}

export async function fetchAdminRecentPosts(currentUserId: string): Promise<Post[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('posts')
    .select(
      `
      id, author_id, content, image_url, audio_url, audio_title, repost_of_id, created_at, updated_at,
      author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url),
      likes(count),
      comments(count)
    `
    )
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) throw error;
  return hydratePosts((data || []) as unknown as RawPostRow[], currentUserId);
}

export async function adminBanUser(targetUserId: string, reason: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('admin_ban_user', {
    target_user_id: targetUserId,
    reason: reason.trim() || null,
  });
  if (error) throw error;
}

export async function adminUnbanUser(targetUserId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('admin_unban_user', {
    target_user_id: targetUserId,
  });
  if (error) throw error;
}

export async function adminSetUserRole(
  targetUserId: string,
  newRole: UserRole
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('admin_set_user_role', {
    target_user_id: targetUserId,
    new_role: newRole,
  });
  if (error) throw error;
}

export async function adminDeletePost(postId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw error;
}
