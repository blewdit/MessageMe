import { requireSupabase } from '../lib/supabase';
import type { ConversationPreview, Message, MessageReaction } from '../types';

export async function getOrCreateDirectConversation(targetUserId: string): Promise<string> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('get_or_create_direct_conversation', {
    target_user_id: targetUserId,
  });

  if (error) throw error;
  return data as string;
}

export async function fetchConversations(
  currentUserId: string
): Promise<ConversationPreview[]> {
  const supabase = requireSupabase();

  const { data: myMemberships, error: memError } = await supabase
    .from('conversation_members')
    .select('conversation_id, last_read_at')
    .eq('user_id', currentUserId);

  if (memError) throw memError;
  if (!myMemberships || myMemberships.length === 0) return [];

  const convIds = myMemberships.map((m) => m.conversation_id);
  const lastReadMap = new Map(myMemberships.map((m) => [m.conversation_id, m.last_read_at]));

  const [convsRes, otherMembersRes, messagesRes] = await Promise.all([
    supabase
      .from('conversations')
      .select('id, updated_at')
      .in('id', convIds)
      .order('updated_at', { ascending: false }),
    supabase
      .from('conversation_members')
      .select(
        `
        conversation_id,
        user:profiles!conversation_members_user_id_fkey(id, username, full_name, avatar_url)
      `
      )
      .in('conversation_id', convIds)
      .neq('user_id', currentUserId),
    supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, image_url, audio_url, audio_title, created_at')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: false }),
  ]);

  if (convsRes.error) throw convsRes.error;
  if (otherMembersRes.error) throw otherMembersRes.error;
  if (messagesRes.error) throw messagesRes.error;

  const otherUserByConv = new Map<string, ConversationPreview['other_user']>();
  for (const row of (otherMembersRes.data || []) as unknown as Array<{
    conversation_id: string;
    user: ConversationPreview['other_user'] | ConversationPreview['other_user'][];
  }>) {
    const userObj = Array.isArray(row.user) ? row.user[0] : row.user;
    if (userObj) {
      otherUserByConv.set(row.conversation_id, userObj);
    }
  }

  const lastMessageByConv = new Map<string, ConversationPreview['last_message']>();
  const unreadCountByConv = new Map<string, number>();

  for (const msg of (messagesRes.data || []) as Message[]) {
    if (!lastMessageByConv.has(msg.conversation_id)) {
      lastMessageByConv.set(msg.conversation_id, {
        id: msg.id,
        content: msg.content,
        image_url: msg.image_url,
        audio_url: msg.audio_url,
        sender_id: msg.sender_id,
        created_at: msg.created_at,
      });
    }

    const myLastRead = lastReadMap.get(msg.conversation_id);
    if (
      msg.sender_id !== currentUserId &&
      myLastRead &&
      new Date(msg.created_at).getTime() > new Date(myLastRead).getTime()
    ) {
      unreadCountByConv.set(
        msg.conversation_id,
        (unreadCountByConv.get(msg.conversation_id) || 0) + 1
      );
    }
  }

  const previews: ConversationPreview[] = [];
  for (const conv of convsRes.data || []) {
    const otherUser = otherUserByConv.get(conv.id);
    if (!otherUser) continue;

    previews.push({
      id: conv.id,
      updated_at: conv.updated_at,
      other_user: otherUser,
      last_message: lastMessageByConv.get(conv.id) || null,
      unread_count: unreadCountByConv.get(conv.id) || 0,
      my_last_read_at: lastReadMap.get(conv.id) || conv.updated_at,
    });
  }

  return previews;
}

export async function fetchMessages(conversationId: string): Promise<Message[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('messages')
    .select('id, conversation_id, sender_id, content, image_url, audio_url, audio_title, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  const rows = (data || []) as Message[];
  if (rows.length === 0) return [];

  // Подгружаем реакции; если таблица ещё не создана в БД, не ломаем загрузку переписки
  const msgIds = rows.map((m) => m.id);
  const reactionsByMsg = new Map<string, MessageReaction[]>();
  try {
    const { data: reactionsData, error: reactErr } = await supabase
      .from('message_reactions')
      .select('id, message_id, user_id, emoji, created_at')
      .in('message_id', msgIds)
      .order('created_at', { ascending: true });

    if (!reactErr && reactionsData) {
      for (const r of reactionsData as MessageReaction[]) {
        const list = reactionsByMsg.get(r.message_id) || [];
        list.push(r);
        reactionsByMsg.set(r.message_id, list);
      }
    }
  } catch {
    // ignore if migration_v3 not yet executed
  }

  return rows.map((m) => ({
    ...m,
    reactions: reactionsByMsg.get(m.id) || [],
  }));
}

export async function sendMessage(params: {
  conversationId: string;
  senderId: string;
  content: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  audioTitle?: string | null;
}): Promise<Message> {
  const trimmed = params.content.trim();
  const imageUrl = params.imageUrl ?? null;
  const audioUrl = params.audioUrl ?? null;
  const audioTitle = params.audioTitle ?? null;

  if (!trimmed && !imageUrl && !audioUrl) {
    throw new Error('Введите сообщение или прикрепите файл');
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: params.conversationId,
      sender_id: params.senderId,
      content: trimmed,
      image_url: imageUrl,
      audio_url: audioUrl,
      audio_title: audioTitle,
    })
    .select('id, conversation_id, sender_id, content, image_url, audio_url, audio_title, created_at')
    .single();

  if (error) throw error;
  return { ...(data as Message), reactions: [] };
}

export async function toggleMessageReaction(params: {
  messageId: string;
  userId: string;
  emoji: string;
  hasReacted: boolean;
}): Promise<MessageReaction | null> {
  const supabase = requireSupabase();
  if (params.hasReacted) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', params.messageId)
      .eq('user_id', params.userId)
      .eq('emoji', params.emoji);
    if (error) throw error;
    return null;
  }

  const { data, error } = await supabase
    .from('message_reactions')
    .insert({
      message_id: params.messageId,
      user_id: params.userId,
      emoji: params.emoji,
    })
    .select('id, message_id, user_id, emoji, created_at')
    .single();

  if (error) throw error;
  return data as MessageReaction;
}

export async function markConversationRead(
  conversationId: string,
  userId: string
): Promise<void> {
  const supabase = requireSupabase();
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('conversation_members')
    .update({ last_read_at: nowIso })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);

  if (error) throw error;
}
