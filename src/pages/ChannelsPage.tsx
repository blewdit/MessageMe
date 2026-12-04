import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  BadgeCheck,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Copy,
  Database,
  Eye,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  MessageSquare,
  Music,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  Smile,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import channelsMigrationSql from '../../supabase/migration_v4_channels.sql?raw';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { resolveMediaUrl, supabase } from '../lib/supabase';
import {
  createChannelPost,
  deleteChannelPost,
  fetchChannelByHandle,
  fetchChannelPosts,
  fetchChannels,
  isChannelsSchemaMissingError,
  pinChannelPost,
  recordChannelPostViews,
  toggleChannelPostReaction,
  toggleChannelSubscription,
  updateChannelPost,
} from '../services/channelsService';
import { uploadAudio, uploadImage } from '../services/storageService';
import type { Channel, ChannelPost, ChannelPostReaction } from '../types';
import { AudioPlayer } from '../components/AudioPlayer';
import { Avatar } from '../components/Avatar';
import { ChannelCommentsModal } from '../components/ChannelCommentsModal';
import { ChannelFormModal } from '../components/ChannelFormModal';
import {
  ChannelInfoModal,
  formatSubscribersCount,
} from '../components/ChannelInfoModal';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  EmojiPickerPopover,
  QUICK_REACTION_EMOJIS,
} from '../components/EmojiPickerPopover';
import { ConversationListSkeleton } from '../components/Skeletons';
import { translateError } from '../utils/errors';
import { formatMessageTime, formatRelativeTime } from '../utils/formatters';
import { playReactionSound } from '../utils/sound';
import {
  isSafeHttpUrl,
  validateAudioFile,
  validateImageFile,
} from '../utils/validators';

interface ChannelsPageProps {
  initialChannelHandle?: string | null;
  onClearInitialChannel?: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenImage: (url: string) => void;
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

export function ChannelsPage({
  initialChannelHandle,
  onClearInitialChannel,
  onOpenProfile,
  onOpenImage,
}: ChannelsPageProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id ?? null;
  const isAdmin = profile?.role === 'admin';

  const [channels, setChannels] = useState<Channel[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const [listTab, setListTab] = useState<'subs' | 'all'>('subs');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);

  const [posts, setPosts] = useState<ChannelPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Композитор владельца канала
  const [text, setText] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);

