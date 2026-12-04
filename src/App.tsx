import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CallProvider } from './contexts/CallContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import {
  fetchNotifications,
  fetchUnreadNotificationsCount,
} from './services/notificationsService';
import { fetchConversations } from './services/chatService';
import { fetchPostById } from './services/postsService';
import { fetchProfileById, touchUserPresence } from './services/profilesService';
import type { AppRoute, NotificationType, Post } from './types';
import { SupabaseSetupView } from './components/SupabaseSetupView';
import { SplashScreen } from './components/SplashScreen';
import { OfflineBanner } from './components/OfflineBanner';
import { BannedView } from './components/BannedView';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav, MobileTopBar } from './components/MobileNav';
import { CommentsModal } from './components/CommentsModal';
import { ImageLightbox } from './components/ImageLightbox';
import { ComposerModal } from './components/ComposerModal';
import { RepostModal } from './components/RepostModal';
import { AccountSwitcherModal } from './components/AccountSwitcherModal';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { FeedPage } from './pages/FeedPage';
import { ReelsPage } from './pages/ReelsPage';
import { MessagesPage } from './pages/MessagesPage';
import { ChannelsPage } from './pages/ChannelsPage';
import { SearchPage } from './pages/SearchPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { StorePage } from './pages/StorePage';
import { AdminPage } from './pages/AdminPage';
import { translateError } from './utils/errors';
import { playMessageSound, playNotificationSound } from './utils/sound';

function formatNotifBody(type: NotificationType): string {
  switch (type) {
    case 'like':
      return 'оценил(а) вашу публикацию';
    case 'comment':
      return 'оставил(а) комментарий под вашей записью';
    case 'repost':
      return 'сделал(а) репост вашей публикации';
    case 'follow':
      return 'подписался(-ась) на ваш профиль';
    case 'message':
      return 'отправил(а) вам личное сообщение';
    case 'store':
      return 'обновил(а) статус вашего донат-заказа';
  }
}

