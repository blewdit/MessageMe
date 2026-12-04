import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Mic,
  Music,
  Phone,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Smile,
  SmilePlus,
  Sticker,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { resolveMediaUrl, supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useCall } from '../contexts/CallContext';
import { useToast } from '../contexts/ToastContext';
import {
  deleteMessageForEveryone,
  deleteMessageForMe,
  fetchConversations,
  fetchMessages,
  getOrCreateDirectConversation,
  markConversationRead,
  pinChatMessage,
  sendMessage,
  toggleMessageReaction,
} from '../services/chatService';
import { fetchSuggestedProfiles } from '../services/profilesService';
import { searchGlobal } from '../services/searchService';
import { uploadAudio, uploadImage, uploadVideoNote, uploadVoiceNote } from '../services/storageService';
import { fetchMyPerks } from '../services/storeService';
import { getStickerById } from '../data/stickers';
import type {
  ChatThemeId,
  ConversationPreview,
  FollowUser,
  Message,
  MessageReaction,
} from '../types';
import { Avatar } from '../components/Avatar';
import { AudioPlayer } from '../components/AudioPlayer';
import { EmojiPickerPopover, QUICK_REACTION_EMOJIS } from '../components/EmojiPickerPopover';
import { VideoNoteRecorderModal, VoiceRecorderBar } from '../components/MediaRecorders';
import { ConversationListSkeleton } from '../components/Skeletons';
import { StickerPickerPopover } from '../components/StickerPickerPopover';
import { StickerView } from '../components/StickerView';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { VideoNotePlayer } from '../components/VideoNotePlayer';
import { VoiceNotePlayer } from '../components/VoiceNotePlayer';
import {
  formatMessageTime,
  formatPresenceStatus,
  formatRelativeTime,
} from '../utils/formatters';
import { translateError } from '../utils/errors';
import { playReactionSound } from '../utils/sound';
import { isSafeHttpUrl, validateAudioFile, validateImageFile } from '../utils/validators';

interface MessagesPageProps {
  initialConversationId: string | null;
  onClearInitialConversation: () => void;
  onActiveConversationChange?: (conversationId: string | null) => void;
  onOpenProfile: (userId: string) => void;
  onOpenImage: (url: string) => void;
  onUnreadCountChange: (totalUnread: number) => void;
  onOpenStore?: () => void;
}

function getChatThemeCanvasClass(theme?: ChatThemeId | null): string {
  switch (theme) {
    case 'chat_cosmos':
      return 'chat-theme-cosmos';
    case 'chat_emerald':
      return 'chat-theme-emerald';
    case 'chat_sunset':
      return 'chat-theme-sunset';
    case 'chat_midnight':
      return 'chat-theme-midnight';
    default:
      return 'chat-canvas-bg';
  }
}

function getMessagePreviewLabel(
  msg?: {
    content?: string | null;
    image_url?: string | null;
    audio_url?: string | null;
    voice_url?: string | null;
    video_note_url?: string | null;
    sticker_id?: string | null;
  } | null
): string {
  if (!msg) return 'Сообщение';
  if (msg.content && msg.content.trim()) return msg.content.trim();
  if (msg.voice_url) return '🎤 Голосовое сообщение';
  if (msg.video_note_url) return '🎥 Видеосообщение';
  if (msg.sticker_id) {
    const st = getStickerById(msg.sticker_id);
    return st ? `${st.emoji} Стикер` : '✨ Стикер';
  }
  if (msg.audio_url) return '🎵 Аудио MP3';
  if (msg.image_url) return '📷 Фотография';
  return 'Сообщение';
}

