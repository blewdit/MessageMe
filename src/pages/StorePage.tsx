import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Gem,
  HeartHandshake,
  Loader2,
  Send,
  Shield,
  Sparkles,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  buildWalletPaymentUri,
  createStoreOrder,
  equipAvatarFrame,
  FALLBACK_USD_RATES,
  fetchCryptoWallets,
  fetchLiveCryptoUsdRates,
  fetchMyPerks,
  fetchMyStoreOrders,
  formatCryptoAmount,
  STORE_ITEMS,
  submitOrderTxHash,
} from '../services/storeService';
import type {
  AvatarFrameId,
  CryptoWallet,
  StoreItem,
  StoreOrder,
  UserPerk,
} from '../types';
import { Avatar } from '../components/Avatar';
import { formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';

interface StorePageProps {
  onOpenAdmin?: () => void;
}

const FRAME_LABELS: Array<{ id: AvatarFrameId; title: string }> = [
  { id: 'gold', title: 'Золото' },
  { id: 'neon', title: 'Неон' },
  { id: 'emerald', title: 'Изумруд' },
  { id: 'fire', title: 'Феникс' },
];

export function StorePage({ onOpenAdmin }: StorePageProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id ?? null;

  const [wallets, setWallets] = useState<CryptoWallet[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [perks, setPerks] = useState<UserPerk[]>([]);
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_USD_RATES);
  const [loading, setLoading] = useState(true);

  const [donateUsd, setDonateUsd] = useState<string>('5');
  const [donateNote, setDonateNote] = useState('');

  // Модалка крипто-оплаты
  const [checkoutTarget, setCheckoutTarget] = useState<{
    itemId: string;
    title: string;
    priceUsd: number;
    note?: string;
  } | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<CryptoWallet | null>(null);
  const [activeOrder, setActiveOrder] = useState<StoreOrder | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [txHashInput, setTxHashInput] = useState('');
  const [submittingTx, setSubmittingTx] = useState(false);
  const [equippingFrame, setEquippingFrame] = useState<string | null>(null);

  const loadStoreData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [enabledWallets, myOrders, myPerks, liveRates] = await Promise.all([
        fetchCryptoWallets(true),
        fetchMyStoreOrders(userId),
        fetchMyPerks(userId),
        fetchLiveCryptoUsdRates(),
      ]);
      setWallets(enabledWallets);
      setOrders(myOrders);
      setPerks(myPerks);
      setRates(liveRates);
      if (enabledWallets.length > 0) {
        setSelectedWallet((prev) => prev || enabledWallets[0]);
      }
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    void loadStoreData();
  }, [loadStoreData]);

  // Живое обновление заказов при подтверждении админом
  useEffect(() => {
    const client = supabase;
    if (!client || !userId) return;

    const channel = client
      .channel(`store-orders-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'store_orders',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const updated = payload.new as StoreOrder;
          setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
          if (updated.status === 'approved') {
            showToast(`Оплата заказа ${updated.order_code} подтверждена! Бонус активирован.`, 'success');
            void refreshProfile();
            void fetchMyPerks(userId).then(setPerks).catch(() => {});
          } else if (updated.status === 'rejected') {
            showToast(`Заказ ${updated.order_code} отклонён`, 'error');
          }
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [userId, refreshProfile, showToast]);

  // Генерация QR-кода для выбранного кошелька / активного заказа
  useEffect(() => {
    const targetWallet =
      activeOrder
        ? wallets.find((w) => w.network === activeOrder.network) || {
            network: activeOrder.network as CryptoWallet['network'],
            label: activeOrder.network,
            symbol: activeOrder.network.startsWith('USDT') ? 'USDT' : activeOrder.network,
            address: activeOrder.wallet_address,
            is_enabled: true,
            updated_at: '',
          }
        : selectedWallet;

    if (!targetWallet || !targetWallet.address) {
      setQrDataUrl(null);
      return;
    }

    const amountStr = activeOrder
      ? activeOrder.crypto_amount
      : checkoutTarget
        ? formatCryptoAmount(checkoutTarget.priceUsd, targetWallet.symbol, rates)
        : '0';
    const orderCode = activeOrder ? activeOrder.order_code : 'MessageMe';
    const payload =
      buildWalletPaymentUri(targetWallet, amountStr, orderCode) || targetWallet.address;

    QRCode.toDataURL(payload, { width: 200, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [activeOrder, selectedWallet, checkoutTarget, wallets, rates]);

  const hasActivePro = useMemo(() => {
    if (!profile?.is_pro) return false;
    if (!profile.pro_until) return true;
    return new Date(profile.pro_until).getTime() > Date.now();
  }, [profile]);

  const ownedPerkSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of perks) {
      if (!p.expires_at || new Date(p.expires_at).getTime() > Date.now()) {
        set.add(p.perk_id);
      }
    }
    return set;
  }, [perks]);

  const canUseFrame = (frameId: AvatarFrameId): boolean => {
    if (profile?.role === 'admin' || hasActivePro) return true;
    return ownedPerkSet.has(`frame_${frameId}`);
  };

  const openItemCheckout = (item: StoreItem) => {
    setActiveOrder(null);
    setTxHashInput('');
    setCheckoutTarget({
      itemId: item.id,
      title: item.title,
      priceUsd: item.priceUsd,
    });
    if (wallets.length > 0 && !selectedWallet) {
      setSelectedWallet(wallets[0]);
    }
  };

  const openCustomDonateCheckout = () => {
    const num = Number(donateUsd.replace(',', '.'));
    if (!Number.isFinite(num) || num < 1 || num > 10000) {
      showToast('Укажите сумму доната от $1 до $10 000', 'error');
      return;
    }
    setActiveOrder(null);
    setTxHashInput('');
    setCheckoutTarget({
      itemId: 'donate_support',
      title: `Донат на развитие проекта ($${num.toFixed(2)})`,
      priceUsd: num,
      note: donateNote.trim(),
    });
    if (wallets.length > 0 && !selectedWallet) {
      setSelectedWallet(wallets[0]);
    }
  };

  const handleCreateOrder = async () => {
    if (!userId || !checkoutTarget || !selectedWallet || creatingOrder) return;
    setCreatingOrder(true);
    try {
      const cryptoAmount = formatCryptoAmount(
        checkoutTarget.priceUsd,
        selectedWallet.symbol,
        rates
      );
      const created = await createStoreOrder({
        userId,
        itemId: checkoutTarget.itemId,
        itemTitle: checkoutTarget.title,
        wallet: selectedWallet,
        amountUsd: checkoutTarget.priceUsd,
        cryptoAmount,
        note: checkoutTarget.note,
      });
      setActiveOrder(created);
      setOrders((prev) => [created, ...prev]);
      showToast(`Счёт ${created.order_code} сформирован`, 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleSubmitTx = async () => {
    if (!userId || !activeOrder || submittingTx) return;
    setSubmittingTx(true);
    try {
      const updated = await submitOrderTxHash({
        orderId: activeOrder.id,
        userId,
        txHash: txHashInput,
      });
      setActiveOrder(updated);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast('Транзакция отправлена на проверку владельцу!', 'success');
      setCheckoutTarget(null);
      setActiveOrder(null);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleEquipFrame = async (frame: AvatarFrameId | null) => {
    if (equippingFrame !== null) return;
    const key = frame ?? 'none';
    setEquippingFrame(key);
    try {
      await equipAvatarFrame(frame);
      await refreshProfile();
      showToast(frame ? 'Рамка аватара применена' : 'Рамка снята', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setEquippingFrame(null);
    }
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast(`${label} скопирован`, 'success');
    } catch {
      showToast('Не удалось скопировать', 'error');
    }
  };

  const proItems = STORE_ITEMS.filter((i) => i.category === 'pro');
  const frameItems = STORE_ITEMS.filter((i) => i.category === 'frame');

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-6">
      {/* Шапка */}
      <div className="rounded-3xl bg-gradient-to-br from-[#FF5238] via-[#FF6F36] to-[#FF9248] dark:from-blue-700 dark:via-blue-600 dark:to-indigo-700 text-white p-5 sm:p-7 shadow-lg relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/18 text-xs font-bold">
              <Gem className="w-3.5 h-3.5" />
              <span>MessageMe Plus · Крипто-донат</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">Донат и Магазин</h1>
            <p className="text-xs sm:text-sm text-white/90 max-w-xl leading-relaxed">
              Оформите статус PRO, откройте светящиеся рамки для аватара или поддержите развитие MessageMe прямым переводом на криптокошелёк автора без комиссий.
            </p>
          </div>

          {profile && (
            <div className="flex items-center gap-3 bg-black/20 backdrop-blur-md rounded-2xl p-3.5 border border-white/15 shrink-0">
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name}
                username={profile.username}
                size="md"
                frame={profile.active_frame}
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold">{profile.full_name}</span>
                  {hasActivePro && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                      PRO
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/80">
                  {hasActivePro
                    ? profile.pro_until
                      ? `PRO до ${new Date(profile.pro_until).toLocaleDateString('ru-RU')}`
                      : 'PRO навсегда'
                    : 'Базовый аккаунт'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Предупреждение, если кошельки ещё не настроены */}
      {!loading && wallets.length === 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div>
              <p className="font-bold">Криптокошельки для приёма оплаты пока не указаны</p>
              <p className="text-xs opacity-90 mt-0.5">
                Владелец платформы ещё не добавил адреса кошельков (TON / USDT / ETH / BTC).
              </p>
            </div>
          </div>
          {profile?.role === 'admin' && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Настроить кошелёк в Админке</span>
            </button>
          )}
        </div>
      )}

      {/* Ваши рамки (переключение в 1 клик) */}
      {profile && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                Мои рамки аватара
              </h2>
              <p className="text-xs text-neutral-500 dark:text-slate-400">
                Переключайте купленные рамки (или все сразу при активном PRO)
              </p>
            </div>
            {profile.active_frame && (
              <button
                type="button"
                disabled={equippingFrame !== null}
                onClick={() => void handleEquipFrame(null)}
                className="h-8 px-3 rounded-lg bg-neutral-100 dark:bg-slate-800 text-xs font-semibold text-neutral-600 dark:text-slate-300 hover:opacity-85 cursor-pointer"
              >
                Снять рамку
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {FRAME_LABELS.map((f) => {
              const unlocked = canUseFrame(f.id);
              const equipped = profile.active_frame === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  disabled={!unlocked || equippingFrame !== null}
                  onClick={() => void handleEquipFrame(equipped ? null : f.id)}
                  className={`p-3 rounded-xl border flex items-center gap-3 text-left transition-all ${
                    equipped
                      ? 'border-[#FF5238] dark:border-blue-500 bg-[#FFF2EF]/60 dark:bg-blue-950/50 cursor-pointer'
                      : unlocked
                        ? 'border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800 cursor-pointer'
                        : 'border-neutral-100 dark:border-slate-800 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <Avatar
                    src={profile.avatar_url}
                    name={profile.full_name}
                    username={profile.username}
                    size="sm"
                    frame={f.id}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#141416] dark:text-slate-100 truncate">
                      {f.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                      {equipped ? 'Надета' : unlocked ? 'Доступна' : 'Закрыта'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Подписки PRO */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100 flex items-center gap-2">
          <Crown className="w-4 h-4 text-amber-500" />
          <span>Статус MessageMe PRO</span>
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          {proItems.map((item) => (
            <motion.div
              key={item.id}
              whileHover={{ y: -2 }}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[#141416] dark:text-slate-100">
                      {item.title}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                  {item.badgeText && (
                    <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-bold shrink-0">
                      {item.badgeText}
                    </span>
                  )}
                </div>

                <ul className="space-y-1.5">
                  {item.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2 text-xs text-neutral-600 dark:text-slate-300"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xl font-black text-[#141416] dark:text-slate-100 tabular-nums">
                    ${item.priceUsd.toFixed(2)}
                  </span>
                  <span className="block text-[11px] text-neutral-400 dark:text-slate-500">
                    оплата криптовалютой
                  </span>
                </div>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => openItemCheckout(item)}
                  className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Купить</span>
                </motion.button>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Рамки аватара */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
          <span>Светящиеся рамки аватара</span>
        </h2>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {frameItems.map((item) => {
            const owned = item.framePreview ? canUseFrame(item.framePreview) : false;
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3 text-center pt-1">
                  <div className="flex justify-center">
                    <Avatar
                      src={profile?.avatar_url}
                      name={profile?.full_name}
                      username={profile?.username}
                      size="lg"
                      frame={item.framePreview}
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#141416] dark:text-slate-100">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#141416] dark:text-slate-100 tabular-nums">
                    ${item.priceUsd.toFixed(2)}
                  </span>
                  {owned ? (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Открыта
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openItemCheckout(item)}
                      className="h-8 px-3 rounded-lg bg-[#FFF2EF] hover:bg-[#FF5238] text-[#FF5238] hover:text-white dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-600 dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Купить
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Прямой крипто-донат на любую сумму */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100">
              Поддержать проект донатом
            </h2>
            <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
              Средства поступают напрямую на криптокошелёк создателя MessageMe. После подтверждения вы получите значок «Меценат».
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['2', '5', '10', '25', '50'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDonateUsd(preset)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                donateUsd === preset
                  ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                  : 'bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700'
              }`}
            >
              ${preset}
            </button>
          ))}
          <div className="relative w-32">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
              $
            </span>
            <input
              type="number"
              min={1}
              max={10000}
              step="0.5"
              value={donateUsd}
              onChange={(e) => setDonateUsd(e.target.value)}
              aria-label="Сумма доната в USD"
              className="w-full h-9 pl-6 pr-3 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-xs font-bold text-[#141416] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={donateNote}
            onChange={(e) => setDonateNote(e.target.value)}
            maxLength={300}
            placeholder="Комментарий или пожелание автору (необязательно)..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-xs sm:text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25"
          />
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={openCustomDonateCheckout}
            className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Wallet className="w-4 h-4" />
            <span>Отправить донат</span>
          </motion.button>
        </div>
      </section>

      {/* История покупок пользователя */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-3">
        <h2 className="text-sm font-bold text-[#141416] dark:text-slate-100">
          Мои крипто-покупки и донаты ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-slate-400 py-4 text-center">
            У вас пока нет оформленных покупок или донатов.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-slate-800">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#FF5238] dark:text-blue-400">
                      {ord.order_code}
                    </span>
                    <span className="text-sm font-bold text-[#141416] dark:text-slate-100">
                      {ord.item_title}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-slate-400 tabular-nums">
                    {ord.crypto_amount} ({ord.network}) · ${Number(ord.amount_usd).toFixed(2)} ·{' '}
                    {formatRelativeTime(ord.created_at)}
                  </p>
                  {ord.admin_comment && (
                    <p className="text-xs text-neutral-600 dark:text-slate-300">
                      Комментарий: {ord.admin_comment}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {ord.status === 'awaiting_payment' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutTarget({
                          itemId: ord.item_id,
                          title: ord.item_title,
                          priceUsd: Number(ord.amount_usd),
                          note: ord.note,
                        });
                        setActiveOrder(ord);
                        setTxHashInput(ord.tx_hash || '');
                      }}
                      className="h-8 px-3 rounded-lg bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 text-xs font-semibold cursor-pointer"
                    >
                      Указать TX Hash
                    </button>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                      ord.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : ord.status === 'rejected'
                          ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                          : ord.status === 'pending_review'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300'
                    }`}
                  >
                    {ord.status === 'approved' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Одобрено
                      </>
                    ) : ord.status === 'rejected' ? (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        Отклонено
                      </>
                    ) : ord.status === 'pending_review' ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        На проверке
                      </>
                    ) : (
                      'Ждёт оплаты'
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Модалка крипто-оплаты */}
      {checkoutTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => {
              if (!creatingOrder && !submittingTx) {
                setCheckoutTarget(null);
                setActiveOrder(null);
              }
            }}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col">
            <div className="px-5 py-4 border-b border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100 truncate">
                  Оплата криптовалютой
                </h2>
                <p className="text-xs text-neutral-500 dark:text-slate-400 truncate">
                  {checkoutTarget.title} · ${checkoutTarget.priceUsd.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCheckoutTarget(null);
                  setActiveOrder(null);
                }}
                className="w-9 h-9 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto thin-scrollbar space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {wallets.length === 0 && !activeOrder ? (
                <div className="py-6 text-center space-y-3">
                  <Wallet className="w-10 h-10 text-amber-500 mx-auto" />
                  <p className="text-sm font-bold text-[#141416] dark:text-slate-100">
                    Криптокошельки ещё не подключены
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-slate-400">
                    Администратор должен добавить адрес своего криптокошелька (TON, USDT, ETH, BTC или SOL) в Админ-панели → Донаты и кошелёк.
                  </p>
                </div>
              ) : !activeOrder ? (
                <>
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-neutral-700 dark:text-slate-300">
                      1. Выберите сеть и валюту перевода
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {wallets.map((w) => {
                        const active = selectedWallet?.network === w.network;
                        const est = formatCryptoAmount(checkoutTarget.priceUsd, w.symbol, rates);
                        return (
                          <button
                            key={w.network}
                            type="button"
                            onClick={() => setSelectedWallet(w)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-[#FF5238] dark:border-blue-500 bg-[#FFF2EF]/60 dark:bg-blue-950/40 ring-2 ring-[#FF5238]/15 dark:ring-blue-500/20'
                                : 'border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#141416] dark:text-slate-100">
                              {w.label}
                            </p>
                            <p className="text-xs font-mono font-semibold text-[#FF5238] dark:text-blue-400 mt-1 tabular-nums">
                              ≈ {est} {w.symbol}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!selectedWallet || creatingOrder}
                    onClick={() => void handleCreateOrder()}
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {creatingOrder && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Перейти к реквизитам перевода</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#F6F6F8] dark:bg-slate-800/80 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-neutral-500 dark:text-slate-400">Номер счёта:</span>
                      <span className="font-mono font-bold text-[#141416] dark:text-slate-100">
                        {activeOrder.order_code}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-neutral-500 dark:text-slate-400">
                        Сумма к отправке:
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(activeOrder.crypto_amount, 'Сумма')}
                        className="inline-flex items-center gap-1.5 text-sm font-mono font-extrabold text-[#FF5238] dark:text-blue-400 cursor-pointer"
                      >
                        <span>
                          {activeOrder.crypto_amount}{' '}
                          {activeOrder.network.startsWith('USDT') ? 'USDT' : activeOrder.network}
                        </span>
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <span className="block text-xs text-neutral-500 dark:text-slate-400">
                        Адрес кошелька получателя ({activeOrder.network}):
                      </span>
                      <div className="flex items-center gap-2 bg-white dark:bg-slate-900 rounded-xl border border-neutral-200 dark:border-slate-700 px-3 py-2">
                        <code className="text-[11px] font-mono text-[#141416] dark:text-slate-100 break-all flex-1">
                          {activeOrder.wallet_address}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyText(activeOrder.wallet_address, 'Адрес кошелька')}
                          aria-label="Скопировать адрес"
                          className="w-8 h-8 rounded-lg hover:bg-neutral-100 dark:hover:bg-slate-800 text-neutral-500 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {qrDataUrl && (
                      <div className="flex flex-col items-center pt-1 gap-2">
                        <div className="p-2 bg-white rounded-2xl border border-neutral-200 shadow-2xs">
                          <img
                            src={qrDataUrl}
                            alt="QR-код кошелька"
                            className="w-36 h-36 rounded-lg"
                          />
                        </div>
                        {(() => {
                          const deep = buildWalletPaymentUri(
                            {
                              network: activeOrder.network as CryptoWallet['network'],
                              label: activeOrder.network,
                              symbol: activeOrder.network.startsWith('USDT')
                                ? 'USDT'
                                : activeOrder.network,
                              address: activeOrder.wallet_address,
                              is_enabled: true,
                              updated_at: '',
                            },
                            activeOrder.crypto_amount,
                            activeOrder.order_code
                          );
                          if (!deep) return null;
                          return (
                            <a
                              href={deep}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5238] dark:text-blue-400 hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Открыть в криптокошельке
                            </a>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-neutral-700 dark:text-slate-300">
                      После перевода вставьте TX Hash (хеш или ссылку на транзакцию)
                    </label>
                    <input
                      type="text"
                      value={txHashInput}
                      onChange={(e) => setTxHashInput(e.target.value)}
                      placeholder="Например: 8a9f2d... или ссылка на Tonviewer/Tronscan"
                      className="w-full h-11 px-3.5 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono text-[#141416] dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={submittingTx || txHashInput.trim().length < 6}
                    onClick={() => void handleSubmitTx()}
                    className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {submittingTx ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Я оплатил(а) — отправить на проверку</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
