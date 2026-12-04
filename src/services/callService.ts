import { requireSupabase } from '../lib/supabase';
import type { CallSession, CallStatus, Profile } from '../types';

export function isCallSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const message =
    'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (message.includes('call_sessions') &&
      (message.includes('does not exist') ||
        message.includes('could not find the table') ||
        message.includes('schema cache')))
  );
}

export async function checkAreFriends(userA: string, userB: string): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false;
  const supabase = requireSupabase();
  const [abRes, baRes] = await Promise.all([
    supabase
      .from('follows')
      .select('id')
      .eq('follower_id', userA)
      .eq('following_id', userB)
      .maybeSingle(),
    supabase
      .from('follows')
      .select('id')
      .eq('follower_id', userB)
      .eq('following_id', userA)
      .maybeSingle(),
  ]);

  if (abRes.error) throw abRes.error;
  if (baRes.error) throw baRes.error;
  return Boolean(abRes.data && baRes.data);
}

export async function fetchMutualFriends(userId: string): Promise<Profile[]> {
  const supabase = requireSupabase();
  const [followingRes, followersRes] = await Promise.all([
    supabase.from('follows').select('following_id').eq('follower_id', userId),
    supabase.from('follows').select('follower_id').eq('following_id', userId),
  ]);

  if (followingRes.error) throw followingRes.error;
  if (followersRes.error) throw followersRes.error;

  const followerSet = new Set((followersRes.data || []).map((r) => r.follower_id));
  const friendIds = (followingRes.data || [])
    .map((r) => r.following_id)
    .filter((id) => followerSet.has(id));

  if (friendIds.length === 0) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .in('id', friendIds)
    .order('last_seen_at', { ascending: false, nullsFirst: false });

  if (error) throw error;
  return (data || []) as Profile[];
}

export async function createCallSession(params: {
  id?: string;
  callerId: string;
  calleeId: string;
  offer: RTCSessionDescriptionInit;
}): Promise<CallSession> {
  const supabase = requireSupabase();

  // Завершаем зависшие звонки этого пользователя
  await supabase
    .from('call_sessions')
    .update({ status: 'ended', ended_at: new Date().toISOString() })
    .eq('caller_id', params.callerId)
    .in('status', ['ringing', 'active']);

  const insertPayload: Record<string, unknown> = {
    caller_id: params.callerId,
    callee_id: params.calleeId,
    status: 'ringing',
    offer: params.offer,
    caller_candidates: [],
    callee_candidates: [],
  };
  if (params.id) {
    insertPayload.id = params.id;
  }

  const { data, error } = await supabase
    .from('call_sessions')
    .insert(insertPayload)
    .select('*')
    .single();

  if (error) {
    if (isCallSchemaMissingError(error)) {
      throw new Error(
        'Таблица звонков ещё не создана. Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase.'
      );
    }
    throw error;
  }

  return data as CallSession;
}

export async function fetchIncomingRingingCall(userId: string): Promise<CallSession | null> {
  const supabase = requireSupabase();
  const cutoffIso = new Date(Date.now() - 60000).toISOString();
  const { data, error } = await supabase
    .from('call_sessions')
    .select('*')
    .eq('callee_id', userId)
    .eq('status', 'ringing')
    .gte('created_at', cutoffIso)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    if (isCallSchemaMissingError(error)) return null;
    throw error;
  }
  return (data as CallSession | null) ?? null;
}

export async function fetchCallSession(callId: string): Promise<CallSession | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('call_sessions')
    .select('*')
    .eq('id', callId)
    .maybeSingle();

  if (error) throw error;
  return (data as CallSession | null) ?? null;
}

export async function answerCallSession(
  callId: string,
  answer: RTCSessionDescriptionInit
): Promise<CallSession> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('call_sessions')
    .update({
      status: 'active',
      answer,
      started_at: new Date().toISOString(),
    })
    .eq('id', callId)
    .select('*')
    .single();

  if (error) throw error;
  return data as CallSession;
}

export async function updateCallStatus(callId: string, status: CallStatus): Promise<void> {
  const supabase = requireSupabase();
  const payload: Record<string, unknown> = { status };
  if (status === 'ended' || status === 'declined' || status === 'missed') {
    payload.ended_at = new Date().toISOString();
  }
  await supabase.from('call_sessions').update(payload).eq('id', callId);
}

export async function appendCallCandidate(
  callId: string,
  role: 'caller' | 'callee',
  candidate: RTCIceCandidateInit
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('append_call_ice_candidate', {
    p_call_id: callId,
    p_role: role,
    p_candidate: candidate,
  });
  if (error) {
    console.warn('Не удалось отправить ICE-кандидат:', error.message);
  }
}