  // Редактирование / удаление постов
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostContent, setEditingPostContent] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);
  const [postToDelete, setPostToDelete] = useState<ChannelPost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  // Реакции и комментарии
  const [reactionBarPostId, setReactionBarPostId] = useState<string | null>(null);
  const [fullReactionPostId, setFullReactionPostId] = useState<string | null>(null);
  const [commentsPost, setCommentsPost] = useState<ChannelPost | null>(null);

  // Модалки канала
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [infoChannel, setInfoChannel] = useState<Channel | null>(null);
  const [subscribingId, setSubscribingId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const recordedViewsRef = useRef<Set<string>>(new Set());
  const activeChannelIdRef = useRef<string | null>(activeChannelId);
  activeChannelIdRef.current = activeChannelId;
  const prevScrollChannelRef = useRef<string | null>(null);

  const loadChannels = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await fetchChannels(userId);
      setSchemaMissing(false);
      setChannels(list);
      const hasSubs = list.some((c) => c.is_subscribed || c.owner_id === userId);
      if (!hasSubs && list.length > 0) {
        setListTab('all');
      }
    } catch (err) {
      if (isChannelsSchemaMissingError(err)) {
        setSchemaMissing(true);
      } else {
        showToast(translateError(err), 'error');
      }
    } finally {
      setLoadingChannels(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  // Переход по прямой ссылке /?channel=<handle>
  useEffect(() => {
    if (!initialChannelHandle || !userId) return;
    let cancelled = false;
    fetchChannelByHandle(initialChannelHandle, userId)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setChannels((prev) => {
            if (prev.some((c) => c.id === found.id)) {
              return prev.map((c) => (c.id === found.id ? found : c));
            }
            return [found, ...prev];
          });
          setActiveChannelId(found.id);
          if (!found.is_subscribed) setListTab('all');
        } else {
          showToast('Канал по этой ссылке не найден', 'info');
        }
      })
      .catch((err) => {
        if (!cancelled && !isChannelsSchemaMissingError(err)) {
          showToast(translateError(err), 'error');
        }
      })
      .finally(() => {
        if (!cancelled) onClearInitialChannel?.();
      });

    return () => {
      cancelled = true;
    };
  }, [initialChannelHandle, userId, onClearInitialChannel, showToast]);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) || null,
    [channels, activeChannelId]
  );

  // Синхронизируем канал в модалке информации, если он обновился
  useEffect(() => {
    if (!infoChannel) return;
    const fresh = channels.find((c) => c.id === infoChannel.id);
    if (fresh && fresh !== infoChannel) {
      setInfoChannel(fresh);
    }
  }, [channels, infoChannel]);

  // Загрузка постов активного канала + фиксация уникальных просмотров
  useEffect(() => {
    if (!activeChannelId || !userId) {
      setPosts([]);
      return;
    }

    let cancelled = false;
    setLoadingPosts(true);
    setReactionBarPostId(null);
    setFullReactionPostId(null);
    setEditingPostId(null);

    fetchChannelPosts(activeChannelId)
      .then((list) => {
        if (cancelled) return;
        setPosts(list);

        const unseenIds = list
          .map((p) => p.id)
          .filter((id) => !recordedViewsRef.current.has(id));
        if (unseenIds.length > 0) {
          unseenIds.forEach((id) => recordedViewsRef.current.add(id));
          recordChannelPostViews(unseenIds);
        }
      })
      .catch((err) => {
        if (!cancelled) showToast(translateError(err), 'error');
      })
      .finally(() => {
        if (!cancelled) setLoadingPosts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeChannelId, userId, showToast]);

  // Автопрокрутка к новым публикациям
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || loadingPosts) return;
    const isSwitch = prevScrollChannelRef.current !== activeChannelId;
    prevScrollChannelRef.current = activeChannelId;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: isSwitch ? 'auto' : 'smooth',
    });
  }, [posts.length, activeChannelId, loadingPosts]);

  // Realtime-обновления постов, реакций, комментариев и настроек канала
  useEffect(() => {
    const client = supabase;
    if (!client || !userId || schemaMissing) return;

    const channel = client
      .channel(`channels-realtime-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'channel_posts' },
        (payload) => {
          const incoming = payload.new as Omit<
            ChannelPost,
            'comments_count' | 'reactions'
          >;
          if (incoming.channel_id === activeChannelIdRef.current) {
            setPosts((prev) => {
              if (prev.some((p) => p.id === incoming.id)) return prev;
              return [...prev, { ...incoming, comments_count: 0, reactions: [] }];
            });
            if (!recordedViewsRef.current.has(incoming.id)) {
              recordedViewsRef.current.add(incoming.id);
              recordChannelPostViews([incoming.id]);
            }
          }
          setChannels((prev) =>
            prev.map((c) =>
              c.id === incoming.channel_id
                ? {
                    ...c,
                    updated_at: incoming.created_at,
                    last_post: {
                      id: incoming.id,
                      content: incoming.content,
                      image_url: incoming.image_url,
                      audio_url: incoming.audio_url,
                      created_at: incoming.created_at,
                    },
                  }
                : c
            )
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'channel_posts' },
        (payload) => {
          const updated = payload.new as Partial<ChannelPost> & { id: string };
          setPosts((prev) =>
            prev.map((p) =>
              p.id === updated.id
                ? {
                    ...p,
                    content: updated.content ?? p.content,
                    views_count: updated.views_count ?? p.views_count,
                    updated_at: updated.updated_at ?? p.updated_at,
                  }
                : p
            )
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'channel_posts' },
        (payload) => {
          const oldRow = payload.old as { id?: string };
          if (!oldRow.id) return;
          setPosts((prev) => prev.filter((p) => p.id !== oldRow.id));
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'channel_post_reactions' },
        (payload) => {
          const r = payload.new as ChannelPostReaction;
          setPosts((prev) =>
            prev.map((p) => {
              if (p.id !== r.post_id) return p;
              if (
                p.reactions.some(
                  (item) =>
                    item.id === r.id || (item.user_id === r.user_id && item.emoji === r.emoji)
                )
              ) {
                return p;
              }
              return { ...p, reactions: [...p.reactions, r] };
            })
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'channel_post_reactions' },
        (payload) => {
          const oldRow = payload.old as Partial<ChannelPostReaction>;
          if (!oldRow.id && !oldRow.post_id) return;
          setPosts((prev) =>
            prev.map((p) => {
              if (oldRow.post_id && p.id !== oldRow.post_id) return p;
              const next = p.reactions.filter((item) => item.id !== oldRow.id);
              return next.length === p.reactions.length ? p : { ...p, reactions: next };
            })
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'channels' },
        (payload) => {
          const row = payload.new as Partial<Channel> & { id: string };
          setChannels((prev) =>
            prev.map((c) =>
              c.id === row.id
                ? {
                    ...c,
                    title: row.title ?? c.title,
                    handle: row.handle ?? c.handle,
                    description: row.description ?? c.description,
                    avatar_url: row.avatar_url !== undefined ? row.avatar_url : c.avatar_url,
                    cover_url: row.cover_url !== undefined ? row.cover_url : c.cover_url,
                    allow_comments:
                      row.allow_comments !== undefined ? row.allow_comments : c.allow_comments,
                    is_verified:
                      row.is_verified !== undefined ? row.is_verified : c.is_verified,
                    pinned_post_id:
                      row.pinned_post_id !== undefined ? row.pinned_post_id : c.pinned_post_id,
                    updated_at: row.updated_at ?? c.updated_at,
                  }
                : c
            )
          );
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [userId, schemaMissing]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channels
      .filter((c) => {
        if (listTab === 'subs' && !q) {
          return c.is_subscribed || c.owner_id === userId;
        }
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.handle.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }, [channels, listTab, searchQuery, userId]);

  const pinnedPost = useMemo(() => {
    if (!activeChannel?.pinned_post_id) return null;
    return posts.find((p) => p.id === activeChannel.pinned_post_id) || null;
  }, [activeChannel, posts]);

  const handleToggleSubscribe = async (channel: Channel) => {
    if (!userId || subscribingId) return;
    if (channel.owner_id === userId) {
      showToast('Вы являетесь создателем этого канала', 'info');
      return;
    }

    setSubscribingId(channel.id);
    const prevSubscribed = channel.is_subscribed;
    const prevCount = channel.subscribers_count;

    setChannels((prev) =>
      prev.map((c) =>
        c.id === channel.id
          ? {
              ...c,
              is_subscribed: !prevSubscribed,
              subscribers_count: Math.max(0, prevCount + (prevSubscribed ? -1 : 1)),
            }
          : c
      )
    );

    try {
      await toggleChannelSubscription(channel.id, userId, prevSubscribed);
      showToast(
        prevSubscribed ? `Вы отписались от «${channel.title}»` : `Вы подписались на «${channel.title}»`,
        prevSubscribed ? 'info' : 'success'
      );
    } catch (err) {
      setChannels((prev) =>
        prev.map((c) =>
          c.id === channel.id
            ? { ...c, is_subscribed: prevSubscribed, subscribers_count: prevCount }
            : c
        )
      );
      showToast(translateError(err), 'error');
    } finally {
      setSubscribingId(null);
    }
  };

  const handleShareChannel = async (channel: Channel) => {
    const shareUrl = `${window.location.origin}/?channel=${channel.handle}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Ссылка на канал скопирована', 'success');
    } catch {
      showToast(`Адрес канала: @${channel.handle}`, 'info');
    }
  };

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

  const submitChannelPost = useCallback(async () => {
    if (!userId || !activeChannel || activeChannel.owner_id !== userId || sending) return;
    if (!text.trim() && !imageFile && !audioFile) return;

    setSending(true);
    setEmojiPickerOpen(false);
    try {
      let imageUrl: string | null = null;
      let audioUrl: string | null = null;
      let audioTitle: string | null = null;

      if (imageFile) {
        imageUrl = await uploadImage('post-images', userId, imageFile, 8);
      }
      if (audioFile) {
        const uploaded = await uploadAudio(userId, audioFile);
        audioUrl = uploaded.url;
        audioTitle = uploaded.title;
      }

      const created = await createChannelPost({
        channelId: activeChannel.id,
        authorId: userId,
        content: text,
        imageUrl,
        audioUrl,
        audioTitle,
      });

      recordedViewsRef.current.add(created.id);
      setPosts((prev) => {
        if (prev.some((p) => p.id === created.id)) return prev;
        return [...prev, created];
      });
      setChannels((prev) =>
        prev.map((c) =>
          c.id === activeChannel.id
            ? {
                ...c,
                updated_at: created.created_at,
                last_post: {
                  id: created.id,
                  content: created.content,
                  image_url: created.image_url,
                  audio_url: created.audio_url,
                  created_at: created.created_at,
                },
              }
            : c
        )
      );

      setText('');
      clearImage();
      clearAudio();
      window.setTimeout(() => textInputRef.current?.focus(), 0);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSending(false);
    }
  }, [userId, activeChannel, sending, text, imageFile, audioFile, showToast]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitChannelPost();
  };

  // Enter после выбора фото/MP3 сразу публикует пост, даже если фокус не в input
  useEffect(() => {
    if (
      !activeChannel ||
      activeChannel.owner_id !== userId ||
      (!imageFile && !audioFile)
    ) {
      return;
    }
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const active = document.activeElement;
      if (active && active !== document.body && active.tagName !== 'INPUT') return;
      if (formModalOpen || infoChannel || commentsPost || postToDelete) return;
      e.preventDefault();
      submitChannelPost();
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [
    activeChannel,
    userId,
    imageFile,
    audioFile,
    formModalOpen,
    infoChannel,
    commentsPost,
    postToDelete,
    submitChannelPost,
  ]);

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

  const handleToggleReaction = async (post: ChannelPost, emoji: string) => {
    if (!userId) return;
    setReactionBarPostId(null);
    setFullReactionPostId(null);

    const existing = post.reactions;
    const mine = existing.find((r) => r.user_id === userId && r.emoji === emoji);
    const hasReacted = Boolean(mine);

    if (!hasReacted) {
      playReactionSound();
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== post.id) return p;
        if (hasReacted) {
          return {
            ...p,
            reactions: p.reactions.filter(
              (r) => !(r.user_id === userId && r.emoji === emoji)
            ),
          };
        }
        return {
          ...p,
          reactions: [
            ...p.reactions,
            {
              id: tempId,
              post_id: post.id,
              user_id: userId,
              emoji,
              created_at: new Date().toISOString(),
            },
          ],
        };
      })
    );

    try {
      const inserted = await toggleChannelPostReaction({
        postId: post.id,
        userId,
        emoji,
        hasReacted,
      });
      if (inserted) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? {
                  ...p,
                  reactions: p.reactions.map((r) => (r.id === tempId ? inserted : r)),
                }
              : p
          )
        );
      }
    } catch (err) {
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, reactions: existing } : p))
      );
      showToast(translateError(err), 'error');
    }
  };

  const handleSavePostEdit = async (post: ChannelPost) => {
    if (savingPostEdit) return;
    const trimmed = editingPostContent.trim();
    if (!trimmed && !post.image_url && !post.audio_url) {
      showToast('Публикация не может быть полностью пустой', 'error');
      return;
    }

    setSavingPostEdit(true);
    try {
      const updated = await updateChannelPost({
        postId: post.id,
        content: editingPostContent,
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
      setEditingPostId(null);
      showToast('Пост обновлён', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!postToDelete || deletingPost) return;
    setDeletingPost(true);
    try {
      await deleteChannelPost(postToDelete.id);
      setPosts((prev) => prev.filter((p) => p.id !== postToDelete.id));
      if (activeChannel?.pinned_post_id === postToDelete.id) {
        setChannels((prev) =>
          prev.map((c) => (c.id === activeChannel.id ? { ...c, pinned_post_id: null } : c))
        );
      }
      setPostToDelete(null);
      showToast('Публикация удалена', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeletingPost(false);
    }
  };

  const handlePinPost = async (channel: Channel, postId: string | null) => {
    const prevPinned = channel.pinned_post_id;
    setChannels((prev) =>
      prev.map((c) => (c.id === channel.id ? { ...c, pinned_post_id: postId } : c))
    );
    try {
      await pinChannelPost(channel.id, postId);
      showToast(postId ? 'Пост закреплён в канале' : 'Пост откреплён', 'info');
    } catch (err) {
      setChannels((prev) =>
        prev.map((c) => (c.id === channel.id ? { ...c, pinned_post_id: prevPinned } : c))
      );
      showToast(translateError(err), 'error');
    }
  };

  const scrollToPost = (postId: string) => {
    const el = scrollContainerRef.current?.querySelector<HTMLElement>(
      `[data-channel-post-id="${postId}"]`
    );
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleStreamScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 240);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(channelsMigrationSql);
      setSqlCopied(true);
      showToast('SQL-скрипт скопирован в буфер обмена', 'success');
      window.setTimeout(() => setSqlCopied(false), 3000);
    } catch {
      showToast('Не удалось скопировать. Откройте supabase/migration_v4_channels.sql', 'info');
    }
  };

  if (schemaMissing) {
    return (
      <div className="min-h-[calc(100dvh-6.25rem-env(safe-area-inset-bottom))] md:min-h-screen flex items-center justify-center p-4 sm:p-8 bg-[#F7F8FA] dark:bg-[#070B14]">
        <div className="w-full max-w-xl mm-card p-6 sm:p-8 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Подключите таблицы каналов в Supabase
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Чтобы разделы каналов, подписки, просмотры и реакции заработали, выполните
              миграцию <span className="font-mono text-xs">supabase/migration_v4_channels.sql</span>{' '}
              в Supabase SQL Editor и нажмите «Проверить».
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCopySql}
              className="h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {sqlCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{sqlCopied ? 'SQL скопирован' : 'Скопировать SQL'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoadingChannels(true);
                loadChannels();
              }}
              className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Проверить подключение
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isOwner = Boolean(activeChannel && userId === activeChannel.owner_id);

  return (
    <div className="h-[calc(100dvh-6.25rem-env(safe-area-inset-bottom))] md:h-screen flex bg-[#F7F8FA] dark:bg-slate-950 overflow-hidden">
      {/* Левая колонка: каталог и подписки на каналы */}
      <div
        className={`w-full md:w-[330px] xl:w-[370px] border-r border-slate-200/80 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 shrink-0 ${
          activeChannelId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Каналы
            </h1>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setEditingChannel(null);
                setFormModalOpen(true);
              }}
              className="h-9 px-3 rounded-xl bg-[#FFF2EF] hover:bg-[#FF5238] text-[#FF5238] hover:text-white dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Создать</span>
            </motion.button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск каналов или @ссылки..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F7F8FA] dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-slate-200/70 dark:border-slate-700/60 focus:border-[#FF5238] dark:focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F7F8FA] dark:bg-slate-800/80 gap-1">
            {(
              [
                { id: 'subs', label: 'Мои подписки' },
                { id: 'all', label: 'Все каналы' },
              ] as const
            ).map((tab) => {
              const active = listTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setListTab(tab.id)}
                  className={`relative h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="channels-list-tab"
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-2 space-y-1">
          {loadingChannels ? (
            <ConversationListSkeleton />
          ) : filteredChannels.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                <Megaphone className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {searchQuery
                  ? 'Каналы не найдены'
                  : listTab === 'subs'
                    ? 'Нет подписок на каналы'
                    : 'Каналов пока нет'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {listTab === 'subs' && channels.length > 0
                  ? 'Откройте вкладку «Все каналы» или создайте собственный канал.'
                  : 'Нажмите «Создать», чтобы запустить свой первый авторский канал.'}
              </p>
              {listTab === 'subs' && channels.length > 0 && !searchQuery && (
                <button
                  type="button"
                  onClick={() => setListTab('all')}
                  className="mt-3 h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Смотреть все каналы
                </button>
              )}
            </div>
          ) : (
            filteredChannels.map((ch) => {
              const active = ch.id === activeChannelId;
              const mine = ch.owner_id === userId;
              const previewText = ch.last_post
                ? ch.last_post.content ||
                  (ch.last_post.audio_url ? '🎵 Аудио MP3' : '📷 Фотография')
                : ch.description || `@${ch.handle}`;

              return (
                <motion.button
                  key={ch.id}
                  layout
                  whileTap={{ scale: 0.99 }}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`w-full p-2.5 sm:p-3 rounded-2xl flex items-center gap-3 text-left transition-colors cursor-pointer min-h-[60px] ${
                    active
                      ? 'bg-[#FFF5F2] dark:bg-blue-950/65 ring-1 ring-[#FF5238]/20 dark:ring-blue-500/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Avatar
                    src={ch.avatar_url}
                    name={ch.title}
                    username={ch.handle}
                    size="md"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm font-bold truncate flex items-center gap-1 ${
                          active
                            ? 'text-[#D6361F] dark:text-blue-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span className="truncate">{ch.title}</span>
                        {ch.is_verified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-sky-500 dark:text-blue-400 shrink-0" />
                        )}
                      </p>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                        {formatRelativeTime(ch.last_post?.created_at || ch.updated_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {previewText}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums truncate">
                      <span>{formatSubscribersCount(ch.subscribers_count)}</span>
                      {mine && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#FF5238] dark:text-blue-400 font-semibold">
                            Ваш канал
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </div>

      {/* Правая колонка: лента канала */}
      <div
        className={`relative flex-1 flex flex-col chat-canvas-bg min-w-0 ${
          activeChannelId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activeChannel ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shadow-sm mb-4"
            >
              <Megaphone className="w-7 h-7" />
            </motion.div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Выберите или создайте канал
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
              Ведите собственный авторский блог: публикуйте посты, фото и MP3-треки,
              закрепляйте записи и общайтесь с подписчиками.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => {
                  setEditingChannel(null);
                  setFormModalOpen(true);
                }}
                className="h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs whitespace-nowrap"
              >
                Создать канал
              </motion.button>
              {listTab !== 'all' && channels.length > 0 && (
                <button
                  type="button"
                  onClick={() => setListTab('all')}
                  className="h-10 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Все каналы
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Шапка канала */}
            <div className="h-14 sm:h-16 px-3 sm:px-6 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2.5 shrink-0 z-10">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setActiveChannelId(null)}
                  aria-label="Назад к списку каналов"
                  className="md:hidden w-10 h-10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setInfoChannel(activeChannel)}
                  className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left cursor-pointer group"
                >
                  <Avatar
                    src={activeChannel.avatar_url}
                    name={activeChannel.title}
                    username={activeChannel.handle}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#FF5238] dark:group-hover:text-blue-400 truncate transition-colors flex items-center gap-1">
                      <span className="truncate">{activeChannel.title}</span>
                      {activeChannel.is_verified && (
                        <BadgeCheck className="w-4 h-4 text-sky-500 dark:text-blue-400 shrink-0" />
                      )}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 truncate tabular-nums">
                      <span className="font-mono">@{activeChannel.handle}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{formatSubscribersCount(activeChannel.subscribers_count)}</span>
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleShareChannel(activeChannel)}
                  title="Скопировать ссылку на канал"
                  aria-label="Поделиться ссылкой на канал"
                  className="w-10 h-10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                {isOwner ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChannel(activeChannel);
                      setFormModalOpen(true);
                    }}
                    title="Настройки канала"
                    aria-label="Настройки канала"
                    className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Настройки</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={subscribingId === activeChannel.id}
                    onClick={() => handleToggleSubscribe(activeChannel)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      activeChannel.is_subscribed
                        ? 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                        : 'bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
                    }`}
                  >
                    {subscribingId === activeChannel.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : activeChannel.is_subscribed ? (
                      <BellOff className="w-3.5 h-3.5" />
                    ) : (
                      <Bell className="w-3.5 h-3.5" />
                    )}
                    <span>{activeChannel.is_subscribed ? 'Отписаться' : 'Подписаться'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Закреплённый пост */}
            {pinnedPost && (
              <div className="px-3 sm:px-6 py-2 bg-white/92 dark:bg-slate-900/92 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 z-10">
                <button
                  type="button"
                  onClick={() => scrollToPost(pinnedPost.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <Pin className="w-4 h-4 text-[#FF5238] dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#FF5238] dark:text-blue-400 leading-tight">
                      Закреплённое сообщение
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate group-hover:text-slate-900 dark:group-hover:text-white">
                      {pinnedPost.content ||
                        (pinnedPost.audio_url ? '🎵 Аудиозапись MP3' : '📷 Фотография')}
                    </p>
                  </div>
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handlePinPost(activeChannel, null)}
                    aria-label="Открепить пост"
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Лента публикаций канала */}
            <div
              ref={scrollContainerRef}
              onScroll={handleStreamScroll}
              className="flex-1 overflow-y-auto thin-scrollbar px-3 sm:px-6 py-4"
            >
              {loadingPosts ? (
                <div className="h-full flex items-center justify-center gap-2 text-sm text-slate-400 dark:text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FF5238] dark:text-blue-400" />
                  <span>Загрузка публикаций канала...</span>
                </div>
              ) : posts.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <div className="max-w-sm mm-card px-6 py-6 bg-white/95 dark:bg-slate-900/95 space-y-2">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center mx-auto">
                      <Megaphone className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      В канале пока нет записей
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isOwner
                        ? 'Опубликуйте первый пост внизу — добавьте текст, фотографию или MP3.'
                        : 'Автор ещё ничего не публиковал. Подпишитесь, чтобы не пропустить новости.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="max-w-2xl mx-auto space-y-3">
                  {posts.map((post, idx) => {
                    const prev = idx > 0 ? posts[idx - 1] : null;
                    const showDayDivider =
                      !prev || getDayKey(prev.created_at) !== getDayKey(post.created_at);
                    const isPinned = activeChannel.pinned_post_id === post.id;
                    const isEditing = editingPostId === post.id;
                    const canDeletePost = isOwner || isAdmin;

                    const resolvedImg = resolveMediaUrl(post.image_url);
                    const validImg = isSafeHttpUrl(resolvedImg) ? resolvedImg : null;

                    // Группировка реакций по эмодзи
                    const reactionGroups = new Map<
                      string,
                      { emoji: string; count: number; reactedByMe: boolean }
                    >();
                    for (const r of post.reactions) {
                      const entry = reactionGroups.get(r.emoji) || {
                        emoji: r.emoji,
                        count: 0,
                        reactedByMe: false,
                      };
                      entry.count += 1;
                      if (r.user_id === userId) entry.reactedByMe = true;
                      reactionGroups.set(r.emoji, entry);
                    }
                    const groupedReactions = Array.from(reactionGroups.values());
                    const pickerPlacement = idx < 2 ? 'bottom' : 'top';
                    const wasEdited =
                      new Date(post.updated_at).getTime() - new Date(post.created_at).getTime() >
                      5000;

                    return (
                      <div key={post.id} data-channel-post-id={post.id}>
                        {showDayDivider && (
                          <div className="flex justify-center my-4">
                            <span className="px-3.5 py-1 rounded-full bg-white/92 dark:bg-slate-900/92 border border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shadow-2xs backdrop-blur-xs">
                              {formatDayDivider(post.created_at)}
                            </span>
                          </div>
                        )}

                        <motion.article
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="relative mm-card overflow-visible"
                        >
                          {/* Верхняя полоса поста */}
                          <div className="px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setInfoChannel(activeChannel)}
                              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
                            >
                              <span className="text-xs font-bold text-[#FF5238] dark:text-blue-400 truncate group-hover:underline">
                                {activeChannel.title}
                              </span>
                              {isPinned && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-neutral-400 dark:text-slate-500 shrink-0">
                                  <Pin className="w-3 h-3" />
                                  <span>Закреплено</span>
                                </span>
                              )}
                            </button>

                            {(isOwner || canDeletePost) && (
                              <div className="flex items-center gap-1 shrink-0">
                                {isOwner && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePinPost(activeChannel, isPinned ? null : post.id)
                                      }
                                      title={isPinned ? 'Открепить' : 'Закрепить пост'}
                                      aria-label={isPinned ? 'Открепить пост' : 'Закрепить пост'}
                                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                        isPinned
                                          ? 'text-[#FF5238] dark:text-blue-400 bg-[#FFF2EF] dark:bg-blue-950/60'
                                          : 'text-neutral-400 dark:text-slate-500 hover:text-[#141416] dark:hover:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      {isPinned ? (
                                        <PinOff className="w-3.5 h-3.5" />
                                      ) : (
                                        <Pin className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPostId(post.id);
                                        setEditingPostContent(post.content);
                                      }}
                                      title="Редактировать пост"
                                      aria-label="Редактировать пост"
                                      className="w-7 h-7 rounded-lg text-neutral-400 dark:text-slate-500 hover:text-[#141416] dark:hover:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                {canDeletePost && (
                                  <button
                                    type="button"
                                    onClick={() => setPostToDelete(post)}
                                    title="Удалить пост"
                                    aria-label="Удалить пост"
                                    className="w-7 h-7 rounded-lg text-neutral-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Фотография */}
                          {validImg && (
                            <div className="px-4 pt-1.5">
                              <img
                                src={validImg}
                                alt="Изображение в канале"
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                onClick={() => onOpenImage(validImg)}
                                className="w-full max-h-[440px] object-cover rounded-xl bg-neutral-100 dark:bg-slate-800 cursor-zoom-in"
                              />
                            </div>
                          )}

                          {/* Аудио MP3 */}
                          {post.audio_url && (
                            <div className="px-4 pt-2.5">
                              <AudioPlayer src={post.audio_url} title={post.audio_title} />
                            </div>
                          )}

                          {/* Текст или форма редактирования */}
                          {isEditing ? (
                            <div className="px-4 py-2.5 space-y-2">
                              <textarea
                                value={editingPostContent}
                                onChange={(e) => setEditingPostContent(e.target.value)}
                                rows={3}
                                maxLength={4000}
                                className="w-full p-3 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500 resize-none"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingPostId(null)}
                                  className="h-8 px-3 rounded-lg bg-neutral-100 dark:bg-slate-800 text-xs font-medium text-neutral-600 dark:text-slate-300 cursor-pointer"
                                >
                                  Отмена
                                </button>
                                <button
                                  type="button"
                                  disabled={savingPostEdit}
                                  onClick={() => handleSavePostEdit(post)}
                                  className="h-8 px-3 rounded-lg bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                >
                                  {savingPostEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                                  <span>Сохранить</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            post.content && (
                              <div className="px-4 pt-2 pb-1">
                                <p className="text-[14.5px] leading-relaxed text-[#141416] dark:text-slate-100 whitespace-pre-wrap break-words">
                                  {post.content}
                                </p>
                              </div>
                            )
                          )}

                          {/* Реакции и метаданные (просмотры, время) */}
                          <div className="px-4 pt-2 pb-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="relative flex flex-wrap items-center gap-1.5">
                              {groupedReactions.map((grp) => (
                                <motion.button
                                  key={grp.emoji}
                                  type="button"
                                  whileTap={{ scale: 0.88 }}
                                  onClick={() => handleToggleReaction(post, grp.emoji)}
                                  className={`h-7 px-2 rounded-full text-xs font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer tabular-nums ${
                                    grp.reactedByMe
                                      ? 'bg-[#FFF2EF] dark:bg-blue-950/70 border-[#FF5238]/35 dark:border-blue-500/50 text-[#C72B16] dark:text-blue-300'
                                      : 'bg-[#F6F6F8] dark:bg-slate-800/80 border-transparent text-neutral-600 dark:text-slate-300 hover:border-neutral-200 dark:hover:border-slate-700'
                                  }`}
                                >
                                  <span className="text-sm leading-none">{grp.emoji}</span>
                                  <span>{grp.count}</span>
                                </motion.button>
                              ))}

                              <button
                                type="button"
                                onClick={() => {
                                  setFullReactionPostId(null);
                                  setReactionBarPostId((curr) =>
                                    curr === post.id ? null : post.id
                                  );
                                }}
                                aria-label="Добавить реакцию"
                                className="h-7 px-2 rounded-full bg-[#F6F6F8] dark:bg-slate-800/80 hover:bg-neutral-200/70 dark:hover:bg-slate-700 text-neutral-500 dark:text-slate-400 inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <SmilePlus className="w-3.5 h-3.5" />
                              </button>

                              <AnimatePresence>
                                {reactionBarPostId === post.id && (
                                  <>
                                    <div
                                      className="fixed inset-0 z-20"
                                      onClick={() => setReactionBarPostId(null)}
                                    />
                                    <motion.div
                                      initial={{
                                        opacity: 0,
                                        scale: 0.9,
                                        y: pickerPlacement === 'bottom' ? -6 : 6,
                                      }}
                                      animate={{ opacity: 1, scale: 1, y: 0 }}
                                      exit={{ opacity: 0, scale: 0.92 }}
                                      transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                                      className={`absolute left-0 z-30 flex items-center gap-0.5 px-2 py-1 rounded-full bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 shadow-xl ${
                                        pickerPlacement === 'bottom' ? 'top-9' : 'bottom-9'
                                      }`}
                                    >
                                      {QUICK_REACTION_EMOJIS.map((emoji) => (
                                        <motion.button
                                          key={emoji}
                                          type="button"
                                          whileHover={{ scale: 1.25 }}
                                          whileTap={{ scale: 0.85 }}
                                          onClick={() => handleToggleReaction(post, emoji)}
                                          className="w-8 h-8 rounded-full hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center text-lg cursor-pointer"
                                        >
                                          {emoji}
                                        </motion.button>
                                      ))}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReactionBarPostId(null);
                                          setFullReactionPostId(post.id);
                                        }}
                                        aria-label="Все эмодзи"
                                        className="w-8 h-8 rounded-full hover:bg-neutral-100 dark:hover:bg-slate-800 text-neutral-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
                                      >
                                        <Plus className="w-4 h-4" />
                                      </button>
                                    </motion.div>
                                  </>
                                )}
                              </AnimatePresence>

                              <EmojiPickerPopover
                                open={fullReactionPostId === post.id}
                                onClose={() => setFullReactionPostId(null)}
                                onSelect={(emoji) => handleToggleReaction(post, emoji)}
                                placement={pickerPlacement}
                                align="left"
                                layoutGroupId={`channel-react-${post.id}`}
                              />
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 dark:text-slate-500 tabular-nums ml-auto">
                              <Eye className="w-3.5 h-3.5" />
                              <span>{post.views_count}</span>
                              <span aria-hidden="true">·</span>
                              {wasEdited && <span>ред.</span>}
                              <span>{formatMessageTime(post.created_at)}</span>
                            </div>
                          </div>

                          {/* Кнопка комментариев внизу карточки (как в Telegram) */}
                          {(activeChannel.allow_comments || post.comments_count > 0) && (
                            <button
                              type="button"
                              onClick={() => setCommentsPost(post)}
                              className="w-full px-4 py-2.5 border-t border-neutral-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-[#FF5238] dark:text-blue-400 hover:bg-neutral-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer rounded-b-2xl"
                            >
                              <span className="flex items-center gap-2">
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>
                                  {post.comments_count > 0
                                    ? `Комментарии · ${post.comments_count}`
                                    : 'Прокомментировать'}
                                </span>
                              </span>
                              <ChevronRight className="w-4 h-4 opacity-70" />
                            </button>
                          )}
                        </motion.article>
                      </div>
                    );
                  })}
                </div>
              )}

              <AnimatePresence>
                {showScrollBottom && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.85, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.85, y: 8 }}
                    type="button"
                    onClick={() => {
                      const el = scrollContainerRef.current;
                      el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
                    }}
                    aria-label="Прокрутить вниз"
                    className="sticky bottom-3 ml-auto mr-1 w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 shadow-lg flex items-center justify-center text-neutral-600 dark:text-slate-300 hover:text-[#FF5238] dark:hover:text-blue-400 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Нижняя панель: редактор для владельца или панель подписки для читателя */}
            {isOwner ? (
              <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 px-3 sm:px-5 py-2.5 shrink-0">
                {(imagePreview || audioFile) && (
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    {imagePreview && (
                      <div className="relative inline-block">
                        <img
                          src={imagePreview}
                          alt="Предпросмотр"
                          className="h-16 w-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={clearImage}
                          aria-label="Убрать фото"
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {audioFile && (
                      <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFF2EF] dark:bg-blue-950/60 border border-[#FF5238]/20 dark:border-blue-500/30 text-xs font-medium text-[#D6361F] dark:text-blue-300">
                        <Music className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate max-w-[180px]">{audioFile.name}</span>
                        <button
                          type="button"
                          onClick={clearAudio}
                          aria-label="Убрать аудио"
                          className="hover:opacity-75 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <form onSubmit={handlePublish} className="relative flex items-center gap-1 sm:gap-2">
                  <div className="relative flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEmojiPickerOpen((o) => !o)}
                      aria-label="Эмодзи"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#FF5238] dark:hover:text-blue-400 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Smile className="w-5 h-5" />
                    </button>

                    <EmojiPickerPopover
                      open={emojiPickerOpen}
                      onClose={() => setEmojiPickerOpen(false)}
                      onSelect={handleInsertEmoji}
                      placement="top"
                      align="left"
                      layoutGroupId="channel-composer-emoji"
                    />

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Прикрепить фото"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#FF5238] dark:hover:text-blue-400 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      aria-label="Прикрепить MP3"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#FF5238] dark:hover:text-blue-400 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Music className="w-5 h-5" />
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleSelectImage}
                    className="hidden"
                  />
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/mpeg,.mp3"
                    onChange={handleSelectAudio}
                    className="hidden"
                  />

                  <input
                    ref={textInputRef}
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Опубликовать пост в канале..."
                    maxLength={4000}
                    className="flex-1 min-w-0 h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl bg-[#F7F8FA] dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-slate-200/70 dark:border-slate-700/60 focus:border-[#FF5238] dark:focus:border-blue-500"
                  />

                  <button
                    type="submit"
                    disabled={sending || (!text.trim() && !imageFile && !audioFile)}
                    aria-label="Опубликовать в канале"
                    className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </div>
            ) : (
              <div className="h-14 px-4 sm:px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                {activeChannel.is_subscribed ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setInfoChannel(activeChannel)}
                      className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 truncate cursor-pointer"
                    >
                      Вы подписаны на канал «{activeChannel.title}»
                    </button>
                    <button
                      type="button"
                      disabled={subscribingId === activeChannel.id}
                      onClick={() => handleToggleSubscribe(activeChannel)}
                      className="h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      Отписаться
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={subscribingId === activeChannel.id}
                    onClick={() => handleToggleSubscribe(activeChannel)}
                    className="w-full h-10 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {subscribingId === activeChannel.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                    <span>Подписаться на канал</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Модалки */}
      <ChannelFormModal
        open={formModalOpen}
        initialChannel={editingChannel}
        onClose={() => {
          setFormModalOpen(false);
          setEditingChannel(null);
        }}
        onSaved={(saved, isNew) => {
          setChannels((prev) => {
            if (isNew) {
              return [saved, ...prev.filter((c) => c.id !== saved.id)];
            }
            return prev.map((c) => (c.id === saved.id ? saved : c));
          });
          setActiveChannelId(saved.id);
        }}
        onDeleted={(deletedId) => {
          setChannels((prev) => prev.filter((c) => c.id !== deletedId));
          if (activeChannelId === deletedId) {
            setActiveChannelId(null);
          }
        }}
      />

      <ChannelInfoModal
        channel={infoChannel}
        subscribing={Boolean(infoChannel && subscribingId === infoChannel.id)}
        onClose={() => setInfoChannel(null)}
        onOpenProfile={onOpenProfile}
        onToggleSubscribe={handleToggleSubscribe}
        onEditChannel={(ch) => {
          setEditingChannel(ch);
          setFormModalOpen(true);
        }}
        onShareChannel={handleShareChannel}
        onOpenImage={onOpenImage}
      />

      <ChannelCommentsModal
        post={commentsPost}
        channel={activeChannel}
        onClose={() => setCommentsPost(null)}
        onOpenProfile={onOpenProfile}
        onCommentsCountChange={(postId, delta) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === postId
                ? { ...p, comments_count: Math.max(0, p.comments_count + delta) }
                : p
            )
          );
          setCommentsPost((prev) =>
            prev && prev.id === postId
              ? { ...prev, comments_count: Math.max(0, prev.comments_count + delta) }
              : prev
          );
        }}
      />

      <ConfirmModal
        open={Boolean(postToDelete)}
        title="Удалить публикацию из канала?"
        description="Пост и все комментарии к нему будут удалены без возможности восстановления."
        confirmLabel="Удалить"
        loading={deletingPost}
        onConfirm={handleConfirmDeletePost}
        onCancel={() => setPostToDelete(null)}
      />
    </div>
  );
}
