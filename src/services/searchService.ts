import { requireSupabase } from '../lib/supabase';
import type { FollowUser, Post } from '../types';

export async function searchGlobal(
  queryText: string,
  currentUserId: string
): Promise<{ users: FollowUser[]; posts: Post[] }> {
  const cleaned = queryText.trim().replace(/^@/, '');
  if (!cleaned) {
    return { users: [], posts: [] };
  }

  const supabase = requireSupabase();
  // Экранируем спецсимволы ILIKE и разделители PostgREST .or()
  const safeQuery = cleaned.replace(/[(),]/g, ' ').trim();
  if (!safeQuery) {
    return { users: [], posts: [] };
  }
  const escaped = safeQuery.replace(/[%_\\]/g, '\\$&');
  const pattern = `%${escaped}%`;

  const [usersRes, myFollowsRes, postsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, full_name, bio, avatar_url')
      .eq('onboarding_completed', true)
      .or(`username.ilike.${pattern},full_name.ilike.${pattern}`)
      .limit(20),
    supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', currentUserId),
    supabase
      .from('posts')
      .select(
        `
        id, author_id, content, image_url, created_at, updated_at,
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
    is_following: followingSet.has(u.id),
  }));

  const rawPosts = (postsRes.data || []) as unknown as Array<{
    id: string;
    author_id: string;
    content: string;
    image_url: string | null;
    created_at: string;
    updated_at: string;
    author: Post['author'] | Post['author'][];
    likes: Array<{ count: number }>;
    comments: Array<{ count: number }>;
  }>;

  let likedIds = new Set<string>();
  if (rawPosts.length > 0) {
    const { data: myLikes, error: likesErr } = await supabase
      .from('likes')
      .select('post_id')
      .eq('user_id', currentUserId)
      .in(
        'post_id',
        rawPosts.map((p) => p.id)
      );
    if (likesErr) throw likesErr;
    likedIds = new Set((myLikes || []).map((l) => l.post_id));
  }

  const posts: Post[] = rawPosts.map((row) => ({
    id: row.id,
    author_id: row.author_id,
    content: row.content,
    image_url: row.image_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: Array.isArray(row.author) ? row.author[0] : row.author,
    likes_count: row.likes?.[0]?.count ?? 0,
    comments_count: row.comments?.[0]?.count ?? 0,
    liked_by_me: likedIds.has(row.id),
  }));

  return { users, posts };
}
