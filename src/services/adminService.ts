import { requireSupabase } from '../lib/supabase';
import type { Channel, Post, Profile, StoreOrder, UserRole } from '../types';
import { hydratePosts, type RawPostRow } from './postsService';

export interface AdminStats {
  totalUsers: number;
  bannedUsers: number;
  totalPosts: number;
  totalComments: number;
  totalChannels: number;
  pendingOrders: number;
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const supabase = requireSupabase();

  const [usersRes, bannedRes, postsRes, commentsRes, channelsRes, ordersRes] =
    await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('is_banned', true),
      supabase.from('posts').select('id', { count: 'exact', head: true }),
      supabase.from('comments').select('id', { count: 'exact', head: true }),
      supabase.from('channels').select('id', { count: 'exact', head: true }),
      supabase
        .from('store_orders')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending_review'),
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
    totalChannels: channelsRes.error ? 0 : (channelsRes.count ?? 0),
    pendingOrders: ordersRes.error ? 0 : (ordersRes.count ?? 0),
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

export async function adminSetUserVerified(
  targetUserId: string,
  verified: boolean
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('admin_set_user_verified', {
    target_user_id: targetUserId,
    p_verified: verified,
  });
  if (error) {
    if (error.message?.includes('admin_set_user_verified') || error.code === 'PGRST202') {
      throw new Error(
        'Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase для верификации пользователей.'
      );
    }
    throw error;
  }
}

export async function adminDeletePost(postId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw error;
}

export async function fetchAdminChannels(searchQuery = ''): Promise<Channel[]> {
  const supabase = requireSupabase();
  const cleaned = searchQuery.trim().replace(/^@/, '').replace(/[(),]/g, ' ').trim();

  const buildQuery = (withVerified: boolean) => {
    const selectStr = withVerified
      ? `
        id, owner_id, title, handle, description, avatar_url, cover_url, allow_comments, is_verified, pinned_post_id, created_at, updated_at,
        owner:profiles!channels_owner_id_fkey(id, username, full_name, avatar_url),
        channel_subscribers(count)
      `
      : `
        id, owner_id, title, handle, description, avatar_url, cover_url, allow_comments, pinned_post_id, created_at, updated_at,
        owner:profiles!channels_owner_id_fkey(id, username, full_name, avatar_url),
        channel_subscribers(count)
      `;

    let q = supabase
      .from('channels')
      .select(selectStr)
      .order('updated_at', { ascending: false })
      .limit(100);

    if (cleaned) {
      const escaped = cleaned.replace(/[%_\\]/g, '\\$&');
      const pattern = `%${escaped}%`;
      q = q.or(`title.ilike.${pattern},handle.ilike.${pattern}`);
    }
    return q;
  };

  let { data, error } = await buildQuery(true);
  if (error && (error.code === '42703' || error.message?.toLowerCase().includes('is_verified'))) {
    const fallback = await buildQuery(false);
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw error;
  }

  return ((data || []) as unknown as Array<Record<string, unknown>>).map((row) => {
    const rawOwner = row.owner;
    const ownerObj = Array.isArray(rawOwner) ? rawOwner[0] : rawOwner;
    const subs = row.channel_subscribers as Array<{ count: number }> | undefined;
    return {
      id: String(row.id),
      owner_id: String(row.owner_id),
      title: String(row.title),
      handle: String(row.handle),
      description: String(row.description || ''),
      avatar_url: (row.avatar_url as string | null) ?? null,
      cover_url: (row.cover_url as string | null) ?? null,
      allow_comments: Boolean(row.allow_comments),
      is_verified: Boolean(row.is_verified),
      pinned_post_id: (row.pinned_post_id as string | null) ?? null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      owner: (ownerObj as Channel['owner']) || {
        id: String(row.owner_id),
        username: null,
        full_name: 'Автор канала',
        avatar_url: null,
      },
      subscribers_count: subs?.[0]?.count ?? 0,
      is_subscribed: false,
      last_post: null,
    };
  });
}

export async function adminUpdateChannel(params: {
  channelId: string;
  title?: string;
  description?: string;
  allowComments?: boolean;
  isVerified?: boolean;
}): Promise<void> {
  const supabase = requireSupabase();
  const patch: Record<string, unknown> = {};
  if (params.title !== undefined) patch.title = params.title.trim();
  if (params.description !== undefined) patch.description = params.description.trim();
  if (params.allowComments !== undefined) patch.allow_comments = params.allowComments;
  if (params.isVerified !== undefined) patch.is_verified = params.isVerified;

  const { error } = await supabase
    .from('channels')
    .update(patch)
    .eq('id', params.channelId);

  if (error) {
    if (error.code === '42703' || error.message?.toLowerCase().includes('is_verified')) {
      throw new Error('Выполните SQL-миграцию v6 в Supabase, чтобы управлять верификацией каналов');
    }
    throw error;
  }
}

export async function adminDeleteChannel(channelId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('channels').delete().eq('id', channelId);
  if (error) throw error;
}

export async function fetchAdminStoreOrders(): Promise<StoreOrder[]> {
  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('store_orders')
    .select(
      `
      id, order_code, user_id, item_id, item_title, payment_method, bank_name, network, wallet_address,
      amount_usd, amount_rub, crypto_amount, tx_hash, note, status, admin_comment, reviewed_by, reviewed_at,
      created_at, updated_at,
      buyer:profiles!store_orders_user_id_fkey(id, username, full_name, avatar_url, is_verified)
    `
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error && (error.code === '42703' || error.message?.includes('payment_method'))) {
    const fallback = await supabase
      .from('store_orders')
      .select(
        `
        id, order_code, user_id, item_id, item_title, network, wallet_address,
        amount_usd, crypto_amount, tx_hash, note, status, admin_comment, reviewed_by, reviewed_at,
        created_at, updated_at,
        buyer:profiles!store_orders_user_id_fkey(id, username, full_name, avatar_url)
      `
      )
      .order('created_at', { ascending: false })
      .limit(100);
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw error;
  }

  return ((data || []) as unknown as Array<
    StoreOrder & { buyer: StoreOrder['buyer'] | Array<NonNullable<StoreOrder['buyer']>> }
  >).map((row) => ({
    ...row,
    amount_usd: Number(row.amount_usd),
    amount_rub: row.amount_rub !== undefined && row.amount_rub !== null ? Number(row.amount_rub) : null,
    buyer: Array.isArray(row.buyer) ? row.buyer[0] : row.buyer,
  }));
}

export async function adminReviewStoreOrder(
  orderId: string,
  approve: boolean,
  comment?: string
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('admin_review_store_order', {
    p_order_id: orderId,
    p_approve: approve,
    p_comment: comment?.trim() || null,
  });
  if (error) throw error;
}

