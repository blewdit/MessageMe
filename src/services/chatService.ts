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

  let convsData: Array<{
    id: string;
    updated_at: string;
    pinned_message_id?: string | null;
  }> = [];

  const convsPrimary = await supabase
    .from('conversations')
    .select('id, updated_at, pinned_message_id')
    .in('id', convIds)
    .order('updated_at', { ascending: false });

  if (convsPrimary.error) {
    const convsFallback = await supabase
      .from('conversations')
      .select('id, updated_at')
      .in('id', convIds)
      .order('updated_at', { ascending: false });
    if (convsFallback.error) throw convsFallback.error;
    convsData = (convsFallback.data || []) as typeof convsData;
  } else {
    convsData = (convsPrimary.data || []) as typeof convsData;
  }

  let otherMembersData: unknown[] = [];
  const otherPrimary = await supabase
    .from('conversation_members')
    .select(
      `
      conversation_id,
      last_read_at,
      user:profiles!conversation_members_user_id_fkey(id, username, full_name, avatar_url, last_seen_at, show_last_seen, is_verified, active_frame)
    `
    )
    .in('conversation_id', convIds)
    .neq('user_id', currentUserId);

  if (otherPrimary.error) {
    const otherFallback = await supabase
      .from('conversation_members')
      .select(
        `
        conversation_id,
        last_read_at,
        user:profiles!conversation_members_user_id_fkey(id, username, full_name, avatar_url, last_seen_at, show_last_seen)
      `
      )
      .in('conversation_id', convIds)
      .neq('user_id', currentUserId);
    if (otherFallback.error) {
      const otherMinimal = await supabase
        .from('conversation_members')
        .select(
          `
          conversation_id,
          last_read_at,
          user:profiles!conversation_members_user_id_fkey(id, username, full_name, avatar_url)
        `
        )
        .in('conversation_id', convIds)
        .neq('user_id', currentUserId);
      if (otherMinimal.error) throw otherMinimal.error;
      otherMembersData = otherMinimal.data || [];
    } else {
      otherMembersData = otherFallback.data || [];
    }
  } else {
    otherMembersData = otherPrimary.data || [];
  }

  let messagesRes = await supabase
    .from('messages')
    .select(
      'id, conversation_id, sender_id, content, image_url, audio_url, audio_title, voice_url, voice_duration, video_note_url, video_note_duration, sticker_id, created_at'
    )
    .in('conversation_id', convIds)
    .order('created_at', { ascending: false });

  if (messagesRes.error && (messagesRes.error.code === '42703' || messagesRes.error.message?.includes('voice_url'))) {
    messagesRes = (await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, image_url, audio_url, audio_title, created_at')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: false })) as typeof messagesRes;
  }

  if (messagesRes.error) throw messagesRes.error;

  const otherUserByConv = new Map<string, ConversationPreview['other_user']>();
  const otherLastReadByConv = new Map<string, string | null>();
  for (const row of otherMembersData as Array<{
    conversation_id: string;
    last_read_at?: string | null;
    user: ConversationPreview['other_user'] | ConversationPreview['other_user'][];
  }>) {
    const userObj = Array.isArray(row.user) ? row.user[0] : row.user;
    if (userObj) {
      otherUserByConv.set(row.conversation_id, userObj);
      otherLastReadByConv.set(row.conversation_id, row.last_read_at ?? null);
    }
  }

  const allMsgs = (messagesRes.data || []) as Message[];
  const msgById = new Map<string, Message>();
  const lastMessageByConv = new Map<string, ConversationPreview['last_message']>();
  const unreadCountByConv = new Map<string, number>();

  for (const msg of allMsgs) {
    msgById.set(msg.id, msg);
    if (!lastMessageByConv.has(msg.conversation_id)) {
      lastMessageByConv.set(msg.conversation_id, {
        id: msg.id,
        content: msg.content,
        image_url: msg.image_url,
        audio_url: msg.audio_url,
        voice_url: msg.voice_url ?? null,
        video_note_url: msg.video_note_url ?? null,
        sticker_id: msg.sticker_id ?? null,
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
  for (const conv of convsData) {
    const otherUser = otherUserByConv.get(conv.id);
    if (!otherUser) continue;

    const pinnedMsg = conv.pinned_message_id ? msgById.get(conv.pinned_message_id) : null;

    previews.push({
      id: conv.id,
      updated_at: conv.updated_at,
      pinned_message_id: conv.pinned_message_id ?? null,
      pinned_message: pinnedMsg
        ? {
            id: pinnedMsg.id,
            content: pinnedMsg.content,
            image_url: pinnedMsg.image_url,
            audio_url: pinnedMsg.audio_url,
            voice_url: pinnedMsg.voice_url ?? null,
            video_note_url: pinnedMsg.video_note_url ?? null,
            sticker_id: pinnedMsg.sticker_id ?? null,
            sender_id: pinnedMsg.sender_id,
            created_at: pinnedMsg.created_at,
          }
        : null,
      other_user: otherUser,
      last_message: lastMessageByConv.get(conv.id) || null,
      unread_count: unreadCountByConv.get(conv.id) || 0,
      my_last_read_at: lastReadMap.get(conv.id) || conv.updated_at,
      other_last_read_at: otherLastReadByConv.get(conv.id) ?? null,
    });
  }

  return previews;
}

export async function fetchMessages(conversationId: string): Promise<Message[]> {
  const supabase = requireSupabase();
  let { data, error } = await supabase
    .from('messages')
    .select(
      'id, conversation_id, sender_id, content, image_url, audio_url, audio_title, voice_url, voice_duration, video_note_url, video_note_duration, sticker_id, created_at'
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error && (error.code === '42703' || error.message?.includes('voice_url'))) {
    const fallback = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, image_url, audio_url, audio_title, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw error;
  const rows = (data || []) as Message[];
  if (rows.length === 0) return [];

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
  voiceUrl?: string | null;
  voiceDuration?: number | null;
  videoNoteUrl?: string | null;
  videoNoteDuration?: number | null;
  stickerId?: string | null;
}): Promise<Message> {
  const trimmed = params.content.trim();
  const imageUrl = params.imageUrl ?? null;
  const audioUrl = params.audioUrl ?? null;
  const audioTitle = params.audioTitle ?? null;
  const voiceUrl = params.voiceUrl ?? null;
  const voiceDuration = params.voiceDuration ?? null;
  const videoNoteUrl = params.videoNoteUrl ?? null;
  const videoNoteDuration = params.videoNoteDuration ?? null;
  const stickerId = params.stickerId ?? null;

  if (!trimmed && !imageUrl && !audioUrl && !voiceUrl && !videoNoteUrl && !stickerId) {
    throw new Error('Введите сообщение или прикрепите файл');
  }

  const supabase = requireSupabase();
  const insertObj: Record<string, unknown> = {
    conversation_id: params.conversationId,
    sender_id: params.senderId,
    content: trimmed,
    image_url: imageUrl,
    audio_url: audioUrl,
    audio_title: audioTitle,
  };

  if (voiceUrl) {
    insertObj.voice_url = voiceUrl;
    insertObj.voice_duration = voiceDuration;
  }
  if (videoNoteUrl) {
    insertObj.video_note_url = videoNoteUrl;
    insertObj.video_note_duration = videoNoteDuration;
  }
  if (stickerId) {
    insertObj.sticker_id = stickerId;
  }

  let { data, error } = await supabase
    .from('messages')
    .insert(insertObj)
    .select(
      'id, conversation_id, sender_id, content, image_url, audio_url, audio_title, voice_url, voice_duration, video_note_url, video_note_duration, sticker_id, created_at'
    )
    .single();

  if (error && (error.code === '42703' || error.message?.includes('voice_url') || error.message?.includes('sticker_id'))) {
    if (voiceUrl || videoNoteUrl || stickerId) {
      throw new Error(
        'Выполните SQL-миграцию supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase, чтобы отправлять голосовые, видеосообщения и стикеры.'
      );
    }
    const retry = await supabase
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
    data = retry.data as typeof data;
    error = retry.error;
  }

  if (error) throw error;
  return { ...(data as Message), reactions: [] };
}

export async function deleteMessageForEveryone(messageId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.from('messages').delete().eq('id', messageId);
  if (error) throw error;
}

export async function deleteMessageForMe(messageId: string, userId: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('message_hidden')
    .insert({ message_id: messageId, user_id: userId });

  if (error && error.code !== '23505') {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new Error(
        'Выполните миграцию supabase/migration_v5_chat_presence.sql в Supabase, чтобы удалять сообщения только у себя'
      );
    }
    throw error;
  }
}

export async function pinChatMessage(
  conversationId: string,
  messageId: string | null
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('conversations')
    .update({ pinned_message_id: messageId })
    .eq('id', conversationId);

  if (error) {
    if (error.code === '42703' || error.message.toLowerCase().includes('pinned_message_id')) {
      throw new Error(
        'Выполните миграцию supabase/migration_v5_chat_presence.sql в Supabase для закрепления сообщений'
      );
    }
    throw error;
  }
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
