import { requireSupabase } from '../lib/supabase';
import type { AppNotification } from '../types';

export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('notifications')
    .select(
      `
      id, user_id, actor_id, type, post_id, comment_id, conversation_id, is_read, created_at,
      actor:profiles!notifications_actor_id_fkey(id, username, full_name, avatar_url)
    `
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) throw error;

  return ((data || []) as unknown as Array<
    AppNotification & { actor: AppNotification['actor'] | AppNotification['actor'][] }
  >).map((row) => ({
    ...row,
    actor: Array.isArray(row.actor) ? row.actor[0] : row.actor,
  }));
}

export async function markNotificationRead(
  notificationId: string,
  userId: string
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) throw error;
}

export async function fetchUnreadNotificationsCount(userId: string): Promise<number> {
  const supabase = requireSupabase();
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) throw error;
  return count ?? 0;
}