function MessageMeShell() {
  const {
    user,
    profile,
    loading,
    profileLoading,
    profileError,
    isPasswordRecovery,
    savedAccounts,
    startupChooserOpen,
    dismissStartupChooser,
    refreshProfile,
    signOut,
  } = useAuth();
  const { setUiTheme } = useTheme();
  const { showToast, showLiveNotification } = useToast();

  const [route, setRoute] = useState<AppRoute>('feed');
  const [viewedProfileId, setViewedProfileId] = useState<string | null>(null);
  const [initialChatId, setInitialChatId] = useState<string | null>(null);
  const [initialChannelHandle, setInitialChannelHandle] = useState<string | null>(null);

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const [commentsPost, setCommentsPost] = useState<Post | null>(null);
  const [repostTarget, setRepostTarget] = useState<Post | null>(null);
  const [commentDelta, setCommentDelta] = useState<{
    postId: string;
    delta: number;
    seq: number;
  } | null>(null);
  const [repostDelta, setRepostDelta] = useState<{
    postId: string;
    delta: number;
    seq: number;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);
  const [externalCreatedPost, setExternalCreatedPost] = useState<Post | null>(null);

  const userId = user?.id ?? null;
  const routeRef = useRef<AppRoute>(route);
  routeRef.current = route;
  const activeConversationIdRef = useRef<string | null>(null);
  const realtimeSubscribedRef = useRef(false);
  const shownBannerKeysRef = useRef<Set<string>>(new Set());
  const sessionStartIsoRef = useRef<string>(new Date().toISOString());
  const initializedPollRef = useRef<boolean>(false);

  useEffect(() => {
    if (!user) {
      setUiTheme(null);
    } else {
      setUiTheme(profile?.ui_theme ?? null);
    }
  }, [user, profile?.ui_theme, setUiTheme]);

  const handleOpenPostById = useCallback(
    async (postId: string) => {
      if (!userId) return;
      try {
        const post = await fetchPostById(postId, userId);
        if (post) {
          setCommentsPost(post);
        } else {
          showToast('Публикация не найдена или была удалена', 'info');
        }
      } catch (err) {
        showToast(translateError(err), 'error');
      }
    },
    [userId, showToast]
  );

  const syncUnreadCounts = useCallback(
    async (detectNewVisuals = false) => {
      if (!userId) return;
      try {
        const [notifCount, convs, latestNotifs] = await Promise.all([
          fetchUnreadNotificationsCount(userId),
          fetchConversations(userId),
          detectNewVisuals ? fetchNotifications(userId) : Promise.resolve(null),
        ]);
        setUnreadNotifications(notifCount);
        setUnreadMessages(convs.reduce((sum, c) => sum + c.unread_count, 0));

        if (!detectNewVisuals) return;

        // Первичная инициализация: запоминаем уже существующие ID, чтобы не спамить старыми
        if (!initializedPollRef.current) {
          initializedPollRef.current = true;
          if (latestNotifs) {
            for (const n of latestNotifs) {
              shownBannerKeysRef.current.add(`notif-${n.id}`);
            }
          }
          for (const c of convs) {
            if (c.last_message) {
              shownBannerKeysRef.current.add(`msg-${c.last_message.id}`);
            }
          }
          return;
        }

        if (latestNotifs) {
          for (const n of latestNotifs) {
            if (n.is_read || n.type === 'message') continue;
            const key = `notif-${n.id}`;
            if (shownBannerKeysRef.current.has(key)) continue;
            shownBannerKeysRef.current.add(key);
            if (n.created_at < sessionStartIsoRef.current) continue;

            playNotificationSound();
            const actorName = n.actor?.full_name || 'Пользователь';
            showLiveNotification(
              {
                id: key,
                type: n.type,
                actorId: n.actor_id,
                actorName,
                actorAvatar: n.actor?.avatar_url ?? null,
                actorUsername: n.actor?.username ?? null,
                title: actorName,
                body: formatNotifBody(n.type),
                postId: n.post_id ?? null,
                conversationId: n.conversation_id ?? null,
              },
              () => {
                if (n.type === 'follow') {
                  setViewedProfileId(n.actor_id);
                  setRoute('profile');
                } else if (n.type === 'store') {
                  setRoute('store');
                } else if (n.post_id) {
                  handleOpenPostById(n.post_id);
                } else {
                  setRoute('notifications');
                }
              }
            );
          }
        }

        for (const c of convs) {
          const lm = c.last_message;
          if (!lm || lm.sender_id === userId || c.unread_count === 0) continue;
          const key = `msg-${lm.id}`;
          if (shownBannerKeysRef.current.has(key)) continue;
          shownBannerKeysRef.current.add(key);
          if (lm.created_at < sessionStartIsoRef.current) continue;

          const viewingSameChat =
            routeRef.current === 'messages' && activeConversationIdRef.current === c.id;
          if (viewingSameChat) continue;

          playMessageSound();
          const preview =
            lm.content?.trim() ||
            (lm.voice_url
              ? '🎤 Голосовое сообщение'
              : lm.video_note_url
                ? '🎥 Видеосообщение'
                : lm.sticker_id
                  ? '✨ Стикер'
                  : lm.audio_url
                    ? '🎵 Аудиосообщение MP3'
                    : lm.image_url
                      ? '📷 Фотография'
                      : 'Сообщение');
          showLiveNotification(
            {
              id: key,
              type: 'message',
              actorId: c.other_user.id,
              actorName: c.other_user.full_name,
              actorAvatar: c.other_user.avatar_url,
              actorUsername: c.other_user.username,
              title: c.other_user.full_name,
              body: preview,
              conversationId: c.id,
            },
            () => {
              setInitialChatId(c.id);
              setRoute('messages');
            }
          );
        }
      } catch {
        // ignore initial count errors
      }
    },
    [userId, handleOpenPostById, showLiveNotification]
  );

  useEffect(() => {
    if (!userId || !profile?.onboarding_completed || profile.is_banned) return;
    initializedPollRef.current = false;
    syncUnreadCounts(true);
  }, [userId, profile?.onboarding_completed, profile?.is_banned, syncUnreadCounts]);

  // Отправка статуса присутствия «в сети»
  useEffect(() => {
    if (!userId || !profile?.onboarding_completed || profile.is_banned) return;

    void touchUserPresence(userId);
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void touchUserPresence(userId);
      }
    }, 45000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void touchUserPresence(userId);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [userId, profile?.onboarding_completed, profile?.is_banned]);

  // Глобальная Realtime-подписка на уведомления, сообщения, визуальные баннеры и звуки
  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !profile?.onboarding_completed || profile.is_banned) return;

    realtimeSubscribedRef.current = false;

    const channel = client
      .channel(`user-badges-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        async (payload) => {
          const row = payload.new as {
            id: string;
            actor_id: string;
            type: NotificationType;
            post_id?: string | null;
            conversation_id?: string | null;
          };

          setUnreadNotifications((c) => c + 1);

          if (row.type === 'message') {
            return;
          }

          const bannerKey = `notif-${row.id}`;
          if (shownBannerKeysRef.current.has(bannerKey)) return;
          shownBannerKeysRef.current.add(bannerKey);

          playNotificationSound();

          try {
            const actor = await fetchProfileById(row.actor_id);
            const actorName = actor?.full_name || 'Пользователь';
            showLiveNotification(
              {
                id: bannerKey,
                type: row.type,
                actorId: row.actor_id,
                actorName,
                actorAvatar: actor?.avatar_url ?? null,
                actorUsername: actor?.username ?? null,
                title: actorName,
                body: formatNotifBody(row.type),
                postId: row.post_id ?? null,
                conversationId: row.conversation_id ?? null,
              },
              () => {
                if (row.type === 'follow') {
                  setViewedProfileId(row.actor_id);
                  setRoute('profile');
                } else if (row.type === 'store') {
                  setRoute('store');
                } else if (row.post_id) {
                  handleOpenPostById(row.post_id);
                } else {
                  setRoute('notifications');
                }
              }
            );
          } catch {
            // ignore actor resolve failures
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        async (payload) => {
          const msg = payload.new as {
            id: string;
            conversation_id: string;
            sender_id: string;
            content?: string;
            image_url?: string | null;
            audio_url?: string | null;
            voice_url?: string | null;
            video_note_url?: string | null;
            sticker_id?: string | null;
          };
          if (!msg.sender_id || msg.sender_id === userId) return;

          const bannerKey = `msg-${msg.id}`;
          const alreadyShown = shownBannerKeysRef.current.has(bannerKey);
          shownBannerKeysRef.current.add(bannerKey);

          fetchConversations(userId)
            .then((convs) => {
              setUnreadMessages(convs.reduce((sum, c) => sum + c.unread_count, 0));
            })
            .catch(() => {});

          if (!alreadyShown) {
            playMessageSound();
          }

          const viewingSameChat =
            routeRef.current === 'messages' &&
            activeConversationIdRef.current === msg.conversation_id;
          if (viewingSameChat || alreadyShown) return;

          try {
            const sender = await fetchProfileById(msg.sender_id);
            const senderName = sender?.full_name || 'Новое сообщение';
            const preview =
              msg.content?.trim() ||
              (msg.voice_url
                ? '🎤 Голосовое сообщение'
                : msg.video_note_url
                  ? '🎥 Видеосообщение'
                  : msg.sticker_id
                    ? '✨ Стикер'
                    : msg.audio_url
                      ? '🎵 Аудиосообщение MP3'
                      : msg.image_url
                        ? '📷 Фотография'
                        : 'Сообщение');

            showLiveNotification(
              {
                id: bannerKey,
                type: 'message',
                actorId: msg.sender_id,
                actorName: senderName,
                actorAvatar: sender?.avatar_url ?? null,
                actorUsername: sender?.username ?? null,
                title: senderName,
                body: preview,
                conversationId: msg.conversation_id,
              },
              () => {
                setInitialChatId(msg.conversation_id);
                setRoute('messages');
              }
            );
          } catch {
            // ignore
          }
        }
      )
      .subscribe((status) => {
        realtimeSubscribedRef.current = status === 'SUBSCRIBED';
      });

    // Резервный опрос для всех браузеров (Edge/Yandex), гарантирующий доставку визуальных уведомлений
    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncUnreadCounts(true);
      }
    }, 8000);

    return () => {
      window.clearInterval(fallbackTimer);
      realtimeSubscribedRef.current = false;
      client.removeChannel(channel);
    };
  }, [
    userId,
    profile?.onboarding_completed,
    profile?.is_banned,
    handleOpenPostById,
    showLiveNotification,
    syncUnreadCounts,
  ]);

  // Открытие публикации по ссылке /?post=<id>
  useEffect(() => {
    if (!userId || !profile?.onboarding_completed || profile.is_banned) return;
    const params = new URLSearchParams(window.location.search);
    const postId = params.get('post');
    const channelHandle = params.get('channel');
    if (!postId && !channelHandle) return;

    if (postId) {
      fetchPostById(postId, userId)
        .then((found) => {
          if (found) {
            setCommentsPost(found);
          }
        })
        .catch(() => {});
    }

    if (channelHandle) {
      setInitialChannelHandle(channelHandle);
      setRoute('channels');
    }

    window.history.replaceState({}, '', window.location.pathname);
  }, [userId, profile?.onboarding_completed, profile?.is_banned]);

  const handleNavigate = (nextRoute: AppRoute) => {
    if (nextRoute === 'profile' && userId) {
      setViewedProfileId(userId);
    }
    setRoute(nextRoute);
  };

  const handleOpenProfile = (targetId: string) => {
    setViewedProfileId(targetId);
    setRoute('profile');
  };

  const handleStartChat = (conversationId: string) => {
    setInitialChatId(conversationId);
    setRoute('messages');
  };

  if (!isSupabaseConfigured) {
    return <SupabaseSetupView />;
  }

  if (loading || (user && !isPasswordRecovery && profileLoading && !profile)) {
    return <SplashScreen />;
  }

  if (!user || isPasswordRecovery) {
    return <AuthPage />;
  }

  if (!profile && profileError) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#070B14] flex items-center justify-center p-4">
        <div className="w-full max-w-md mm-card rounded-2xl p-7 text-center space-y-4">
          <h1 className="font-display text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Не удалось загрузить профиль
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {profileError}
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Повторить
            </button>
            <button
              type="button"
              onClick={() => void signOut({ forgetAccount: false })}
              className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
            >
              Выйти
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile || !profile.onboarding_completed) {
    return <OnboardingPage />;
  }

  if (profile.is_banned) {
    return <BannedView reason={profile.ban_reason} onSignOut={() => signOut()} />;
  }

  const targetProfileId = viewedProfileId || user.id;
  const isAdmin = profile.role === 'admin';

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#070B14] flex flex-col overflow-x-clip">
      <OfflineBanner />

      <div className="flex-1 flex flex-col md:flex-row min-w-0">
        <Sidebar
          currentRoute={route}
          profile={profile}
          unreadNotifications={unreadNotifications}
          unreadMessages={unreadMessages}
          savedAccountsCount={savedAccounts.length}
          onNavigate={handleNavigate}
          onOpenComposer={() => setComposerOpen(true)}
          onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
          onSignOut={() => signOut()}
        />

        <MobileTopBar
          isAdmin={isAdmin}
          savedAccountsCount={savedAccounts.length}
          unreadNotifications={unreadNotifications}
          onNavigate={handleNavigate}
          onOpenComposer={() => setComposerOpen(true)}
          onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)}
        />

        <main className="flex-1 min-w-0 pb-[calc(3.25rem+env(safe-area-inset-bottom))] md:pb-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={route === 'profile' ? `profile-${targetProfileId}` : route}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="min-h-full"
            >
              {route === 'feed' && (
                <FeedPage
                  onOpenProfile={handleOpenProfile}
                  onOpenComments={setCommentsPost}
                  onOpenImage={setLightboxImage}
                  onOpenQuoteRepost={setRepostTarget}
                  externalCreatedPost={externalCreatedPost}
                  onConsumeExternalPost={() => setExternalCreatedPost(null)}
                  commentDelta={commentDelta}
                />
              )}

              {route === 'reels' && <ReelsPage onOpenProfile={handleOpenProfile} />}

              {route === 'messages' && (
                <MessagesPage
                  initialConversationId={initialChatId}
                  onClearInitialConversation={() => setInitialChatId(null)}
                  onActiveConversationChange={(cid) => {
                    activeConversationIdRef.current = cid;
                  }}
                  onOpenProfile={handleOpenProfile}
                  onOpenImage={setLightboxImage}
                  onUnreadCountChange={setUnreadMessages}
                  onOpenStore={() => setRoute('store')}
                />
              )}

              {route === 'channels' && (
                <ChannelsPage
                  initialChannelHandle={initialChannelHandle}
                  onClearInitialChannel={() => setInitialChannelHandle(null)}
                  onOpenProfile={handleOpenProfile}
                  onOpenImage={setLightboxImage}
                />
              )}

              {route === 'search' && (
                <SearchPage
                  onOpenProfile={handleOpenProfile}
                  onOpenComments={setCommentsPost}
                  onOpenImage={setLightboxImage}
                  onOpenQuoteRepost={setRepostTarget}
                  onStartChat={handleStartChat}
                  commentDelta={commentDelta}
                  repostDelta={repostDelta}
                />
              )}

              {route === 'notifications' && (
                <NotificationsPage
                  onUnreadCountChange={setUnreadNotifications}
                  onOpenProfile={handleOpenProfile}
                  onOpenPostById={handleOpenPostById}
                  onOpenConversation={handleStartChat}
                  onOpenStore={() => setRoute('store')}
                />
              )}

              {route === 'store' && (
                <StorePage
                  onOpenAdmin={isAdmin ? () => setRoute('admin') : undefined}
                />
              )}

              {route === 'profile' && (
                <ProfilePage
                  profileUserId={targetProfileId}
                  onBack={
                    targetProfileId !== user.id ? () => setRoute('feed') : undefined
                  }
                  onOpenProfile={handleOpenProfile}
                  onOpenComments={setCommentsPost}
                  onOpenImage={setLightboxImage}
                  onOpenQuoteRepost={setRepostTarget}
                  onStartChat={handleStartChat}
                  commentDelta={commentDelta}
                  repostDelta={repostDelta}
                />
              )}

              {route === 'settings' && (
                <SettingsPage onOpenAccountSwitcher={() => setAccountSwitcherOpen(true)} />
              )}

              {route === 'admin' && isAdmin && (
                <AdminPage
                  onOpenProfile={handleOpenProfile}
                  onOpenChannel={(handle) => {
                    setInitialChannelHandle(handle);
                    setRoute('channels');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <MobileBottomNav
          currentRoute={route}
          unreadNotifications={unreadNotifications}
          unreadMessages={unreadMessages}
          onNavigate={handleNavigate}
          onOpenComposer={() => setComposerOpen(true)}
        />
      </div>

      <CommentsModal
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
        onOpenProfile={handleOpenProfile}
        onCommentsCountChange={(postId, delta) => {
          setCommentDelta({ postId, delta, seq: Date.now() });
          setCommentsPost((prev) =>
            prev && prev.id === postId
              ? { ...prev, comments_count: Math.max(0, prev.comments_count + delta) }
              : prev
          );
        }}
      />

      <ComposerModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onCreated={(post) => {
          setExternalCreatedPost(post);
          if (route !== 'feed') setRoute('feed');
        }}
      />

      <RepostModal
        post={repostTarget}
        onClose={() => setRepostTarget(null)}
        onCreated={(repost) => {
          setExternalCreatedPost(repost);
          if (repost.repost_of_id) {
            setRepostDelta({ postId: repost.repost_of_id, delta: 1, seq: Date.now() });
          }
        }}
      />

      <AccountSwitcherModal
        open={accountSwitcherOpen || startupChooserOpen}
        isStartupPrompt={startupChooserOpen && !accountSwitcherOpen}
        onClose={() => {
          setAccountSwitcherOpen(false);
          dismissStartupChooser();
        }}
        onSwitched={() => {
          setRoute('feed');
          setViewedProfileId(null);
        }}
      />

      <ImageLightbox src={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <CallProvider>
              <MessageMeShell />
            </CallProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
