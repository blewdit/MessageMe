import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import { fetchUnreadNotificationsCount } from './services/notificationsService';
import { fetchConversations } from './services/chatService';
import { fetchPostById } from './services/postsService';
import type { AppRoute, Post } from './types';
import { SupabaseSetupView } from './components/SupabaseSetupView';
import { OfflineBanner } from './components/OfflineBanner';
import { Sidebar } from './components/Sidebar';
import { MobileBottomNav, MobileTopBar } from './components/MobileNav';
import { CommentsModal } from './components/CommentsModal';
import { ImageLightbox } from './components/ImageLightbox';
import { ComposerModal } from './components/ComposerModal';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { FeedPage } from './pages/FeedPage';
import { MessagesPage } from './pages/MessagesPage';
import { SearchPage } from './pages/SearchPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { translateError } from './utils/errors';

function MessageMeShell() {
  const { user, profile, loading, isPasswordRecovery, signOut } = useAuth();
  const { showToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('feed');
  const [viewedProfileId, setViewedProfileId] = useState<string | null>(null);
  const [initialChatId, setInitialChatId] = useState<string | null>(null);

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const [commentsPost, setCommentsPost] = useState<Post | null>(null);
  const [commentDelta, setCommentDelta] = useState<{
    postId: string;
    delta: number;
    seq: number;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [externalCreatedPost, setExternalCreatedPost] = useState<Post | null>(null);

  const syncUnreadCounts = useCallback(async () => {
    if (!user) return;
    try {
      const [notifCount, convs] = await Promise.all([
        fetchUnreadNotificationsCount(user.id),
        fetchConversations(user.id),
      ]);
      setUnreadNotifications(notifCount);
      setUnreadMessages(convs.reduce((sum, c) => sum + c.unread_count, 0));
    } catch {
      // ignore initial count errors
    }
  }, [user]);

  useEffect(() => {
    if (!user || !profile?.onboarding_completed) return;
    syncUnreadCounts();
  }, [user, profile?.onboarding_completed, syncUnreadCounts]);

  // Глобальная Realtime-подписка на уведомления и новые сообщения для бейджей
  useEffect(() => {
    const client = supabase;
    if (!client || !user || !profile?.onboarding_completed) return;

    const channel = client
      .channel(`user-badges-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          setUnreadNotifications((c) => c + 1);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const msg = payload.new as { sender_id?: string };
          if (msg.sender_id !== user.id) {
            fetchConversations(user.id)
              .then((convs) => {
                setUnreadMessages(convs.reduce((sum, c) => sum + c.unread_count, 0));
              })
              .catch(() => {});
          }
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [user, profile?.onboarding_completed]);

  // Открытие публикации по ссылке /?post=<id>
  useEffect(() => {
    if (!user || !profile?.onboarding_completed) return;
    const params = new URLSearchParams(window.location.search);
    const postId = params.get('post');
    if (!postId) return;

    fetchPostById(postId, user.id)
      .then((found) => {
        if (found) {
          setCommentsPost(found);
        }
      })
      .catch(() => {});

    window.history.replaceState({}, '', window.location.pathname);
  }, [user, profile?.onboarding_completed]);

  const handleNavigate = (nextRoute: AppRoute) => {
    if (nextRoute === 'profile' && user) {
      setViewedProfileId(user.id);
    }
    setRoute(nextRoute);
  };

  const handleOpenProfile = (userId: string) => {
    setViewedProfileId(userId);
    setRoute('profile');
  };

  const handleStartChat = (conversationId: string) => {
    setInitialChatId(conversationId);
    setRoute('messages');
  };

  const handleOpenPostById = async (postId: string) => {
    if (!user) return;
    try {
      const post = await fetchPostById(postId, user.id);
      if (post) {
        setCommentsPost(post);
      } else {
        showToast('Публикация не найдена или была удалена', 'info');
      }
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };

  if (!isSupabaseConfigured) {
    return <SupabaseSetupView />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F6F8] flex items-center justify-center gap-3 text-neutral-600">
        <Loader2 className="w-6 h-6 animate-spin text-[#FF5238]" />
        <span className="text-sm font-medium">Загрузка MessageMe...</span>
      </div>
    );
  }

  if (!user || isPasswordRecovery) {
    return <AuthPage />;
  }

  if (!profile || !profile.onboarding_completed) {
    return <OnboardingPage />;
  }

  const targetProfileId = viewedProfileId || user.id;

  return (
    <div className="min-h-screen bg-[#F6F6F8] flex flex-col">
      <OfflineBanner />

      <div className="flex-1 flex flex-col md:flex-row min-w-0">
        <Sidebar
          currentRoute={route}
          profile={profile}
          unreadNotifications={unreadNotifications}
          unreadMessages={unreadMessages}
          onNavigate={handleNavigate}
          onOpenComposer={() => setComposerOpen(true)}
          onSignOut={signOut}
        />

        <MobileTopBar
          onNavigate={handleNavigate}
          onOpenComposer={() => setComposerOpen(true)}
        />

        <main className="flex-1 min-w-0 pb-16 md:pb-0">
          {route === 'feed' && (
            <FeedPage
              onOpenProfile={handleOpenProfile}
              onOpenComments={setCommentsPost}
              onOpenImage={setLightboxImage}
              externalCreatedPost={externalCreatedPost}
              onConsumeExternalPost={() => setExternalCreatedPost(null)}
              commentDelta={commentDelta}
            />
          )}

          {route === 'messages' && (
            <MessagesPage
              initialConversationId={initialChatId}
              onClearInitialConversation={() => setInitialChatId(null)}
              onOpenProfile={handleOpenProfile}
              onOpenImage={setLightboxImage}
              onUnreadCountChange={setUnreadMessages}
            />
          )}

          {route === 'search' && (
            <SearchPage
              onOpenProfile={handleOpenProfile}
              onOpenComments={setCommentsPost}
              onOpenImage={setLightboxImage}
              onStartChat={handleStartChat}
              commentDelta={commentDelta}
            />
          )}

          {route === 'notifications' && (
            <NotificationsPage
              onUnreadCountChange={setUnreadNotifications}
              onOpenProfile={handleOpenProfile}
              onOpenPostById={handleOpenPostById}
              onOpenConversation={handleStartChat}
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
              onStartChat={handleStartChat}
              commentDelta={commentDelta}
            />
          )}

          {route === 'settings' && <SettingsPage />}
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

      <ImageLightbox src={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <MessageMeShell />
      </AuthProvider>
    </ToastProvider>
  );
}
