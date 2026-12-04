import { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Gem,
  Landmark,
  Loader2,
  Megaphone,
  MessageSquare,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  adminBanUser,
  adminDeleteChannel,
  adminDeletePost,
  adminReviewStoreOrder,
  adminSetUserRole,
  adminSetUserVerified,
  adminUnbanUser,
  adminUpdateChannel,
  fetchAdminChannels,
  fetchAdminRecentPosts,
  fetchAdminStats,
  fetchAdminStoreOrders,
  fetchAdminUsers,
  type AdminStats,
} from '../services/adminService';
import {
  fetchCryptoWallets,
  fetchSbpBanks,
  updateCryptoWallet,
  updateSbpBank,
} from '../services/storeService';
import type {
  Channel,
  CryptoWallet,
  Post,
  Profile,
  SbpBankConfig,
  StoreOrder,
} from '../types';
import { Avatar } from '../components/Avatar';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatSubscribersCount } from '../components/ChannelInfoModal';
import { formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';

interface AdminPageProps {
  onOpenProfile: (userId: string) => void;
  onOpenChannel?: (handle: string) => void;
}

type AdminTab = 'users' | 'posts' | 'channels' | 'store';

export function AdminPage({ onOpenProfile, onOpenChannel }: AdminPageProps) {
  const { user, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('users');
  const [stats, setStats] = useState<AdminStats>({
    totalUsers: 0,
    bannedUsers: 0,
    totalPosts: 0,
    totalComments: 0,
    totalChannels: 0,
    pendingOrders: 0,
  });
  const [users, setUsers] = useState<Profile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [sbpBanks, setSbpBanks] = useState<SbpBankConfig[]>([]);
  const [sbpDrafts, setSbpDrafts] = useState<
    Record<string, { phone: string; recipient_name: string; is_enabled: boolean }>
  >({});
  const [savingBank, setSavingBank] = useState<string | null>(null);
  const [wallets, setWallets] = useState<CryptoWallet[]>([]);
  const [walletDrafts, setWalletDrafts] = useState<
    Record<string, { address: string; is_enabled: boolean }>
  >({});
  const [savingWallet, setSavingWallet] = useState<string | null>(null);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [orderReviewComments, setOrderReviewComments] = useState<Record<string, string>>({});
  const [reviewingOrderId, setReviewingOrderId] = useState<string | null>(null);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [banTarget, setBanTarget] = useState<Profile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banning, setBanning] = useState(false);

  const [roleTarget, setRoleTarget] = useState<Profile | null>(null);
  const [postToDelete, setPostToDelete] = useState<Post | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  // Редактирование и удаление каналов
  const [channelToEdit, setChannelToEdit] = useState<Channel | null>(null);
  const [editChannelTitle, setEditChannelTitle] = useState('');
  const [editChannelDesc, setEditChannelDesc] = useState('');
  const [editChannelComments, setEditChannelComments] = useState(true);
  const [editChannelVerified, setEditChannelVerified] = useState(false);
  const [savingChannel, setSavingChannel] = useState(false);

  const [channelToDelete, setChannelToDelete] = useState<Channel | null>(null);
  const [deletingChannel, setDeletingChannel] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [
        nextStats,
        nextUsers,
        nextPosts,
        nextChannels,
        nextBanks,
        nextWallets,
        nextOrders,
      ] = await Promise.all([
        fetchAdminStats(),
        fetchAdminUsers(searchQuery),
        fetchAdminRecentPosts(user.id),
        fetchAdminChannels(searchQuery),
        fetchSbpBanks(false),
        fetchCryptoWallets(false),
        fetchAdminStoreOrders(),
      ]);

      setStats(nextStats);
      setUsers(nextUsers);
      setPosts(nextPosts);
      setChannels(nextChannels);
      setSbpBanks(nextBanks);
      setWallets(nextWallets);
      setOrders(nextOrders);

      setSbpDrafts(() => {
        const next: Record<
          string,
          { phone: string; recipient_name: string; is_enabled: boolean }
        > = {};
        for (const b of nextBanks) {
          next[b.bank_id] = {
            phone: b.phone,
            recipient_name: b.recipient_name,
            is_enabled: b.is_enabled,
          };
        }
        return next;
      });

      setWalletDrafts(() => {
        const next: Record<string, { address: string; is_enabled: boolean }> = {};
        for (const w of nextWallets) {
          next[w.network] = { address: w.address, is_enabled: w.is_enabled };
        }
        return next;
      });
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [user, searchQuery, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleConfirmBan = async () => {
    if (!banTarget || banning) return;
    setBanning(true);
    try {
      await adminBanUser(banTarget.id, banReason);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === banTarget.id
            ? {
                ...u,
                is_banned: true,
                ban_reason: banReason.trim() || null,
              }
            : u
        )
      );
      setStats((prev) => ({ ...prev, bannedUsers: prev.bannedUsers + 1 }));
      showToast(`Пользователь ${banTarget.full_name} заблокирован`, 'info');
      setBanTarget(null);
      setBanReason('');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBanning(false);
    }
  };

  const handleUnban = async (target: Profile) => {
    if (busyId) return;
    setBusyId(target.id);
    try {
      await adminUnbanUser(target.id);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, is_banned: false, ban_reason: null } : u
        )
      );
      setStats((prev) => ({ ...prev, bannedUsers: Math.max(0, prev.bannedUsers - 1) }));
      showToast(`Пользователь ${target.full_name} разблокирован`, 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRoleToggle = async () => {
    if (!roleTarget || busyId) return;
    const nextRole = roleTarget.role === 'admin' ? 'user' : 'admin';
    setBusyId(roleTarget.id);
    try {
      await adminSetUserRole(roleTarget.id, nextRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === roleTarget.id ? { ...u, role: nextRole } : u))
      );
      showToast(
        nextRole === 'admin'
          ? `${roleTarget.full_name} назначен(а) администратором`
          : `${roleTarget.full_name} снят(а) с роли администратора`,
        'success'
      );
      setRoleTarget(null);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserVerified = async (person: Profile) => {
    if (busyId) return;
    const nextVerified = !person.is_verified;
    setBusyId(`verify-${person.id}`);
    try {
      await adminSetUserVerified(person.id, nextVerified);
      setUsers((prev) =>
        prev.map((u) => (u.id === person.id ? { ...u, is_verified: nextVerified } : u))
      );
      if (person.id === user?.id) {
        await refreshProfile();
      }
      showToast(
        nextVerified
          ? `Пользователь ${person.full_name} верифицирован`
          : `Верификация снята с ${person.full_name}`,
        'success'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!postToDelete || deletingPost) return;
    setDeletingPost(true);
    try {
      await adminDeletePost(postToDelete.id);
      setPosts((prev) => prev.filter((p) => p.id !== postToDelete.id));
      setStats((prev) => ({ ...prev, totalPosts: Math.max(0, prev.totalPosts - 1) }));
      setPostToDelete(null);
      showToast('Публикация удалена модератором', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeletingPost(false);
    }
  };

  const openEditChannel = (ch: Channel) => {
    setChannelToEdit(ch);
    setEditChannelTitle(ch.title);
    setEditChannelDesc(ch.description);
    setEditChannelComments(ch.allow_comments);
    setEditChannelVerified(Boolean(ch.is_verified));
  };

  const handleQuickToggleVerify = async (ch: Channel) => {
    if (busyId) return;
    setBusyId(ch.id);
    const nextVerified = !ch.is_verified;
    try {
      await adminUpdateChannel({
        channelId: ch.id,
        isVerified: nextVerified,
      });
      setChannels((prev) =>
        prev.map((item) =>
          item.id === ch.id ? { ...item, is_verified: nextVerified } : item
        )
      );
      showToast(
        nextVerified
          ? `Канал «${ch.title}» верифицирован`
          : `Верификация снята с «${ch.title}»`,
        'success'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickToggleComments = async (ch: Channel) => {
    if (busyId) return;
    setBusyId(ch.id);
    const nextComments = !ch.allow_comments;
    try {
      await adminUpdateChannel({
        channelId: ch.id,
        allowComments: nextComments,
      });
      setChannels((prev) =>
        prev.map((item) =>
          item.id === ch.id ? { ...item, allow_comments: nextComments } : item
        )
      );
      showToast(
        nextComments
          ? `Комментарии включены в «${ch.title}»`
          : `Комментарии отключены в «${ch.title}»`,
        'info'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveChannelEdit = async () => {
    if (!channelToEdit || savingChannel) return;
    const cleanTitle = editChannelTitle.trim();
    if (cleanTitle.length < 2) {
      showToast('Название канала должно быть не короче 2 символов', 'error');
      return;
    }

    setSavingChannel(true);
    try {
      await adminUpdateChannel({
        channelId: channelToEdit.id,
        title: cleanTitle,
        description: editChannelDesc.trim(),
        allowComments: editChannelComments,
        isVerified: editChannelVerified,
      });
      setChannels((prev) =>
        prev.map((item) =>
          item.id === channelToEdit.id
            ? {
                ...item,
                title: cleanTitle,
                description: editChannelDesc.trim(),
                allow_comments: editChannelComments,
                is_verified: editChannelVerified,
              }
            : item
        )
      );
      setChannelToEdit(null);
      showToast('Настройки канала обновлены', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSavingChannel(false);
    }
  };

  const handleConfirmDeleteChannel = async () => {
    if (!channelToDelete || deletingChannel) return;
    setDeletingChannel(true);
    try {
      await adminDeleteChannel(channelToDelete.id);
      setChannels((prev) => prev.filter((c) => c.id !== channelToDelete.id));
      setStats((prev) => ({
        ...prev,
        totalChannels: Math.max(0, prev.totalChannels - 1),
      }));
      setChannelToDelete(null);
      showToast('Канал и все его публикации удалены', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeletingChannel(false);
    }
  };

  const handleSaveSbpBank = async (bank: SbpBankConfig) => {
    const draft = sbpDrafts[bank.bank_id];
    if (!draft || savingBank) return;
    setSavingBank(bank.bank_id);
    try {
      const updated = await updateSbpBank({
        bank_id: bank.bank_id,
        phone: draft.phone,
        recipient_name: draft.recipient_name,
        is_enabled: draft.is_enabled,
      });
      setSbpBanks((prev) =>
        prev.map((b) => (b.bank_id === updated.bank_id ? updated : b))
      );
      setSbpDrafts((prev) => ({
        ...prev,
        [updated.bank_id]: {
          phone: updated.phone,
          recipient_name: updated.recipient_name,
          is_enabled: updated.is_enabled,
        },
      }));
      showToast(
        updated.is_enabled
          ? `СБП ${updated.bank_name} сохранён и включён`
          : `Реквизиты ${updated.bank_name} сохранены`,
        'success'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSavingBank(null);
    }
  };

  const handleSaveWallet = async (wallet: CryptoWallet) => {
    const draft = walletDrafts[wallet.network];
    if (!draft || savingWallet) return;
    setSavingWallet(wallet.network);
    try {
      const updated = await updateCryptoWallet({
        network: wallet.network,
        address: draft.address,
        is_enabled: draft.is_enabled,
      });
      setWallets((prev) =>
        prev.map((w) => (w.network === updated.network ? updated : w))
      );
      setWalletDrafts((prev) => ({
        ...prev,
        [updated.network]: {
          address: updated.address,
          is_enabled: updated.is_enabled,
        },
      }));
      showToast(
        updated.is_enabled
          ? `Кошелёк ${updated.label} сохранён и включён`
          : `Кошелёк ${updated.label} сохранён`,
        'success'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSavingWallet(null);
    }
  };

  const handleReviewOrder = async (order: StoreOrder, approve: boolean) => {
    if (reviewingOrderId) return;
    setReviewingOrderId(order.id);
    const comment = orderReviewComments[order.id] || '';
    try {
      await adminReviewStoreOrder(order.id, approve, comment);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: approve ? 'approved' : 'rejected',
                admin_comment: comment.trim() || null,
                reviewed_at: new Date().toISOString(),
              }
            : o
        )
      );
      if (order.status === 'pending_review') {
        setStats((prev) => ({
          ...prev,
          pendingOrders: Math.max(0, prev.pendingOrders - 1),
        }));
      }
      showToast(
        approve
          ? `Заказ ${order.order_code} подтверждён, награда выдана!`
          : `Заказ ${order.order_code} отклонён`,
        approve ? 'success' : 'info'
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setReviewingOrderId(null);
    }
  };

  const handleCopyTx = async (orderId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTxId(orderId);
      showToast('TX Hash скопирован', 'success');
      window.setTimeout(() => setCopiedTxId(null), 2000);
    } catch {
      showToast('Не удалось скопировать', 'error');
    }
  };

  const statCards = [
    {
      label: 'Пользователей',
      value: stats.totalUsers,
      icon: Users,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
    {
      label: 'Заблокировано',
      value: stats.bannedUsers,
      icon: Ban,
      accent: 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Публикаций',
      value: stats.totalPosts,
      icon: FileText,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
    {
      label: 'Каналов',
      value: stats.totalChannels,
      icon: Megaphone,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
    {
      label: 'Комментариев',
      value: stats.totalComments,
      icon: MessageSquare,
      accent: 'text-[#FF5238] dark:text-blue-400',
    },
    {
      label: 'Заявок оплаты',
      value: stats.pendingOrders,
      icon: Gem,
      accent:
        stats.pendingOrders > 0
          ? 'text-amber-500 dark:text-amber-400'
          : 'text-neutral-400 dark:text-slate-500',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#FF5238] dark:text-blue-400" />
            <h1 className="text-2xl font-extrabold text-[#141416] dark:text-slate-100">
              Панель администратора
            </h1>
          </div>
          <p className="text-sm text-neutral-500 dark:text-slate-400 mt-0.5">
            Модерация участников, каналов, публикаций и настройка криптокошельков для донатов
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 text-xs font-semibold text-[#141416] dark:text-slate-100 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Обновить</span>
        </button>
      </div>

      {/* Статистика */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-neutral-500 dark:text-slate-400 truncate">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-[#141416] dark:text-slate-100 tabular-nums">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Переключатель вкладок */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'users'
                ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
            }`}
          >
            Пользователи ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('channels')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'channels'
                ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
            }`}
          >
            Каналы ({channels.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('posts')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'posts'
                ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
            }`}
          >
            Публикации ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('store')}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'store'
                ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                : 'text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
            }`}
          >
            <span>Донаты и кошелёк</span>
            {stats.pendingOrders > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  tab === 'store'
                    ? 'bg-white/25 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {stats.pendingOrders}
              </span>
            )}
          </button>
        </div>

        {(tab === 'users' || tab === 'channels') && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                tab === 'channels'
                  ? 'Поиск канала или @ссылки...'
                  : 'Поиск пользователя...'
              }
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 text-xs sm:text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
            />
          </div>
        )}
      </div>

      {/* Содержимое вкладок */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-12 flex items-center justify-center gap-2 text-sm text-neutral-400 dark:text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span>Загружаем данные...</span>
        </div>
      ) : tab === 'users' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {users.length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-500 dark:text-slate-400">
              Пользователи не найдены
            </p>
          ) : (
            users.map((person) => {
              const isSelf = person.id === user?.id;
              return (
                <div
                  key={person.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(person.id)}
                      className="cursor-pointer shrink-0"
                    >
                      <Avatar
                        src={person.avatar_url}
                        name={person.full_name}
                        username={person.username}
                        frame={person.active_frame}
                        size="md"
                      />
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(person.id)}
                          className="text-sm font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 truncate cursor-pointer"
                        >
                          {person.full_name}
                        </button>
                        {person.is_verified && <VerifiedBadge size="xs" />}
                        {person.supporter_badge && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                            Меценат
                          </span>
                        )}
                        {person.username && (
                          <span className="text-xs font-mono text-neutral-400 dark:text-slate-500 truncate">
                            @{person.username}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            person.role === 'admin'
                              ? 'text-[#FF5238] dark:text-blue-400'
                              : 'text-neutral-500 dark:text-slate-400'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {person.role === 'admin' ? 'Администратор' : 'Участник'}
                        </span>

                        <span className="text-neutral-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>

                        {person.is_banned ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                            <Ban className="w-3.5 h-3.5" />
                            Заблокирован
                            {person.ban_reason ? ` (${person.ban_reason})` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Активен
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-12 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => handleToggleUserVerified(person)}
                      disabled={busyId === `verify-${person.id}`}
                      className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                        person.is_verified
                          ? 'bg-sky-50 dark:bg-blue-500/15 text-sky-700 dark:text-blue-300 border border-sky-200 dark:border-blue-500/30'
                          : 'border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>{person.is_verified ? 'Снять галочку' : 'Верифицировать'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenProfile(person.id)}
                      aria-label="Открыть профиль"
                      className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-300 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Профиль</span>
                    </button>

                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          onClick={() => setRoleTarget(person)}
                          disabled={busyId === person.id}
                          className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {person.role === 'admin' ? (
                            <>
                              <ShieldOff className="w-3.5 h-3.5" />
                              <span>Снять админа</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 text-[#FF5238] dark:text-blue-400" />
                              <span>Сделать админом</span>
                            </>
                          )}
                        </button>

                        {person.is_banned ? (
                          <button
                            type="button"
                            onClick={() => handleUnban(person)}
                            disabled={busyId === person.id}
                            className="h-9 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {busyId === person.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                            <span>Разблокировать</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setBanTarget(person);
                              setBanReason('');
                            }}
                            className="h-9 px-3 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Заблокировать</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === 'channels' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {channels.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Megaphone className="w-7 h-7 text-neutral-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-[#141416] dark:text-slate-200">
                Каналы не найдены
              </p>
              <p className="text-xs text-neutral-500 dark:text-slate-400">
                Попробуйте изменить поисковый запрос или создайте первый канал.
              </p>
            </div>
          ) : (
            channels.map((ch) => (
              <div
                key={ch.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-neutral-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <Avatar
                    src={ch.avatar_url}
                    name={ch.title}
                    username={ch.handle}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[#141416] dark:text-slate-100 truncate">
                        {ch.title}
                      </span>
                      {ch.is_verified && (
                        <span
                          title="Верифицированный канал"
                          className="inline-flex items-center text-sky-500 dark:text-blue-400 shrink-0"
                        >
                          <BadgeCheck className="w-4 h-4" />
                        </span>
                      )}
                      <span className="text-xs font-mono text-neutral-400 dark:text-slate-500">
                        @{ch.handle}
                      </span>
                    </div>

                    {ch.description && (
                      <p className="mt-0.5 text-xs text-neutral-600 dark:text-slate-300 line-clamp-1">
                        {ch.description}
                      </p>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-neutral-500 dark:text-slate-400">
                      <span>{formatSubscribersCount(ch.subscribers_count)}</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onOpenProfile(ch.owner.id)}
                        className="hover:text-[#FF5238] dark:hover:text-blue-400 cursor-pointer"
                      >
                        Автор: {ch.owner.full_name}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ch.allow_comments ? 'Комментарии вкл.' : 'Комментарии выкл.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-12 lg:pl-0">
                  {onOpenChannel && (
                    <button
                      type="button"
                      onClick={() => onOpenChannel(ch.handle)}
                      className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Открыть</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === ch.id}
                    onClick={() => handleQuickToggleVerify(ch)}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      ch.is_verified
                        ? 'bg-sky-50 dark:bg-blue-500/15 text-sky-700 dark:text-blue-300 border border-sky-200 dark:border-blue-500/30'
                        : 'border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>{ch.is_verified ? 'Снять галочку' : 'Верифицировать'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === ch.id}
                    onClick={() => handleQuickToggleComments(ch)}
                    className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{ch.allow_comments ? 'Выкл. комм.' : 'Вкл. комм.'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditChannel(ch)}
                    className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 text-xs font-medium text-neutral-700 dark:text-slate-200 hover:bg-neutral-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Изменить</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChannelToDelete(ch)}
                    className="h-9 px-3 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'store' ? (
        <div className="space-y-6">
          {/* Блок 1: Настройка СБП (Газпромбанк, Т-Банк, Сбербанк) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Landmark className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100">
                  Оплата по СБП (Газпромбанк, Т-Банк, Сбербанк)
                </h2>
                <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Укажите номер телефона и имя получателя для каждого банка. Переводы пользователей по СБП будут поступать напрямую вам в рублях.
                </p>
              </div>
            </div>

            {sbpBanks.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
                Таблица СБП ещё не инициализирована. Выполните SQL-миграцию{' '}
                <span className="font-mono font-semibold">
                  supabase/migration_v7_reels_voice_sbp_themes.sql
                </span>{' '}
                в Supabase SQL Editor и обновите страницу.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {sbpBanks.map((bank) => {
                  const draft = sbpDrafts[bank.bank_id] || {
                    phone: bank.phone,
                    recipient_name: bank.recipient_name,
                    is_enabled: bank.is_enabled,
                  };
                  const dirty =
                    draft.phone !== bank.phone ||
                    draft.recipient_name !== bank.recipient_name ||
                    draft.is_enabled !== bank.is_enabled;
                  const saving = savingBank === bank.bank_id;

                  return (
                    <div
                      key={bank.bank_id}
                      className="p-3.5 rounded-xl border border-neutral-200/80 dark:border-slate-800 bg-[#F9F9FB] dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#141416] dark:text-slate-100">
                          {bank.bank_name}
                        </p>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.is_enabled}
                            onChange={(e) =>
                              setSbpDrafts((prev) => ({
                                ...prev,
                                [bank.bank_id]: {
                                  ...draft,
                                  is_enabled: e.target.checked,
                                },
                              }))
                            }
                            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                          />
                          <span>Вкл.</span>
                        </label>
                      </div>

                      <input
                        type="text"
                        value={draft.phone}
                        onChange={(e) =>
                          setSbpDrafts((prev) => ({
                            ...prev,
                            [bank.bank_id]: {
                              ...draft,
                              phone: e.target.value,
                              is_enabled:
                                e.target.value.trim().length > 0
                                  ? draft.is_enabled || !bank.phone
                                  : false,
                            },
                          }))
                        }
                        placeholder="Телефон СБП (+7 999 ...)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 text-xs font-mono text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-emerald-500"
                      />

                      <input
                        type="text"
                        value={draft.recipient_name}
                        onChange={(e) =>
                          setSbpDrafts((prev) => ({
                            ...prev,
                            [bank.bank_id]: {
                              ...draft,
                              recipient_name: e.target.value,
                            },
                          }))
                        }
                        placeholder="Имя получателя (напр. Иван И.)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 text-xs text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-emerald-500"
                      />

                      <button
                        type="button"
                        disabled={saving || !dirty}
                        onClick={() => handleSaveSbpBank(bank)}
                        className="w-full h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>Сохранить {bank.bank_name}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Блок 2: Настройка своих криптокошельков */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100">
                  Криптокошельки (альтернативный способ оплаты)
                </h2>
                <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  При желании включите криптовалютные сети в дополнение к СБП.
                </p>
              </div>
            </div>

            {wallets.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
                Таблица криптокошельков ещё не инициализирована. Выполните SQL-миграцию{' '}
                <span className="font-mono font-semibold">
                  supabase/migration_v7_reels_voice_sbp_themes.sql
                </span>{' '}
                в Supabase SQL Editor и обновите страницу.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {wallets.map((wallet) => {
                  const draft = walletDrafts[wallet.network] || {
                    address: wallet.address,
                    is_enabled: wallet.is_enabled,
                  };
                  const dirty =
                    draft.address !== wallet.address ||
                    draft.is_enabled !== wallet.is_enabled;
                  const saving = savingWallet === wallet.network;

                  return (
                    <div
                      key={wallet.network}
                      className="p-3.5 rounded-xl border border-neutral-200/80 dark:border-slate-800 bg-[#F9F9FB] dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#141416] dark:text-slate-100">
                            {wallet.label}
                          </p>
                          <p className="text-[11px] font-mono text-neutral-400 dark:text-slate-500">
                            {wallet.network} · {wallet.symbol}
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.is_enabled}
                            onChange={(e) =>
                              setWalletDrafts((prev) => ({
                                ...prev,
                                [wallet.network]: {
                                  ...draft,
                                  is_enabled: e.target.checked,
                                },
                              }))
                            }
                            className="w-4 h-4 accent-[#FF5238] dark:accent-blue-500 rounded cursor-pointer"
                          />
                          <span>Включён</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={draft.address}
                          onChange={(e) =>
                            setWalletDrafts((prev) => ({
                              ...prev,
                              [wallet.network]: {
                                ...draft,
                                address: e.target.value,
                                is_enabled:
                                  e.target.value.trim().length > 0
                                    ? draft.is_enabled || !wallet.address
                                    : false,
                              },
                            }))
                          }
                          placeholder={`Введите адрес ${wallet.symbol}...`}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 text-xs font-mono text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                        />
                        <button
                          type="button"
                          disabled={saving || (!dirty && draft.address === wallet.address)}
                          onClick={() => handleSaveWallet(wallet)}
                          className="h-9 px-3 rounded-lg bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
                        >
                          {saving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>Сохранить</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Блок 3: Проверка платежей (СБП и Крипто) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100">
                  Заявки на подтверждение оплаты
                </h2>
                <p className="text-xs text-neutral-500 dark:text-slate-400">
                  Проверьте поступление средств по СБП или TX Hash и подтвердите — оформление, стикеры или верификация выдадутся автоматически
                </p>
              </div>
              <span className="text-xs font-semibold text-neutral-500 dark:text-slate-400 tabular-nums">
                Всего: {orders.length}
              </span>
            </div>

            {orders.length === 0 ? (
              <p className="p-8 text-center text-sm text-neutral-500 dark:text-slate-400">
                Покупок и донатов пока нет
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-slate-800">
                {orders.map((order) => {
                  const isPending =
                    order.status === 'pending_review' ||
                    order.status === 'awaiting_payment';
                  const reviewing = reviewingOrderId === order.id;

                  return (
                    <div key={order.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            src={order.buyer?.avatar_url}
                            name={order.buyer?.full_name || 'Пользователь'}
                            username={order.buyer?.username}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenProfile(order.user_id)}
                                className="text-sm font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 cursor-pointer"
                              >
                                {order.buyer?.full_name || 'Пользователь'}
                              </button>
                              <span className="text-xs font-mono text-neutral-400">
                                {order.order_code}
                              </span>
                              <span className="text-xs text-neutral-400">
                                · {formatRelativeTime(order.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-neutral-600 dark:text-slate-300 mt-0.5">
                              <strong>{order.item_title}</strong> —{' '}
                              <span className="font-mono font-semibold text-[#141416] dark:text-white">
                                {order.amount_rub
                                  ? `${Math.round(order.amount_rub)} ₽ (${order.network})`
                                  : `$${order.amount_usd.toFixed(2)} (${order.crypto_amount} ${order.network})`}
                              </span>
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                            order.status === 'approved'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : order.status === 'rejected'
                                ? 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                                : order.status === 'pending_review'
                                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-400'
                          }`}
                        >
                          {order.status === 'approved' && (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Подтверждён
                            </>
                          )}
                          {order.status === 'rejected' && (
                            <>
                              <XCircle className="w-3.5 h-3.5" /> Отклонён
                            </>
                          )}
                          {order.status === 'pending_review' && (
                            <>
                              <Clock className="w-3.5 h-3.5" /> Ждёт проверки
                            </>
                          )}
                          {order.status === 'awaiting_payment' && (
                            <>
                              <Clock className="w-3.5 h-3.5" /> Ожидает TX Hash
                            </>
                          )}
                        </span>
                      </div>

                      {order.note && (
                        <p className="text-xs text-neutral-600 dark:text-slate-300 bg-neutral-50 dark:bg-slate-800/50 rounded-xl px-3 py-2">
                          Сообщение: «{order.note}»
                        </p>
                      )}

                      {order.tx_hash && (
                        <div className="flex items-center justify-between gap-2 bg-[#F6F6F8] dark:bg-slate-800/80 rounded-xl px-3 py-2">
                          <span className="text-xs font-mono text-neutral-700 dark:text-slate-200 truncate">
                            TX: {order.tx_hash}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTx(order.id, order.tx_hash!)}
                            className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedTxId === order.id ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Копировать</span>
                          </button>
                        </div>
                      )}

                      {isPending && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={orderReviewComments[order.id] || ''}
                            onChange={(e) =>
                              setOrderReviewComments((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="Комментарий покупателю (необязательно)..."
                            className="flex-1 h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-xs text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={reviewing}
                              onClick={() => handleReviewOrder(order, true)}
                              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {reviewing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>Подтвердить оплату</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewing}
                              onClick={() => handleReviewOrder(order, false)}
                              className="h-9 px-3 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Отклонить</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 divide-y divide-neutral-100 dark:divide-slate-800 overflow-hidden">
          {posts.length === 0 ? (
            <p className="p-8 text-center text-sm text-neutral-500 dark:text-slate-400">
              Публикаций пока нет
            </p>
          ) : (
            posts.map((post) => (
              <div
                key={post.id}
                className="p-4 flex items-start justify-between gap-4 hover:bg-neutral-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(post.author.id)}
                      className="font-bold text-[#141416] dark:text-slate-100 hover:text-[#FF5238] dark:hover:text-blue-400 cursor-pointer"
                    >
                      {post.author.full_name}
                    </button>
                    {post.author.username && (
                      <span className="font-mono text-neutral-400 dark:text-slate-500">
                        @{post.author.username}
                      </span>
                    )}
                    <span className="text-neutral-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-neutral-400 dark:text-slate-500">
                      {formatRelativeTime(post.created_at)}
                    </span>
                  </div>

                  <p className="text-sm text-neutral-700 dark:text-slate-300 line-clamp-2 break-words">
                    {post.content ||
                      (post.repost_of_id
                        ? 'Репост публикации'
                        : post.audio_title
                          ? `MP3: ${post.audio_title}`
                          : 'Медиа-публикация')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPostToDelete(post)}
                  aria-label="Удалить публикацию"
                  className="h-9 px-3 rounded-xl bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Удалить</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Модалка редактирования канала администратором */}
      {channelToEdit && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setChannelToEdit(null)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
                Редактирование канала @{channelToEdit.handle}
              </h2>
              <button
                type="button"
                onClick={() => setChannelToEdit(null)}
                className="w-9 h-9 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1">
                  Название канала
                </label>
                <input
                  type="text"
                  value={editChannelTitle}
                  onChange={(e) => setEditChannelTitle(e.target.value)}
                  maxLength={80}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1">
                  Описание
                </label>
                <textarea
                  value={editChannelDesc}
                  onChange={(e) => setEditChannelDesc(e.target.value)}
                  rows={3}
                  maxLength={400}
                  className="w-full p-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 resize-none focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[#F6F6F8] dark:bg-slate-800/70 cursor-pointer">
                <span className="text-xs font-semibold text-[#141416] dark:text-slate-200">
                  Разрешить комментарии в канале
                </span>
                <input
                  type="checkbox"
                  checked={editChannelComments}
                  onChange={(e) => setEditChannelComments(e.target.checked)}
                  className="w-4 h-4 accent-[#FF5238] dark:accent-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-sky-50/70 dark:bg-blue-950/30 border border-sky-200/70 dark:border-blue-800/40 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-sky-800 dark:text-blue-200">
                  <BadgeCheck className="w-4 h-4 text-sky-500 dark:text-blue-400" />
                  Верифицированный канал (синяя галочка)
                </span>
                <input
                  type="checkbox"
                  checked={editChannelVerified}
                  onChange={(e) => setEditChannelVerified(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onClick={() => setChannelToEdit(null)}
                disabled={savingChannel}
                className="h-10 px-4 rounded-xl text-xs font-medium text-neutral-700 dark:text-slate-200 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleSaveChannelEdit}
                disabled={savingChannel}
                className="h-10 px-4 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingChannel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модалка блокировки пользователя с указанием причины */}
      {banTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setBanTarget(null)}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#141416] dark:text-slate-100">
                Заблокировать пользователя
              </h2>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="w-9 h-9 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-600 dark:text-slate-400">
              Участник <strong className="text-[#141416] dark:text-slate-100">{banTarget.full_name}</strong> не сможет создавать посты, комментарии и отправлять сообщения.
            </p>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-slate-300 mb-1.5">
                Причина блокировки (видна пользователю)
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                rows={3}
                maxLength={250}
                placeholder="Например: нарушение правил сообщества или спам..."
                className="w-full p-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 resize-none focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                disabled={banning}
                className="h-10 px-4 rounded-xl text-xs font-medium text-neutral-700 dark:text-slate-200 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmBan}
                disabled={banning}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {banning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Заблокировать
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(roleTarget)}
        title={
          roleTarget?.role === 'admin'
            ? `Снять права администратора с ${roleTarget.full_name}?`
            : `Назначить ${roleTarget?.full_name} администратором?`
        }
        description="Администраторы могут блокировать пользователей, управлять каналами и подтверждать крипто-оплату."
        confirmLabel="Подтвердить"
        danger={roleTarget?.role === 'admin'}
        loading={Boolean(busyId)}
        onConfirm={handleConfirmRoleToggle}
        onCancel={() => setRoleTarget(null)}
      />

      <ConfirmModal
        open={Boolean(postToDelete)}
        title="Удалить публикацию?"
        description="Публикация, все её комментарии и лайки будут удалены безвозвратно."
        confirmLabel="Удалить"
        loading={deletingPost}
        onConfirm={handleConfirmDeletePost}
        onCancel={() => setPostToDelete(null)}
      />

      <ConfirmModal
        open={Boolean(channelToDelete)}
        title={`Удалить канал «${channelToDelete?.title}»?`}
        description="Канал, все его посты, реакции, комментарии и подписки будут удалены безвозвратно."
        confirmLabel="Удалить канал"
        loading={deletingChannel}
        onConfirm={handleConfirmDeleteChannel}
        onCancel={() => setChannelToDelete(null)}
      />
    </div>
  );
}
