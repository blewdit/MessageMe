import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Music,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { resolveMediaUrl, supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchConversations,
  fetchMessages,
  getOrCreateDirectConversation,
  markConversationRead,
  sendMessage,
} from '../services/chatService';
import { fetchSuggestedProfiles } from '../services/profilesService';
import { searchGlobal } from '../services/searchService';
import { uploadAudio, uploadImage } from '../services/storageService';
import type { ConversationPreview, FollowUser, Message } from '../types';
import { Avatar } from '../components/Avatar';
import { AudioPlayer } from '../components/AudioPlayer';
import { ConversationListSkeleton } from '../components/Skeletons';
import { formatMessageTime, formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';
import { isSafeHttpUrl, validateAudioFile, validateImageFile } from '../utils/validators';

interface MessagesPageProps {
  initialConversationId: string | null;
  onClearInitialConversation: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenImage: (url: string) => void;
  onUnreadCountChange: (totalUnread: number) => void;
}

export function MessagesPage({
  initialConversationId,
  onClearInitialConversation,
  onOpenProfile,
  onOpenImage,
  onUnreadCountChange,
}: MessagesPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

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

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userCandidates, setUserCandidates] = useState<FollowUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);
  activeConvIdRef.current = activeConvId;

  const loadConversations = useCallback(async () => {
    if (!user) return;
    try {
      const list = await fetchConversations(user.id);
      setConversations(list);
      const totalUnread = list.reduce((sum, c) => sum + c.unread_count, 0);
      onUnreadCountChange(totalUnread);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoadingConvs(false);
    }
  }, [user, onUnreadCountChange, showToast]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
      onClearInitialConversation();
    }
  }, [initialConversationId, onClearInitialConversation]);

  // Загрузка истории активного диалога и отметка прочтения
  useEffect(() => {
    if (!activeConvId || !user) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    fetchMessages(activeConvId)
      .then((list) => {
        if (cancelled) return;
        setMessages(list);
        markConversationRead(activeConvId, user.id)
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
  }, [activeConvId, user, onUnreadCountChange, showToast]);

  // Прокрутка к последнему сообщению
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  // Realtime-подписка на новые сообщения
  useEffect(() => {
    const client = supabase;
    if (!client || !user) return;

    const channel = client
      .channel(`messages-feed-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const incoming = payload.new as Message;

          if (incoming.conversation_id === activeConvIdRef.current) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev, incoming];
            });

            if (incoming.sender_id !== user.id) {
              markConversationRead(incoming.conversation_id, user.id).catch(() => {});
            }
          }

          loadConversations();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [user, loadConversations]);

  // Поиск пользователей для нового диалога
  useEffect(() => {
    if (!newChatOpen || !user) return;
    let cancelled = false;
    setSearchingUsers(true);

    const trimmed = userSearchQuery.trim();
    const timer = window.setTimeout(async () => {
      try {
        if (!trimmed) {
          const suggested = await fetchSuggestedProfiles(user.id, 12);
          if (!cancelled) setUserCandidates(suggested);
        } else {
          const res = await searchGlobal(trimmed, user.id);
          if (!cancelled) setUserCandidates(res.users.filter((u) => u.id !== user.id));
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
  }, [newChatOpen, userSearchQuery, user]);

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
    if (!user || !activeConvId || sending) return;
    if (!text.trim() && !imageFile && !audioFile) return;

    setSending(true);
    try {
      let imageUrl: string | null = null;
      let audioUrl: string | null = null;
      let audioTitle: string | null = null;

      if (imageFile) {
        imageUrl = await uploadImage('chat-images', user.id, imageFile, 8);
      }
      if (audioFile) {
        const uploaded = await uploadAudio(user.id, audioFile);
        audioUrl = uploaded.url;
        audioTitle = uploaded.title;
      }

      const sent = await sendMessage({
        conversationId: activeConvId,
        senderId: user.id,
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
  }, [user, activeConvId, sending, text, imageFile, audioFile, loadConversations, showToast]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage();
  };

  // Если фокус после выбора файла остался вне поля ввода, Enter всё равно отправит фото/аудио
  useEffect(() => {
    if (!activeConvId || (!imageFile && !audioFile)) return;
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const active = document.activeElement;
      if (active && active.tagName === 'TEXTAREA') return;
      if (newChatOpen) return;
      e.preventDefault();
      submitMessage();
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [activeConvId, imageFile, audioFile, newChatOpen, submitMessage]);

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

  return (
    <div className="h-[calc(100dvh-6.5rem)] md:h-screen flex bg-white dark:bg-slate-950 overflow-hidden">
      {/* Левая колонка: список диалогов */}
      <div
        className={`w-full md:w-80 xl:w-96 border-r border-neutral-200/80 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 shrink-0 ${
          activeConvId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-neutral-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-extrabold text-[#141416] dark:text-slate-100">Сообщения</h1>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              aria-label="Новый диалог"
              className="h-9 px-3 rounded-xl bg-[#FFF2EF] hover:bg-[#FF5238] text-[#FF5238] hover:text-white dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Новый чат</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="Поиск по диалогам..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-xs sm:text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500"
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
              <p className="text-sm font-bold text-[#141416] dark:text-slate-100">
                {convSearch ? 'Диалоги не найдены' : 'У вас пока нет диалогов'}
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-slate-400">
                Нажмите «Новый чат», чтобы начать переписку с пользователем.
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const active = conv.id === activeConvId;
              const previewText = conv.last_message
                ? conv.last_message.content ||
                  (conv.last_message.audio_url ? 'Аудио MP3' : 'Фотография')
                : 'Диалог создан';
              const previewPrefix =
                conv.last_message?.sender_id === user?.id ? 'Вы: ' : '';

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full p-3 rounded-2xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFF2EF] dark:bg-blue-950/60'
                      : 'hover:bg-neutral-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Avatar
                    src={conv.other_user.avatar_url}
                    name={conv.other_user.full_name}
                    username={conv.other_user.username}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm font-bold truncate ${
                          active
                            ? 'text-[#C72B16] dark:text-blue-300'
                            : 'text-[#141416] dark:text-slate-100'
                        }`}
                      >
                        {conv.other_user.full_name}
                      </p>
                      {conv.last_message && (
                        <span className="text-[11px] text-neutral-400 dark:text-slate-500 shrink-0 tabular-nums">
                          {formatRelativeTime(conv.last_message.created_at)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-neutral-500 dark:text-slate-400 truncate">
                        <span className="text-neutral-400 dark:text-slate-500">{previewPrefix}</span>
                        {previewText}
                      </p>
                      {conv.unread_count > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Правая колонка: активная переписка */}
      <div
        className={`flex-1 flex flex-col bg-[#F6F6F8] dark:bg-[#070B14] min-w-0 ${
          activeConvId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activeConvId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-14 h-14 rounded-3xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shadow-xs mb-4">
              <MessageCircle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-[#141416] dark:text-slate-100">
              Выберите диалог
            </h2>
            <p className="mt-1 text-sm text-neutral-500 dark:text-slate-400 max-w-xs">
              Откройте существующую переписку слева или начните новый чат с любым участником.
            </p>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="mt-4 h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
            >
              Начать новый диалог
            </button>
          </div>
        ) : (
          <>
            {/* Шапка чата */}
            <div className="h-14 sm:h-16 px-3 sm:px-6 bg-white dark:bg-slate-900 border-b border-neutral-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  aria-label="Назад к списку диалогов"
                  className="md:hidden w-10 h-10 rounded-xl text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                {activeConversation ? (
                  <button
                    type="button"
                    onClick={() => onOpenProfile(activeConversation.other_user.id)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                  >
                    <Avatar
                      src={activeConversation.other_user.avatar_url}
                      name={activeConversation.other_user.full_name}
                      username={activeConversation.other_user.username}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#141416] dark:text-slate-100 group-hover:text-[#FF5238] dark:group-hover:text-blue-400 truncate">
                        {activeConversation.other_user.full_name}
                      </p>
                      {activeConversation.other_user.username && (
                        <p className="text-xs font-mono text-neutral-400 dark:text-slate-500 truncate">
                          @{activeConversation.other_user.username}
                        </p>
                      )}
                    </div>
                  </button>
                ) : (
                  <div className="h-4 w-32 bg-neutral-200 dark:bg-slate-800 rounded animate-pulse" />
                )}
              </div>
            </div>

            {/* История сообщений */}
            <div className="flex-1 overflow-y-auto thin-scrollbar p-3.5 sm:p-6 space-y-2.5">
              {loadingMessages ? (
                <div className="h-full flex items-center justify-center gap-2 text-sm text-neutral-400 dark:text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400" />
                  <span>Загрузка переписки...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <p className="text-sm font-semibold text-[#141416] dark:text-slate-100">
                    Сообщений пока нет
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-slate-400 mt-1">
                    Напишите первое сообщение, чтобы начать общение!
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.sender_id === user?.id;
                  const resolvedImg = resolveMediaUrl(msg.image_url);
                  const safeImg = isSafeHttpUrl(resolvedImg) ? resolvedImg : null;

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                          isMine
                            ? 'bg-gradient-to-br from-[#FF5238] to-[#FF742F] dark:from-blue-600 dark:to-blue-500 text-white rounded-br-md'
                            : 'bg-white dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 text-[#141416] dark:text-slate-100 rounded-bl-md'
                        }`}
                      >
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
                              className="max-h-64 w-auto object-cover rounded-xl"
                            />
                          </button>
                        )}
                        {msg.audio_url && (
                          <div className="mb-1.5 min-w-[210px] sm:min-w-[260px]">
                            <AudioPlayer
                              src={msg.audio_url}
                              title={msg.audio_title}
                              inverted={isMine}
                            />
                          </div>
                        )}
                        {msg.content && (
                          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {msg.content}
                          </p>
                        )}
                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                            isMine ? 'text-white/80' : 'text-neutral-400 dark:text-slate-500'
                          }`}
                        >
                          <span>{formatMessageTime(msg.created_at)}</span>
                          {isMine && <CheckCheck className="w-3 h-3" aria-hidden="true" />}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Панель отправки сообщения */}
            <form
              onSubmit={handleSend}
              className="p-2.5 sm:p-4 bg-white dark:bg-slate-900 border-t border-neutral-200/80 dark:border-slate-800 shrink-0"
            >
              {(imagePreview || audioFile) && (
                <div className="mb-2.5 flex flex-wrap items-center gap-3">
                  {imagePreview && (
                    <div className="relative inline-block">
                      <img
                        src={imagePreview}
                        alt="Предпросмотр"
                        className="h-18 w-18 object-cover rounded-xl border border-neutral-200 dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={clearImage}
                        aria-label="Убрать изображение"
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {audioFile && (
                    <div className="h-10 pl-3 pr-2 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/60 border border-[#FF5238]/25 dark:border-blue-500/30 flex items-center gap-2 max-w-[260px]">
                      <Music className="w-4 h-4 text-[#FF5238] dark:text-blue-400 shrink-0" />
                      <span className="text-xs font-medium text-[#141416] dark:text-slate-100 truncate">
                        {audioFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={clearAudio}
                        aria-label="Убрать MP3"
                        className="w-6 h-6 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-neutral-500 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 sm:gap-2">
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

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Прикрепить изображение"
                  className="w-10 h-10 rounded-xl text-neutral-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => audioInputRef.current?.click()}
                  aria-label="Прикрепить MP3"
                  className="w-10 h-10 rounded-xl text-neutral-500 dark:text-slate-400 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-500/15 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Music className="w-5 h-5" />
                </button>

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
                  placeholder="Написать сообщение..."
                  maxLength={4000}
                  className="flex-1 h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500"
                />

                <button
                  type="submit"
                  disabled={sending || (!text.trim() && !imageFile && !audioFile)}
                  aria-label="Отправить сообщение"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] dark:from-blue-600 dark:to-blue-500 dark:hover:from-blue-500 dark:hover:to-blue-400 text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Модалка нового диалога */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setNewChatOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]">
            <div className="px-5 py-4 border-b border-neutral-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
                Новый диалог
              </h2>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="w-10 h-10 rounded-xl text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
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
          </div>
        </div>
      )}
    </div>
  );
}