function formatDayDivider(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msgDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - msgDayStart) / 86400000);
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function getDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function MessagesPage({
  initialConversationId,
  onClearInitialConversation,
  onActiveConversationChange,
  onOpenProfile,
  onOpenImage,
  onUnreadCountChange,
  onOpenStore,
}: MessagesPageProps) {
  const { user, profile } = useAuth();
  const { startAudioCall } = useCall();
  const { showToast } = useToast();
  const userId = user?.id ?? null;
  const isAdmin = profile?.role === 'admin';

  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [convSearch, setConvSearch] = useState('');
  const [text, setText] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [unlockedStickerPacks, setUnlockedStickerPacks] = useState<Set<string>>(() => new Set());
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [videoRecorderOpen, setVideoRecorderOpen] = useState(false);

  const [reactionBarMessageId, setReactionBarMessageId] = useState<string | null>(null);
  const [fullReactionMessageId, setFullReactionMessageId] = useState<string | null>(null);
  const [heartBurstMessageId, setHeartBurstMessageId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [messageToDelete, setMessageToDelete] = useState<Message | null>(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [, setPresenceTick] = useState(0);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userCandidates, setUserCandidates] = useState<FollowUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);
  activeConvIdRef.current = activeConvId;

  useEffect(() => {
    onActiveConversationChange?.(activeConvId);
    return () => {
      onActiveConversationChange?.(null);
    };
  }, [activeConvId, onActiveConversationChange]);

  const loadConversations = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await fetchConversations(userId);
      setConversations(list);
      const totalUnread = list.reduce((sum, c) => sum + c.unread_count, 0);
      onUnreadCountChange(totalUnread);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoadingConvs(false);
    }
  }, [userId, onUnreadCountChange, showToast]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!userId) return;
    fetchMyPerks(userId)
      .then((perks) => {
        const now = Date.now();
        const packs = new Set<string>();
        for (const p of perks) {
          if (p.expires_at && new Date(p.expires_at).getTime() <= now) continue;
          if (p.perk_id.startsWith('stickers_')) packs.add(p.perk_id);
        }
        setUnlockedStickerPacks(packs);
      })
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    setIsRecordingVoice(false);
    setStickerPickerOpen(false);
    setEmojiPickerOpen(false);
    setAttachMenuOpen(false);
  }, [activeConvId]);

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
      onClearInitialConversation();
    }
  }, [initialConversationId, onClearInitialConversation]);

  const prevScrollConvIdRef = useRef<string | null>(null);

  // Загрузка истории активного диалога и отметка прочтения
  useEffect(() => {
    if (!activeConvId || !userId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    setReactionBarMessageId(null);
    setFullReactionMessageId(null);
    fetchMessages(activeConvId)
      .then((list) => {
        if (cancelled) return;
        setMessages(list);
        markConversationRead(activeConvId, userId)
          .then(() => {
            setConversations((prev) => {
              const updated = prev.map((c) =>
                c.id === activeConvId ? { ...c, unread_count: 0 } : c
              );
              onUnreadCountChange(updated.reduce((sum, c) => sum + c.unread_count, 0));
              return updated;
            });
          })
          .catch(() => {});
      })
      .catch((err) => {
        if (!cancelled) showToast(translateError(err), 'error');
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConvId, userId, onUnreadCountChange, showToast]);

  // Прокрутка к последнему сообщению внутри контейнера чата
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || loadingMessages) return;
    const isConvSwitch = prevScrollConvIdRef.current !== activeConvId;
    prevScrollConvIdRef.current = activeConvId;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: isConvSwitch ? 'auto' : 'smooth',
    });
  }, [messages.length, activeConvId, loadingMessages]);

  // Realtime-подписка на сообщения, удаления, закрепления, статусы прочтения, онлайн и реакции
  useEffect(() => {
    const client = supabase;
    if (!client || !userId) return;

    const channel = client
      .channel(`messages-feed-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const incoming = payload.new as Message;

          if (incoming.conversation_id === activeConvIdRef.current) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, { ...incoming, reactions: [] }];
            });

            if (incoming.sender_id !== userId) {
              markConversationRead(incoming.conversation_id, userId).catch(() => {});
            }
          }

          loadConversations();
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const oldRow = payload.old as { id?: string; conversation_id?: string };
          if (!oldRow.id) return;
          setMessages((prev) => prev.filter((m) => m.id !== oldRow.id));
          setConversations((prev) =>
            prev.map((c) =>
              c.pinned_message_id === oldRow.id
                ? { ...c, pinned_message_id: null, pinned_message: null }
                : c
            )
          );
          loadConversations();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversations' },
        (payload) => {
          const updated = payload.new as { id: string; pinned_message_id?: string | null };
          if (!updated.id) return;
          loadConversations();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_members' },
        (payload) => {
          const updated = payload.new as {
            conversation_id: string;
            user_id: string;
            last_read_at: string;
          };
          if (!updated.conversation_id || updated.user_id === userId) return;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === updated.conversation_id
                ? { ...c, other_last_read_at: updated.last_read_at }
                : c
            )
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles' },
        (payload) => {
          const updated = payload.new as {
            id: string;
            last_seen_at?: string | null;
            show_last_seen?: boolean;
          };
          if (!updated.id || updated.id === userId) return;
          setConversations((prev) =>
            prev.map((c) =>
              c.other_user.id === updated.id
                ? {
                    ...c,
                    other_user: {
                      ...c.other_user,
                      last_seen_at:
                        updated.last_seen_at !== undefined
                          ? updated.last_seen_at
                          : c.other_user.last_seen_at,
                      show_last_seen:
                        updated.show_last_seen !== undefined
                          ? updated.show_last_seen
                          : c.other_user.show_last_seen,
                    },
                  }
                : c
            )
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reactions' },
        (payload) => {
          const r = payload.new as MessageReaction;
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== r.message_id) return m;
              const current = m.reactions || [];
              if (
                current.some(
                  (item) =>
                    item.id === r.id || (item.user_id === r.user_id && item.emoji === r.emoji)
                )
              ) {
                return m;
              }
              return { ...m, reactions: [...current, r] };
            })
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'message_reactions' },
        (payload) => {
          const oldRow = payload.old as Partial<MessageReaction>;
          if (!oldRow.id && !oldRow.message_id) return;
          setMessages((prev) =>
            prev.map((m) => {
              if (oldRow.message_id && m.id !== oldRow.message_id) return m;
              const current = m.reactions || [];
              const next = current.filter((item) => item.id !== oldRow.id);
              return next.length === current.length ? m : { ...m, reactions: next };
            })
          );
        }
      )
      .subscribe();

    // Периодическая синхронизация статусов прочтения, онлайна и переписки (для браузеров без стабильного WS)
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setPresenceTick((t) => t + 1);
        loadConversations();
      }
    }, 15000);

    return () => {
      window.clearInterval(refreshTimer);
      client.removeChannel(channel);
    };
  }, [userId, loadConversations]);

  // Поиск пользователей для нового диалога
  useEffect(() => {
    if (!newChatOpen || !userId) return;
    let cancelled = false;
    setSearchingUsers(true);

    const trimmed = userSearchQuery.trim();
    const timer = window.setTimeout(async () => {
      try {
        if (!trimmed) {
          const suggested = await fetchSuggestedProfiles(userId, 5);
          if (!cancelled) setUserCandidates(suggested.slice(0, 5));
        } else {
          const res = await searchGlobal(trimmed, userId);
          if (!cancelled)
            setUserCandidates(res.users.filter((u) => u.id !== userId).slice(0, 5));
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [newChatOpen, userSearchQuery, userId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.other_user.full_name.toLowerCase().includes(q) ||
        (c.other_user.username || '').toLowerCase().includes(q)
    );
  }, [conversations, convSearch]);

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) {
      window.setTimeout(() => textInputRef.current?.focus(), 0);
      return;
    }
    const err = validateImageFile(file, 8);
    if (err) {
      showToast(err, 'error');
      e.target.value = '';
      window.setTimeout(() => textInputRef.current?.focus(), 0);
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImagePreview(reader.result);
    };
    reader.readAsDataURL(file);
    window.setTimeout(() => textInputRef.current?.focus(), 0);
  };

  const handleSelectAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) {
      window.setTimeout(() => textInputRef.current?.focus(), 0);
      return;
    }
    const err = validateAudioFile(file, 15);
    if (err) {
      showToast(err, 'error');
      e.target.value = '';
      window.setTimeout(() => textInputRef.current?.focus(), 0);
      return;
    }
    setAudioFile(file);
    window.setTimeout(() => textInputRef.current?.focus(), 0);
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const clearAudio = () => {
    setAudioFile(null);
    if (audioInputRef.current) audioInputRef.current.value = '';
  };

  const submitMessage = useCallback(async () => {
    if (!userId || !activeConvId || sending) return;
    if (!text.trim() && !imageFile && !audioFile) return;

    setSending(true);
    setEmojiPickerOpen(false);
    try {
      let imageUrl: string | null = null;
      let audioUrl: string | null = null;
      let audioTitle: string | null = null;

      if (imageFile) {
        imageUrl = await uploadImage('chat-images', userId, imageFile, 8);
      }
      if (audioFile) {
        const uploaded = await uploadAudio(userId, audioFile);
        audioUrl = uploaded.url;
        audioTitle = uploaded.title;
      }

      const sent = await sendMessage({
        conversationId: activeConvId,
        senderId: userId,
        content: text,
        imageUrl,
        audioUrl,
        audioTitle,
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === sent.id)) return prev;
        return [...prev, sent];
      });

      setText('');
      clearImage();
      clearAudio();
      loadConversations();
      window.setTimeout(() => textInputRef.current?.focus(), 0);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSending(false);
    }
  }, [userId, activeConvId, sending, text, imageFile, audioFile, loadConversations, showToast]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage();
  };

  const handleSendVoice = useCallback(
    async (blob: Blob, durationSec: number) => {
      if (!userId || !activeConvId) return;
      const voiceUrl = await uploadVoiceNote(userId, blob);
      const sent = await sendMessage({
        conversationId: activeConvId,
        senderId: userId,
        content: '',
        voiceUrl,
        voiceDuration: durationSec,
      });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setIsRecordingVoice(false);
      loadConversations();
    },
    [userId, activeConvId, loadConversations]
  );

  const handleSendVideoNote = useCallback(
    async (blob: Blob, durationSec: number) => {
      if (!userId || !activeConvId) return;
      const videoNoteUrl = await uploadVideoNote(userId, blob);
      const sent = await sendMessage({
        conversationId: activeConvId,
        senderId: userId,
        content: '',
        videoNoteUrl,
        videoNoteDuration: durationSec,
      });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      loadConversations();
    },
    [userId, activeConvId, loadConversations]
  );

  const handleSendSticker = useCallback(
    async (stickerId: string) => {
      if (!userId || !activeConvId || sending) return;
      setSending(true);
      try {
        const sent = await sendMessage({
          conversationId: activeConvId,
          senderId: userId,
          content: '',
          stickerId,
        });
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
        loadConversations();
      } catch (err) {
        showToast(translateError(err), 'error');
      } finally {
        setSending(false);
      }
    },
    [userId, activeConvId, sending, loadConversations, showToast]
  );

  // Если фокус после выбора файла остался вне поля ввода, Enter всё равно отправит фото/аудио
  useEffect(() => {
    if (!activeConvId || (!imageFile && !audioFile)) return;
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const active = document.activeElement;
      if (active && active !== document.body && active.tagName !== 'INPUT') return;
      if (newChatOpen) return;
      e.preventDefault();
      submitMessage();
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [activeConvId, imageFile, audioFile, newChatOpen, submitMessage]);

  const triggerHeartBurst = (messageId: string) => {
    setHeartBurstMessageId(messageId);
    window.setTimeout(() => {
      setHeartBurstMessageId((curr) => (curr === messageId ? null : curr));
    }, 650);
  };

  const handleToggleReaction = async (message: Message, emoji: string, withBurst = false) => {
    if (!userId) return;
    setReactionBarMessageId(null);
    setFullReactionMessageId(null);

    const existingReactions = message.reactions || [];
    const mine = existingReactions.find((r) => r.user_id === userId && r.emoji === emoji);
    const hasReacted = Boolean(mine);

    if (!hasReacted) {
      playReactionSound();
      if (withBurst) {
        triggerHeartBurst(message.id);
      }
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== message.id) return m;
        const curr = m.reactions || [];
        if (hasReacted) {
          return {
            ...m,
            reactions: curr.filter((r) => !(r.user_id === userId && r.emoji === emoji)),
          };
        }
        return {
          ...m,
          reactions: [
            ...curr,
            {
              id: tempId,
              message_id: message.id,
              user_id: userId,
              emoji,
              created_at: new Date().toISOString(),
            },
          ],
        };
      })
    );

    try {
      const inserted = await toggleMessageReaction({
        messageId: message.id,
        userId,
        emoji,
        hasReacted,
      });

      if (inserted) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === message.id
              ? {
                  ...m,
                  reactions: (m.reactions || []).map((r) => (r.id === tempId ? inserted : r)),
                }
              : m
          )
        );
      }
    } catch (err) {
      // Откатываем локальную реакцию при ошибке
      setMessages((prev) =>
        prev.map((m) => (m.id === message.id ? { ...m, reactions: existingReactions } : m))
      );
      showToast(translateError(err), 'error');
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const input = textInputRef.current;
    if (!input) {
      setText((prev) => prev + emoji);
      return;
    }
    const start = input.selectionStart ?? text.length;
    const end = input.selectionEnd ?? text.length;
    const nextVal = text.slice(0, start) + emoji + text.slice(end);
    setText(nextVal);
    window.setTimeout(() => {
      input.focus();
      const cursor = start + emoji.length;
      input.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const handleMessagesScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distFromBottom > 240);
  };

  const handleStartDirectChat = async (targetUserId: string) => {
    try {
      const convId = await getOrCreateDirectConversation(targetUserId);
      setNewChatOpen(false);
      setUserSearchQuery('');
      await loadConversations();
      setActiveConvId(convId);
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };

  const handlePinMessage = async (msg: Message | null) => {
    if (!activeConvId) return;
    const nextPinnedId = msg && activeConversation?.pinned_message_id !== msg.id ? msg.id : null;
    const prevPinnedId = activeConversation?.pinned_message_id ?? null;
    const prevPinnedMsg = activeConversation?.pinned_message ?? null;

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId
          ? {
              ...c,
              pinned_message_id: nextPinnedId,
              pinned_message:
                nextPinnedId && msg
                  ? {
                      id: msg.id,
                      content: msg.content,
                      image_url: msg.image_url,
                      audio_url: msg.audio_url,
                      voice_url: msg.voice_url ?? null,
                      video_note_url: msg.video_note_url ?? null,
                      sticker_id: msg.sticker_id ?? null,
                      sender_id: msg.sender_id,
                      created_at: msg.created_at,
                    }
                  : null,
            }
          : c
      )
    );

    try {
      await pinChatMessage(activeConvId, nextPinnedId);
      showToast(nextPinnedId ? 'Сообщение закреплено в чате' : 'Сообщение откреплено', 'info');
    } catch (err) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? { ...c, pinned_message_id: prevPinnedId, pinned_message: prevPinnedMsg }
            : c
        )
      );
      showToast(translateError(err), 'error');
    }
  };

  const handleDeleteMessage = async (scope: 'me' | 'both') => {
    if (!messageToDelete || !userId || deletingMessage) return;
    const target = messageToDelete;
    setDeletingMessage(true);
    try {
      if (scope === 'both') {
        await deleteMessageForEveryone(target.id);
      } else {
        await deleteMessageForMe(target.id, userId);
      }

      setMessages((prev) => prev.filter((m) => m.id !== target.id));
      setConversations((prev) =>
        prev.map((c) =>
          c.pinned_message_id === target.id && scope === 'both'
            ? { ...c, pinned_message_id: null, pinned_message: null }
            : c
        )
      );
      setMessageToDelete(null);
      loadConversations();
      showToast(
        scope === 'both' ? 'Сообщение удалено у обоих собеседников' : 'Сообщение удалено у вас',
        'info'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeletingMessage(false);
    }
  };

  const scrollToMessage = (messageId: string) => {
    const el = scrollContainerRef.current?.querySelector<HTMLElement>(
      `[data-message-id="${messageId}"]`
    );
    if (!el) {
      showToast('Сообщение не найдено в текущей истории', 'info');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
    }, 1500);
  };

  const activePinnedMessage = useMemo(() => {
    if (!activeConversation?.pinned_message_id) return null;
    const inLoaded = messages.find((m) => m.id === activeConversation.pinned_message_id);
    if (inLoaded) return inLoaded;
    return activeConversation.pinned_message || null;
  }, [activeConversation, messages]);

  return (
    <div className="h-[calc(100dvh-6.25rem-env(safe-area-inset-bottom))] md:h-screen flex bg-[#F7F8FA] dark:bg-slate-950 overflow-hidden">
      {/* Левая колонка: список диалогов */}
      <div
        className={`w-full md:w-[320px] xl:w-[360px] border-r border-slate-200/80 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 shrink-0 ${
          activeConvId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Сообщения
            </h1>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setNewChatOpen(true)}
              aria-label="Новый диалог"
              className="h-9 px-3 rounded-xl bg-[#FFF2EF] hover:bg-[#FF5238] text-[#FF5238] hover:text-white dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Новый чат</span>
            </motion.button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="Поиск по диалогам..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-slate-200/70 dark:border-slate-700/60 focus:border-[#FF5238] dark:focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-2 space-y-1">
          {loadingConvs ? (
            <ConversationListSkeleton />
          ) : filteredConversations.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                <MessageCircle className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {convSearch ? 'Диалоги не найдены' : 'У вас пока нет диалогов'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Нажмите «Новый чат», чтобы начать переписку с пользователем.
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const active = conv.id === activeConvId;
              const previewText = conv.last_message
                ? getMessagePreviewLabel(conv.last_message)
                : 'Диалог создан';
              const previewPrefix =
                conv.last_message?.sender_id === userId ? 'Вы: ' : '';
              const presence = formatPresenceStatus(
                conv.other_user.last_seen_at,
                conv.other_user.show_last_seen
              );
              const isLastMineRead = Boolean(
                conv.last_message &&
                  conv.last_message.sender_id === userId &&
                  conv.other_last_read_at &&
                  new Date(conv.last_message.created_at).getTime() <=
                    new Date(conv.other_last_read_at).getTime()
              );

              return (
                <motion.button
                  key={conv.id}
                  layout
                  whileTap={{ scale: 0.99 }}
                  type="button"
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full p-2.5 sm:p-3 rounded-2xl flex items-center gap-3 text-left transition-colors cursor-pointer min-h-[60px] ${
                    active
                      ? 'bg-[#FFF5F2] dark:bg-blue-950/65 ring-1 ring-[#FF5238]/20 dark:ring-blue-500/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="relative shrink-0">
                    <Avatar
                      src={conv.other_user.avatar_url}
                      name={conv.other_user.full_name}
                      username={conv.other_user.username}
                      frame={conv.other_user.active_frame}
                      size="md"
                    />
                    {presence.isOnline && (
                      <span
                        title="В сети"
                        className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 min-w-0">
                        <p
                          className={`text-sm font-bold truncate ${
                            active
                              ? 'text-[#D6361F] dark:text-blue-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {conv.other_user.full_name}
                        </p>
                        {conv.other_user.is_verified && <VerifiedBadge size="xs" />}
                      </div>
                      {conv.last_message && (
                        <div className="flex items-center gap-1 shrink-0">
                          {conv.last_message.sender_id === userId &&
                            (isLastMineRead ? (
                              <CheckCheck
                                className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400"
                                aria-label="Прочитано"
                              />
                            ) : (
                              <Check
                                className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500"
                                aria-label="Отправлено"
                              />
                            ))}
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {formatRelativeTime(conv.last_message.created_at)}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        <span className="text-slate-400 dark:text-slate-500">{previewPrefix}</span>
                        {previewText}
                      </p>
                      <AnimatePresence>
                        {conv.unread_count > 0 && (
                          <motion.span
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.6, opacity: 0 }}
                            transition={{ duration: 0.16 }}
                            className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums"
                          >
                            {conv.unread_count}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </div>

      {/* Правая колонка: активная переписка */}
      <div
        className={`relative flex-1 flex flex-col ${getChatThemeCanvasClass(
          profile?.chat_theme
        )} min-w-0 ${activeConvId ? 'flex' : 'hidden md:flex'}`}
      >
        {!activeConvId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="w-14 h-14 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shadow-sm mb-4"
            >
              <MessageCircle className="w-7 h-7" />
            </motion.div>
            <h2
              className={`text-lg font-bold ${
                profile?.chat_theme === 'chat_cosmos' || profile?.chat_theme === 'chat_midnight'
                  ? 'text-white'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              Выберите диалог
            </h2>
            <p
              className={`mt-1 text-sm max-w-xs ${
                profile?.chat_theme === 'chat_cosmos' || profile?.chat_theme === 'chat_midnight'
                  ? 'text-slate-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Голосовые, видеосообщения, стикеры, фото и MP3 в одном пространстве.
            </p>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="mt-4 h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
            >
              Начать новый диалог
            </motion.button>
          </div>
        ) : (
          <>
            {/* Шапка чата */}
            <div className="h-14 sm:h-16 px-3 sm:px-6 bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0 z-10">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  aria-label="Назад к списку диалогов"
                  className="md:hidden w-10 h-10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                {activeConversation ? (
                  <button
                    type="button"
                    onClick={() => onOpenProfile(activeConversation.other_user.id)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                  >
                    <div className="relative shrink-0">
                      <Avatar
                        src={activeConversation.other_user.avatar_url}
                        name={activeConversation.other_user.full_name}
                        username={activeConversation.other_user.username}
                        frame={activeConversation.other_user.active_frame}
                        size="sm"
                      />
                      {formatPresenceStatus(
                        activeConversation.other_user.last_seen_at,
                        activeConversation.other_user.show_last_seen
                      ).isOnline && (
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#FF5238] dark:group-hover:text-blue-400 truncate transition-colors">
                          {activeConversation.other_user.full_name}
                        </p>
                        {activeConversation.other_user.is_verified && <VerifiedBadge size="xs" />}
                      </div>
                      {(() => {
                        const presence = formatPresenceStatus(
                          activeConversation.other_user.last_seen_at,
                          activeConversation.other_user.show_last_seen
                        );
                        return (
                          <p
                            className={`text-xs truncate ${
                              presence.isOnline
                                ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {presence.text}
                          </p>
                        );
                      })()}
                    </div>
                  </button>
                ) : (
                  <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                )}
              </div>

              {activeConversation && (
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => void startAudioCall(activeConversation.other_user)}
                    title="Аудиозвонок (для друзей)"
                    aria-label="Позвонить другу"
                    className="h-9 px-3 rounded-xl bg-[#FFF2EF] hover:bg-[#FF5238] text-[#FF5238] hover:text-white dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Позвонить</span>
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => onOpenProfile(activeConversation.other_user.id)}
                    className="hidden sm:inline-flex h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 items-center transition-colors cursor-pointer"
                  >
                    Профиль
                  </button>
                </div>
              )}
            </div>

            {/* Закреплённое сообщение в чате */}
            {activePinnedMessage && (
              <div className="px-3 sm:px-6 py-2 bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0 z-10">
                <button
                  type="button"
                  onClick={() => scrollToMessage(activePinnedMessage.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <Pin className="w-4 h-4 text-[#FF5238] dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#FF5238] dark:text-blue-400 leading-tight">
                      Закреплённое сообщение
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate group-hover:text-slate-900 dark:group-hover:text-white">
                      {getMessagePreviewLabel(activePinnedMessage)}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handlePinMessage(null)}
                  aria-label="Открепить сообщение"
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* История сообщений */}
            <div
              ref={scrollContainerRef}
              onScroll={handleMessagesScroll}
              className="flex-1 overflow-y-auto thin-scrollbar px-3 sm:px-6 py-4"
            >
              {loadingMessages ? (
                <div className="h-full flex items-center justify-center gap-2 text-sm text-slate-400 dark:text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400" />
                  <span>Загрузка переписки...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <div className="mm-card px-6 py-5 bg-white/95 dark:bg-slate-900/95">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Сообщений пока нет
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Отправьте приветствие, эмодзи, фотографию или MP3!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto">
                  {messages.map((msg, idx) => {
                    const isMine = msg.sender_id === userId;
                    const prev = idx > 0 ? messages[idx - 1] : null;
                    const next = idx < messages.length - 1 ? messages[idx + 1] : null;

                    const showDayDivider =
                      !prev || getDayKey(prev.created_at) !== getDayKey(msg.created_at);

                    const sameSenderAsPrev =
                      Boolean(prev) &&
                      !showDayDivider &&
                      prev!.sender_id === msg.sender_id &&
                      new Date(msg.created_at).getTime() - new Date(prev!.created_at).getTime() <
                        180000;

                    const sameSenderAsNext =
                      Boolean(next) &&
                      getDayKey(next!.created_at) === getDayKey(msg.created_at) &&
                      next!.sender_id === msg.sender_id &&
                      new Date(next!.created_at).getTime() - new Date(msg.created_at).getTime() <
                        180000;

                    const resolvedImg = resolveMediaUrl(msg.image_url);
                    const safeImg = isSafeHttpUrl(resolvedImg) ? resolvedImg : null;

                    // Группировка реакций по эмодзи
                    const reactionGroups = new Map<
                      string,
                      { count: number; reactedByMe: boolean }
                    >();
                    for (const r of msg.reactions || []) {
                      const entry = reactionGroups.get(r.emoji) || {
                        count: 0,
                        reactedByMe: false,
                      };
                      entry.count += 1;
                      if (r.user_id === userId) entry.reactedByMe = true;
                      reactionGroups.set(r.emoji, entry);
                    }

                    const bubbleRadiusClass = isMine
                      ? `${sameSenderAsPrev ? 'rounded-tr-md' : 'rounded-tr-2xl'} ${
                          sameSenderAsNext ? 'rounded-br-md' : 'rounded-br-sm'
                        } rounded-l-2xl`
                      : `${sameSenderAsPrev ? 'rounded-tl-md' : 'rounded-tl-2xl'} ${
                          sameSenderAsNext ? 'rounded-bl-md' : 'rounded-bl-sm'
                        } rounded-r-2xl`;

                    const showReactionPicker = reactionBarMessageId === msg.id;
                    const showFullReactionPicker = fullReactionMessageId === msg.id;
                    const isPinnedMsg = activeConversation?.pinned_message_id === msg.id;
                    const isHighlighted = highlightedMsgId === msg.id;
                    const isReadByOther = Boolean(
                      isMine &&
                        activeConversation?.other_last_read_at &&
                        new Date(msg.created_at).getTime() <=
                          new Date(activeConversation.other_last_read_at).getTime()
                    );

                    return (
                      <div
                        key={msg.id}
                        data-message-id={msg.id}
                        className={`rounded-2xl transition-colors duration-500 ${
                          isHighlighted ? 'bg-[#FF5238]/12 dark:bg-blue-500/20 px-1 -mx-1' : ''
                        }`}
                      >
                        {showDayDivider && (
                          <div className="my-4 flex justify-center">
                            <span className="px-3.5 py-1 rounded-full bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shadow-2xs">
                              {formatDayDivider(msg.created_at)}
                            </span>
                          </div>
                        )}

                        <motion.div
                          layout="position"
                          initial={{
                            opacity: 0,
                            x: isMine ? 14 : -14,
                            y: 8,
                            scale: 0.96,
                          }}
                          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                          transition={{
                            duration: 0.16,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className={`group flex flex-col ${
                            isMine ? 'items-end' : 'items-start'
                          } ${sameSenderAsPrev ? 'mt-1' : 'mt-3'}`}
                        >
                          <div
                            className={`relative flex items-end gap-1.5 max-w-[88%] sm:max-w-[72%] ${
                              isMine ? 'flex-row-reverse' : 'flex-row'
                            }`}
                          >
                            {/* Пузырь сообщения / прозрачный контейнер для стикеров и видеосообщений */}
                            {(() => {
                              const isStickerOnly = Boolean(
                                msg.sticker_id &&
                                  !msg.content &&
                                  !safeImg &&
                                  !msg.audio_url &&
                                  !msg.voice_url &&
                                  !msg.video_note_url
                              );
                              const isVideoNoteOnly = Boolean(
                                msg.video_note_url &&
                                  !msg.content &&
                                  !safeImg &&
                                  !msg.audio_url &&
                                  !msg.voice_url &&
                                  !msg.sticker_id
                              );
                              const transparentShell = isStickerOnly || isVideoNoteOnly;

                              return (
                                <motion.div
                                  whileTap={{ scale: 0.992 }}
                                  onDoubleClick={() => handleToggleReaction(msg, '❤️', true)}
                                  className={`relative select-text transition-shadow ${
                                    transparentShell
                                      ? 'p-0.5'
                                      : `px-3.5 py-2.5 shadow-xs ${bubbleRadiusClass} ${
                                          isMine
                                            ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                                            : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                                        }`
                                  }`}
                                >
                                  <AnimatePresence>
                                    {heartBurstMessageId === msg.id && (
                                      <motion.div
                                        initial={{ opacity: 0, scale: 0.3, y: 6 }}
                                        animate={{
                                          opacity: [0, 1, 1, 0],
                                          scale: [0.3, 1.45, 1.15, 0.9],
                                          y: [6, -16, -24, -34],
                                        }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
                                        className="pointer-events-none absolute inset-0 flex items-center justify-center z-20 text-3xl drop-shadow-md"
                                      >
                                        ❤️
                                      </motion.div>
                                    )}
                                  </AnimatePresence>

                                  {msg.sticker_id && (
                                    <div className={isStickerOnly ? '' : 'mb-1.5'}>
                                      <StickerView stickerId={msg.sticker_id} size="lg" />
                                    </div>
                                  )}

                                  {msg.video_note_url && (
                                    <div className={isVideoNoteOnly ? '' : 'mb-1.5'}>
                                      <VideoNotePlayer
                                        src={msg.video_note_url}
                                        durationSec={msg.video_note_duration}
                                      />
                                    </div>
                                  )}

                                  {msg.voice_url && (
                                    <div className="mb-1">
                                      <VoiceNotePlayer
                                        src={msg.voice_url}
                                        durationSec={msg.voice_duration}
                                        inverted={isMine}
                                      />
                                    </div>
                                  )}

                                  {safeImg && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenImage(safeImg)}
                                      className="block mb-1.5 rounded-xl overflow-hidden cursor-zoom-in"
                                    >
                                      <img
                                        src={safeImg}
                                        alt="Вложение"
                                        referrerPolicy="no-referrer"
                                        loading="lazy"
                                        className="max-h-64 w-auto object-cover rounded-xl hover:scale-[1.015] transition-transform duration-200"
                                      />
                                    </button>
                                  )}

                                  {msg.audio_url && (
                                    <div className="mb-1.5 min-w-[215px] sm:min-w-[265px]">
                                      <AudioPlayer
                                        src={msg.audio_url}
                                        title={msg.audio_title}
                                        inverted={isMine}
                                      />
                                    </div>
                                  )}

                                  {msg.content && (
                                    <p className="text-[14px] sm:text-[14.5px] whitespace-pre-wrap break-words leading-relaxed">
                                      {msg.content}
                                    </p>
                                  )}

                                  <div
                                    className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                                      transparentShell
                                        ? 'inline-flex ml-auto px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-white shadow-2xs'
                                        : isMine
                                          ? 'text-white/80'
                                          : 'text-neutral-400 dark:text-slate-500'
                                    }`}
                                  >
                                    {isPinnedMsg && (
                                      <Pin className="w-2.5 h-2.5 opacity-80" aria-label="Закреплено" />
                                    )}
                                    <span>{formatMessageTime(msg.created_at)}</span>
                                    {isMine &&
                                      (isReadByOther ? (
                                        <CheckCheck className="w-3.5 h-3.5" aria-label="Прочитано" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5 opacity-80" aria-label="Отправлено" />
                                      ))}
                                  </div>
                                </motion.div>
                              );
                            })()}

                            {/* Кнопки действий с сообщением: реакция, закрепить, удалить */}
                            <div className="relative shrink-0 self-center flex items-center gap-1">
                              <motion.button
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.88 }}
                                type="button"
                                onClick={() => {
                                  setFullReactionMessageId(null);
                                  setReactionBarMessageId((curr) =>
                                    curr === msg.id ? null : msg.id
                                  );
                                }}
                                aria-label="Поставить реакцию"
                                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                                  showReactionPicker || showFullReactionPicker
                                    ? 'opacity-100 bg-white dark:bg-slate-800 text-[#FF5238] dark:text-blue-400 shadow-sm'
                                    : 'opacity-75 sm:opacity-0 sm:group-hover:opacity-100 bg-white/85 dark:bg-slate-900/85 text-neutral-400 hover:text-[#FF5238] dark:hover:text-blue-400 border border-neutral-200/70 dark:border-slate-700/70'
                                }`}
                              >
                                <SmilePlus className="w-3.5 h-3.5" />
                              </motion.button>

                              <motion.button
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.88 }}
                                type="button"
                                onClick={() => handlePinMessage(msg)}
                                title={isPinnedMsg ? 'Открепить сообщение' : 'Закрепить сообщение'}
                                aria-label={isPinnedMsg ? 'Открепить сообщение' : 'Закрепить сообщение'}
                                className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                                  isPinnedMsg
                                    ? 'opacity-100 bg-[#FFF2EF] dark:bg-blue-950 text-[#FF5238] dark:text-blue-400 border border-[#FF5238]/30 dark:border-blue-500/40'
                                    : 'opacity-75 sm:opacity-0 sm:group-hover:opacity-100 bg-white/85 dark:bg-slate-900/85 text-neutral-400 hover:text-[#FF5238] dark:hover:text-blue-400 border border-neutral-200/70 dark:border-slate-700/70'
                                }`}
                              >
                                {isPinnedMsg ? (
                                  <PinOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Pin className="w-3.5 h-3.5" />
                                )}
                              </motion.button>

                              <motion.button
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.88 }}
                                type="button"
                                onClick={() => setMessageToDelete(msg)}
                                title="Удалить сообщение"
                                aria-label="Удалить сообщение"
                                className="w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer opacity-75 sm:opacity-0 sm:group-hover:opacity-100 bg-white/85 dark:bg-slate-900/85 text-neutral-400 hover:text-red-600 dark:hover:text-red-400 border border-neutral-200/70 dark:border-slate-700/70"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </motion.button>

                              <AnimatePresence>
                                {showReactionPicker && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-20"
                                      onClick={() => setReactionBarMessageId(null)}
                                    />
                                    <motion.div
                                      initial={{ opacity: 0, scale: 0.82, y: idx < 2 ? -8 : 8 }}
                                      animate={{ opacity: 1, scale: 1, y: 0 }}
                                      exit={{ opacity: 0, scale: 0.84, y: idx < 2 ? -6 : 6 }}
                                      transition={{
                                        type: 'spring',
                                        stiffness: 420,
                                        damping: 26,
                                        mass: 0.8,
                                      }}
                                      className={`absolute ${idx < 2 ? 'top-9' : 'bottom-9'} z-30 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-neutral-200/90 dark:border-slate-700/80 shadow-xl ${
                                        isMine
                                          ? idx < 2
                                            ? 'right-0 origin-top-right'
                                            : 'right-0 origin-bottom-right'
                                          : idx < 2
                                            ? 'left-0 origin-top-left'
                                            : 'left-0 origin-bottom-left'
                                      }`}
                                    >
                                      {QUICK_REACTION_EMOJIS.map((em, i) => (
                                        <motion.button
                                          key={em}
                                          type="button"
                                          initial={{ opacity: 0, scale: 0.4, y: 6 }}
                                          animate={{ opacity: 1, scale: 1, y: 0 }}
                                          transition={{
                                            delay: i * 0.025,
                                            type: 'spring',
                                            stiffness: 500,
                                            damping: 24,
                                          }}
                                          whileHover={{ scale: 1.32, y: -4 }}
                                          whileTap={{ scale: 0.84 }}
                                          onClick={() => handleToggleReaction(msg, em, em === '❤️')}
                                          className="w-8 h-8 rounded-full hover:bg-neutral-100/90 dark:hover:bg-slate-800/90 flex items-center justify-center text-lg leading-none cursor-pointer"
                                        >
                                          {em}
                                        </motion.button>
                                      ))}
                                      <motion.button
                                        type="button"
                                        whileHover={{ scale: 1.15 }}
                                        whileTap={{ scale: 0.88 }}
                                        onClick={() => {
                                          setReactionBarMessageId(null);
                                          setFullReactionMessageId(msg.id);
                                        }}
                                        aria-label="Все смайлики для реакции"
                                        className="w-7 h-7 ml-0.5 rounded-full bg-neutral-100 dark:bg-slate-800 hover:bg-[#FFF2EF] dark:hover:bg-blue-950/80 text-neutral-500 hover:text-[#FF5238] dark:text-slate-300 dark:hover:text-blue-400 flex items-center justify-center cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </motion.button>
                                    </motion.div>
                                  </>
                                )}
                              </AnimatePresence>

                              <EmojiPickerPopover
                                open={showFullReactionPicker}
                                onClose={() => setFullReactionMessageId(null)}
                                onSelect={(em) => handleToggleReaction(msg, em, em === '❤️')}
                                align={isMine ? 'right' : 'left'}
                                placement={idx < 2 ? 'bottom' : 'top'}
                                layoutGroupId={`msg-react-tabs-${msg.id}`}
                              />
                            </div>
                          </div>

                          {/* Отображение реакций под пузырём */}
                          <AnimatePresence initial={false}>
                            {reactionGroups.size > 0 && (
                              <motion.div
                                layout
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                                className={`mt-1.5 flex flex-wrap gap-1 ${
                                  isMine ? 'justify-end' : 'justify-start'
                                }`}
                              >
                                <AnimatePresence mode="popLayout" initial={false}>
                                  {Array.from(reactionGroups.entries()).map(([emoji, info]) => (
                                    <motion.button
                                      key={emoji}
                                      layout
                                      initial={{ scale: 0.4, opacity: 0 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      exit={{ scale: 0.4, opacity: 0 }}
                                      whileHover={{ scale: 1.07 }}
                                      whileTap={{ scale: 0.88 }}
                                      transition={{
                                        type: 'spring',
                                        stiffness: 420,
                                        damping: 26,
                                        mass: 0.75,
                                      }}
                                      type="button"
                                      onClick={() => handleToggleReaction(msg, emoji, emoji === '❤️')}
                                      className={`h-6.5 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer tabular-nums shadow-2xs ${
                                        info.reactedByMe
                                          ? 'bg-[#FFF2EF] dark:bg-blue-950/85 border-[#FF5238]/45 dark:border-blue-500/65 text-[#E03521] dark:text-blue-300'
                                          : 'bg-white/95 dark:bg-slate-900/95 border-neutral-200/80 dark:border-slate-700 text-neutral-700 dark:text-slate-300 hover:border-neutral-300 dark:hover:border-slate-600'
                                      }`}
                                    >
                                      <motion.span
                                        key={`${emoji}-${info.reactedByMe ? 'on' : 'off'}`}
                                        initial={{ scale: 1.35, rotate: -10 }}
                                        animate={{ scale: 1, rotate: 0 }}
                                        transition={{ type: 'spring', stiffness: 480, damping: 20 }}
                                        className="text-sm leading-none inline-block"
                                      >
                                        {emoji}
                                      </motion.span>
                                      {info.count > 1 && (
                                        <AnimatePresence mode="popLayout" initial={false}>
                                          <motion.span
                                            key={info.count}
                                            initial={{ opacity: 0, y: -6 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 6 }}
                                            transition={{ duration: 0.16 }}
                                          >
                                            {info.count}
                                          </motion.span>
                                        </AnimatePresence>
                                      )}
                                    </motion.button>
                                  ))}
                                </AnimatePresence>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Плавающая кнопка "Вниз" */}
            <AnimatePresence>
              {showScrollBottom && (
                <motion.button
                  initial={{ opacity: 0, y: 12, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.85 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 28 }}
                  type="button"
                  onClick={() =>
                    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
                  }
                  aria-label="Прокрутить вниз"
                  className="absolute right-4 sm:right-6 bottom-20 w-10 h-10 rounded-full bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 shadow-lg flex items-center justify-center cursor-pointer z-10 hover:text-[#FF5238] dark:hover:text-blue-400"
                >
                  <ArrowDown className="w-4 h-4" />
                </motion.button>
              )}
            </AnimatePresence>

            {/* Панель отправки сообщения */}
            <form
              onSubmit={handleSend}
              className="relative p-2.5 sm:p-3.5 bg-white/92 dark:bg-slate-900/92 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800/80 shrink-0"
            >
              <AnimatePresence>
                {(imagePreview || audioFile) && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, y: 6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: 6 }}
                    transition={{ duration: 0.16 }}
                    className="mb-2.5 flex flex-wrap items-center gap-3 max-w-3xl mx-auto overflow-hidden"
                  >
                    {imagePreview && (
                      <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="relative inline-block pt-1 pr-1"
                      >
                        <img
                          src={imagePreview}
                          alt="Предпросмотр"
                          className="h-18 w-18 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs"
                        />
                        <button
                          type="button"
                          onClick={clearImage}
                          aria-label="Убрать изображение"
                          className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer hover:bg-black"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    )}

                    {audioFile && (
                      <motion.div
                        initial={{ scale: 0.94, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="h-10 pl-3 pr-2 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/60 border border-[#FF5238]/25 dark:border-blue-500/30 flex items-center gap-2 max-w-[260px]"
                      >
                        <Music className="w-4 h-4 text-[#FF5238] dark:text-blue-400 shrink-0" />
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {audioFile.name}
                        </span>
                        <button
                          type="button"
                          onClick={clearAudio}
                          aria-label="Убрать MP3"
                          className="w-6 h-6 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {isRecordingVoice ? (
                <VoiceRecorderBar
                  onSendVoice={handleSendVoice}
                  onCancel={() => setIsRecordingVoice(false)}
                  onError={(m) => showToast(m, 'error')}
                />
              ) : (
                <div className="max-w-3xl mx-auto flex items-center gap-1 sm:gap-1.5 relative">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleSelectImage}
                    tabIndex={-1}
                    className="hidden"
                  />
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept=".mp3,audio/mpeg,audio/mp3"
                    onChange={handleSelectAudio}
                    tabIndex={-1}
                    className="hidden"
                  />

                  {/* Мобильная кнопка вложений (+), чтобы не сжимать поле ввода на узких экранах */}
                  <div className="relative sm:hidden shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setEmojiPickerOpen(false);
                        setStickerPickerOpen(false);
                        setAttachMenuOpen((v) => !v);
                      }}
                      aria-label="Прикрепить медиа"
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        attachMenuOpen
                          ? 'bg-[#FFF2EF] dark:bg-blue-500/20 text-[#FF5238] dark:text-blue-400'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Plus
                        className={`w-5 h-5 transition-transform duration-150 ${
                          attachMenuOpen ? 'rotate-45' : ''
                        }`}
                      />
                    </button>

                    <AnimatePresence>
                      {attachMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() => setAttachMenuOpen(false)}
                          />
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.96 }}
                            transition={{ duration: 0.14 }}
                            className="absolute left-0 bottom-12 z-30 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl p-1.5 space-y-0.5"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setAttachMenuOpen(false);
                                fileInputRef.current?.click();
                              }}
                              className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <ImageIcon className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                              <span>Фотография</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAttachMenuOpen(false);
                                audioInputRef.current?.click();
                              }}
                              className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Music className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                              <span>Аудио MP3</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAttachMenuOpen(false);
                                setVideoRecorderOpen(true);
                              }}
                              className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Video className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                              <span>Видеосообщение</span>
                            </button>
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Прямые кнопки фото и MP3 на sm+ */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => fileInputRef.current?.click()}
                    title="Фото"
                    aria-label="Прикрепить изображение"
                    className="hidden sm:flex w-10 h-10 rounded-xl text-slate-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15 items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <ImageIcon className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => audioInputRef.current?.click()}
                    title="Аудио MP3"
                    aria-label="Прикрепить MP3"
                    className="hidden sm:flex w-10 h-10 rounded-xl text-slate-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15 items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Music className="w-5 h-5" />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setEmojiPickerOpen(false);
                        setStickerPickerOpen((v) => !v);
                      }}
                      title="Донатные стикеры"
                      aria-label="Выбрать стикер"
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        stickerPickerOpen
                          ? 'bg-[#FFF2EF] dark:bg-blue-500/20 text-[#FF5238] dark:text-blue-400'
                          : 'text-slate-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15'
                      }`}
                    >
                      <Sticker className="w-5 h-5" />
                    </button>

                    <StickerPickerPopover
                      open={stickerPickerOpen}
                      unlockedPacks={unlockedStickerPacks}
                      isAdmin={isAdmin}
                      onClose={() => setStickerPickerOpen(false)}
                      onSelectSticker={handleSendSticker}
                      onOpenStore={onOpenStore}
                    />
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setStickerPickerOpen(false);
                        setEmojiPickerOpen((v) => !v);
                      }}
                      title="Смайлики"
                      aria-label="Выбрать смайлик"
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        emojiPickerOpen
                          ? 'bg-[#FFF2EF] dark:bg-blue-500/20 text-[#FF5238] dark:text-blue-400'
                          : 'text-slate-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15'
                      }`}
                    >
                      <Smile className="w-5 h-5" />
                    </button>

                    <EmojiPickerPopover
                      open={emojiPickerOpen}
                      onClose={() => setEmojiPickerOpen(false)}
                      onSelect={handleInsertEmoji}
                      align="left"
                      layoutGroupId="composer-emoji-tabs"
                    />
                  </div>

                  <input
                    ref={textInputRef}
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        submitMessage();
                      }
                    }}
                    placeholder="Сообщение..."
                    maxLength={4000}
                    className="flex-1 min-w-0 h-10 sm:h-11 px-3.5 sm:px-4 rounded-2xl bg-[#F7F8FA] dark:bg-slate-800/90 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-slate-200/70 dark:border-slate-700/60 focus:border-[#FF5238] dark:focus:border-blue-500 transition-colors"
                  />

                  <button
                    type="button"
                    onClick={() => setVideoRecorderOpen(true)}
                    title="Записать видеосообщение"
                    aria-label="Записать видеосообщение"
                    className="hidden sm:flex w-10 h-10 rounded-xl text-slate-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15 items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Video className="w-5 h-5" />
                  </button>

                  {text.trim() || imageFile || audioFile ? (
                    <motion.button
                      whileTap={{ scale: 0.92 }}
                      type="submit"
                      disabled={sending}
                      aria-label="Отправить сообщение"
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </motion.button>
                  ) : (
                    <motion.button
                      whileTap={{ scale: 0.92 }}
                      type="button"
                      onClick={() => setIsRecordingVoice(true)}
                      title="Записать голосовое сообщение"
                      aria-label="Записать голосовое сообщение"
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-xs"
                    >
                      <Mic className="w-[18px] h-[18px]" />
                    </motion.button>
                  )}
                </div>
              )}
            </form>
          </>
        )}
      </div>

      {/* Модалка нового диалога */}
      <AnimatePresence>
        {newChatOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setNewChatOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Новый диалог
                </h2>
                <button
                  type="button"
                  onClick={() => setNewChatOpen(false)}
                  aria-label="Закрыть"
                  className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 border-b border-neutral-100 dark:border-slate-800">
                <div className="relative">
                  <Search className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    placeholder="Найти пользователя по имени или @username..."
                    autoFocus
                    className="w-full h-10 pl-10 pr-3 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto thin-scrollbar p-2 space-y-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                {searchingUsers ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-400 dark:text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Поиск пользователей...</span>
                  </div>
                ) : userCandidates.length === 0 ? (
                  <p className="py-8 text-center text-xs text-neutral-500 dark:text-slate-400">
                    Пользователи не найдены
                  </p>
                ) : (
                  userCandidates.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => handleStartDirectChat(candidate.id)}
                      className="w-full p-2.5 rounded-xl hover:bg-[#FFF2EF]/70 dark:hover:bg-slate-800 flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <Avatar
                        src={candidate.avatar_url}
                        name={candidate.full_name}
                        username={candidate.username}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#141416] dark:text-slate-100 truncate">
                          {candidate.full_name}
                        </p>
                        {candidate.username && (
                          <p className="text-xs font-mono text-neutral-500 dark:text-slate-400 truncate">
                            @{candidate.username}
                          </p>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Модалка удаления сообщения: у себя или у обоих */}
      <AnimatePresence>
        {messageToDelete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !deletingMessage && setMessageToDelete(null)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Удалить сообщение?
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {getMessagePreviewLabel(messageToDelete)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingMessage}
                  onClick={() => setMessageToDelete(null)}
                  aria-label="Закрыть"
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={deletingMessage}
                  onClick={() => handleDeleteMessage('both')}
                  className="w-full h-11 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {deletingMessage && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    Удалить у себя и у{' '}
                    {activeConversation?.other_user.full_name || 'собеседника'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={deletingMessage}
                  onClick={() => handleDeleteMessage('me')}
                  className="w-full h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Удалить только у меня
                </button>

                <button
                  type="button"
                  disabled={deletingMessage}
                  onClick={() => setMessageToDelete(null)}
                  className="w-full h-10 px-4 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <VideoNoteRecorderModal
        open={videoRecorderOpen}
        onClose={() => setVideoRecorderOpen(false)}
        onSendVideoNote={handleSendVideoNote}
        onError={(m) => showToast(m, 'error')}
      />
    </div>
  );
}
