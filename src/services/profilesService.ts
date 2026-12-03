import { requireSupabase } from '../lib/supabase';
import type { Profile } from '../types';
import { normalizeUsername, validateFullName, validateUsername } from '../utils/validators';

export async function fetchProfileById(userId: string): Promise<Profile | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data as Profile | null;
}

export async function isUsernameAvailable(
  username: string,
  excludeUserId?: string
): Promise<boolean> {
  const normalized = normalizeUsername(username);
  if (validateUsername(normalized)) return false;

  const supabase = requireSupabase();
  let query = supabase
    .from('profiles')
    .select('id')
    .ilike('username', normalized)
    .limit(1);

  if (excludeUserId) {
    query = query.neq('id', excludeUserId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return !data || data.length === 0;
}

export async function updateProfile(
  userId: string,
  payload: {
    full_name: string;
    username: string;
    bio: string;
    avatar_url?: string | null;
    cover_url?: string | null;
    onboarding_completed?: boolean;
  }
): Promise<Profile> {
  const nameError = validateFullName(payload.full_name);
  if (nameError) throw new Error(nameError);

  const normalizedUsername = normalizeUsername(payload.username);
  const usernameError = validateUsername(normalizedUsername);
  if (usernameError) throw new Error(usernameError);

  const bio = payload.bio.trim().slice(0, 300);

  const available = await isUsernameAvailable(normalizedUsername, userId);
  if (!available) {
    throw new Error('Это имя пользователя уже занято');
  }

  const supabase = requireSupabase();
  const updateData: Record<string, unknown> = {
    full_name: payload.full_name.trim(),
    username: normalizedUsername,
    bio,
  };

  if (payload.avatar_url !== undefined) {
    updateData.avatar_url = payload.avatar_url;
  }
  if (payload.cover_url !== undefined) {
    updateData.cover_url = payload.cover_url;
  }
  if (payload.onboarding_completed !== undefined) {
    updateData.onboarding_completed = payload.onboarding_completed;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updateData)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function updateNotificationPreferences(
  userId: string,
  prefs: {
    notify_likes: boolean;
    notify_comments: boolean;
    notify_follows: boolean;
    notify_messages: boolean;
  }
): Promise<Profile> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .update(prefs)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function updateLastSeenVisibility(
  userId: string,
  showLastSeen: boolean
): Promise<Profile> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .update({ show_last_seen: showLastSeen })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

let presenceColumnUnavailable = false;

export async function touchUserPresence(userId: string): Promise<void> {
  if (presenceColumnUnavailable) return;
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('profiles')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', userId);

  if (error) {
    const msg = error.message.toLowerCase();
    if (error.code === '42703' || msg.includes('last_seen_at') || msg.includes('column')) {
      presenceColumnUnavailable = true;
    }
  }
}

export async function fetchSuggestedProfiles(
  currentUserId: string,
  limit = 5
): Promise<Array<Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'bio'> & { is_following: boolean }>> {
  const supabase = requireSupabase();

  const [{ data: profiles, error: profError }, { data: myFollows, error: followError }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, bio')
        .eq('onboarding_completed', true)
        .neq('id', currentUserId)
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUserId),
    ]);

  if (profError) throw profError;
  if (followError) throw followError;

  const followingSet = new Set((myFollows || []).map((f) => f.following_id));

  return (profiles || []).map((p) => ({
    id: p.id,
    username: p.username,
    full_name: p.full_name,
    avatar_url: p.avatar_url,
    bio: p.bio,
    is_following: followingSet.has(p.id),
  }));
}
