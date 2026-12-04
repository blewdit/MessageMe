import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Gem,
  HeartHandshake,
  Landmark,
  Loader2,
  MessageSquare,
  Palette,
  Send,
  Shield,
  Sparkles,
  Sticker,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import {
  STORE_ITEMS,
  buildWalletPaymentUri,
  createSbpStoreOrder,
  createStoreOrder,
  equipUserCosmetic,
  fetchCryptoWallets,
  fetchLiveCryptoUsdRates,
  fetchMyPerks,
  fetchMyStoreOrders,
  fetchSbpBanks,
  formatCryptoAmount,
  submitOrderTxHash,
} from '../services/storeService';
import type {
  AvatarFrameId,
  ChatThemeId,
  CryptoWallet,
  SbpBankConfig,
  SbpBankId,
  StoreCategory,
  StoreItem,
  StoreOrder,
  UiThemeId,
  UserPerk,
} from '../types';
import { Avatar } from '../components/Avatar';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { formatRelativeTime } from '../utils/formatters';
import { translateError } from '../utils/errors';

interface StorePageProps {
  onOpenAdmin?: () => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | StoreCategory; label: string }> = [
  { id: 'all', label: 'Всё' },
  { id: 'verification', label: 'Верификация' },
  { id: 'chat_theme', label: 'Оформление чата' },
  { id: 'ui_theme', label: 'Интерфейс' },
  { id: 'stickers', label: 'Стикерпаки' },
  { id: 'frame', label: 'Рамки' },
];

function getBankAccent(bankId: SbpBankId) {
  switch (bankId) {
    case 'gazprom':
      return {
        bg: 'bg-blue-600',
        soft: 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300',
        short: 'ГПБ',
      };
    case 'tbank':
      return {
        bg: 'bg-amber-400 text-neutral-950',
        soft: 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300',
        short: 'Т-Банк',
      };
    case 'sber':
      return {
        bg: 'bg-emerald-600',
        soft: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
        short: 'Сбер',
      };
  }
}

export function StorePage({ onOpenAdmin }: StorePageProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { setUiTheme } = useTheme();
  const { showToast } = useToast();

  const [category, setCategory] = useState<'all' | StoreCategory>('all');
  const [sbpBanks, setSbpBanks] = useState<SbpBankConfig[]>([]);
  const [wallets, setWallets] = useState<CryptoWallet[]>([]);
  const [rates, setRates] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [perks, setPerks] = useState<UserPerk[]>([]);
  const [loading, setLoading] = useState(true);

  const [customRub, setCustomRub] = useState('250');
  const [customNote, setCustomNote] = useState('');

  // Модалка оплаты (СБП + Крипто)
  const [checkoutItem, setCheckoutItem] = useState<{
    itemId: string;
    title: string;
    priceRub: number;
    priceUsd: number;
    note?: string;
  } | null>(null);
  const [payMethod, setPayMethod] = useState<'sbp' | 'crypto'>('sbp');
  const [selectedBankId, setSelectedBankId] = useState<SbpBankId | ''>('');
  const [selectedNetwork, setSelectedNetwork] = useState<string>('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [activeOrder, setActiveOrder] = useState<StoreOrder | null>(null);
  const [receiptInput, setReceiptInput] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [equippingKey, setEquippingKey] = useState<string | null>(null);

  const userId = user?.id ?? null;
  const isAdmin = profile?.role === 'admin';

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [banksList, walletList, liveRates, myOrders, myPerks] = await Promise.all([
        fetchSbpBanks(true),
        fetchCryptoWallets(true),
        fetchLiveCryptoUsdRates(),
        fetchMyStoreOrders(userId),
        fetchMyPerks(userId),
      ]);
      setSbpBanks(banksList);
      setWallets(walletList);
      setRates(liveRates);
      setOrders(myOrders);
      setPerks(myPerks);

      if (banksList.length > 0 && !selectedBankId) {
        setSelectedBankId(banksList[0].bank_id);
      }
      if (walletList.length > 0 && !selectedNetwork) {
        setSelectedNetwork(walletList[0].network);
      }
      if (banksList.length === 0 && walletList.length > 0) {
        setPayMethod('crypto');
      }
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [userId, selectedBankId, selectedNetwork, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unlockedPerks = useMemo(() => {
    const set = new Set<string>();
    const now = Date.now();
    for (const p of perks) {
      if (!p.expires_at || new Date(p.expires_at).getTime() > now) {
        set.add(p.perk_id);
      }
    }
    if (profile?.is_verified) {
      set.add('verify_account');
    }
    if (isAdmin) {
      for (const item of STORE_ITEMS) {
        set.add(item.id);
      }
    }
    return set;
  }, [perks, profile?.is_verified, isAdmin]);

  const visibleItems = useMemo(() => {
    if (category === 'all') return STORE_ITEMS;
    return STORE_ITEMS.filter((item) => item.category === category);
  }, [category]);

  const selectedBank = useMemo(
    () => sbpBanks.find((b) => b.bank_id === selectedBankId) || sbpBanks[0] || null,
    [sbpBanks, selectedBankId]
  );

  const selectedWallet = useMemo(
    () => wallets.find((w) => w.network === selectedNetwork) || wallets[0] || null,
    [wallets, selectedNetwork]
  );

  const handleCopy = async (text: string, label: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      showToast(`${label} скопирован`, 'success');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast('Не удалось скопировать в буфер обмена', 'error');
    }
  };

  const openCheckout = (item: {
    itemId: string;
    title: string;
    priceRub: number;
    priceUsd: number;
    note?: string;
  }) => {
    setCheckoutItem(item);
    setActiveOrder(null);
    setReceiptInput('');
    if (sbpBanks.length > 0) {
      setPayMethod('sbp');
    } else if (wallets.length > 0) {
      setPayMethod('crypto');
    }
  };

  const handleCreateOrder = async () => {
    if (!userId || !checkoutItem || creatingOrder) return;
    setCreatingOrder(true);
    try {
      if (payMethod === 'sbp') {
        if (!selectedBank) {
          showToast('Реквизиты СБП ещё не настроены администратором', 'error');
          return;
        }
        const created = await createSbpStoreOrder({
          userId,
          itemId: checkoutItem.itemId,
          itemTitle: checkoutItem.title,
          bank: selectedBank,
          amountRub: checkoutItem.priceRub,
          note: checkoutItem.note,
        });
        setActiveOrder(created);
        setOrders((prev) => [created, ...prev]);
        showToast('Заявка СБП создана! Переведите сумму и подтвердите отправку.', 'success');
      } else {
        if (!selectedWallet) {
          showToast('Криптокошельки пока не настроены администратором', 'error');
          return;
        }
        const cryptoAmt = formatCryptoAmount(
          checkoutItem.priceUsd,
          selectedWallet.symbol,
          rates
        );
        const created = await createStoreOrder({
          userId,
          itemId: checkoutItem.itemId,
          itemTitle: checkoutItem.title,
          wallet: selectedWallet,
          amountUsd: checkoutItem.priceUsd,
          amountRub: checkoutItem.priceRub,
          cryptoAmount: cryptoAmt,
          note: checkoutItem.note,
        });
        setActiveOrder(created);
        setOrders((prev) => [created, ...prev]);
        showToast('Заявка создана! Переведите средства и укажите TX Hash.', 'success');
      }
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleSubmitProof = async () => {
    if (!userId || !activeOrder || submittingProof) return;
    setSubmittingProof(true);
    try {
      const updated = await submitOrderTxHash({
        orderId: activeOrder.id,
        userId,
        txHash: receiptInput,
        minLength: activeOrder.payment_method === 'sbp' ? 4 : 6,
      });
      setActiveOrder(updated);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast(
        'Заявка отправлена на проверку администратору! Оформление откроется сразу после подтверждения.',
        'success'
      );
      setCheckoutItem(null);
      setActiveOrder(null);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleEquipCosmetic = async (
    type: 'frame' | 'chat_theme' | 'ui_theme',
    value: AvatarFrameId | ChatThemeId | UiThemeId | null
  ) => {
    const key = `${type}-${value ?? 'none'}`;
    if (equippingKey) return;
    setEquippingKey(key);
    try {
      await equipUserCosmetic(type, value);
      if (type === 'ui_theme') {
        setUiTheme((value as UiThemeId | null) ?? null);
      }
      await refreshProfile();
      showToast(value ? 'Оформление применено!' : 'Стандартный стиль восстановлен', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setEquippingKey(null);
    }
  };

  const isEquipped = (item: StoreItem) => {
    if (item.category === 'frame' && item.framePreview) {
      return profile?.active_frame === item.framePreview;
    }
    if (item.category === 'chat_theme' && item.chatThemeId) {
      return profile?.chat_theme === item.chatThemeId;
    }
    if (item.category === 'ui_theme' && item.uiThemeId) {
      return profile?.ui_theme === item.uiThemeId;
    }
    return false;
  };

  const noPaymentMethods = sbpBanks.length === 0 && wallets.length === 0;

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-6">
      {/* Баннер магазина с СБП */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#141416] via-[#1E2436] to-[#0F172A] dark:from-[#0B152B] dark:via-[#111E3B] dark:to-[#070B14] text-white p-6 sm:p-8 border border-white/10 shadow-xl"
      >
        <div className="absolute -right-14 -top-14 w-64 h-64 rounded-full bg-[#FF5238]/20 dark:bg-blue-500/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-emerald-300">
              <Landmark className="w-3.5 h-3.5" />
              <span>Быстрая оплата по СБП · Газпромбанк · Т-Банк · Сбербанк</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Магазин оформления, стикеров и верификации
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Оформляйте уникальные фоны чатов, градиентный интерфейс, авторские стикерпаки,
              рамки аватара и официальную синюю галочку. Оплата напрямую через СБП без комиссий.
            </p>
          </div>

          {/* Предпросмотр текущего профиля */}
          {profile && (
            <div className="shrink-0 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex items-center gap-3.5">
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name}
                username={profile.username}
                frame={profile.active_frame}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold truncate max-w-[140px]">
                    {profile.full_name}
                  </span>
                  {profile.is_verified && <VerifiedBadge size="sm" />}
                </div>
                <p className="text-xs font-mono text-slate-300 truncate">@{profile.username}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {profile.is_verified ? (
                    <span className="text-[11px] font-semibold text-sky-300">
                      Профиль верифицирован
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-300">Базовый профиль</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Подключённые банки СБП */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Доступные банки СБП:</span>
            {sbpBanks.length > 0 ? (
              sbpBanks.map((bank) => (
                <span
                  key={bank.bank_id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-semibold text-white"
                >
                  <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                  {bank.bank_name}
                </span>
              ))
            ) : (
              <span className="text-xs text-amber-300">
                Реквизиты СБП ещё настраиваются администратором
              </span>
            )}
          </div>

          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Настроить СБП в Админке</span>
            </button>
          )}
        </div>
      </motion.div>

      {/* Фильтр по категориям */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {CATEGORY_TABS.map((t) => {
          const active = category === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`relative px-3.5 h-10 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'text-white'
                  : 'bg-white dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 text-neutral-600 dark:text-slate-300 hover:text-[#141416] dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="store-cat-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-[#FF5238] dark:bg-blue-600"
                />
              )}
              <span className="relative z-10">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Сетка товаров */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-12 flex items-center justify-center gap-2 text-sm text-neutral-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span>Загружаем каталог...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleItems.map((item) => {
            const owned = unlockedPerks.has(item.id);
            const equipped = isEquipped(item);

            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow"
              >
                <div>
                  {item.badgeText && (
                    <span className="absolute top-4 right-4 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-300">
                      {item.badgeText}
                    </span>
                  )}

                  {/* Визуальный превью-блок */}
                  <div className="flex items-center gap-3 mb-3.5 pr-16">
                    {item.category === 'frame' && item.framePreview && profile ? (
                      <Avatar
                        src={profile.avatar_url}
                        name={profile.full_name}
                        username={profile.username}
                        frame={item.framePreview}
                        size="md"
                      />
                    ) : (
                      <div
                        className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${
                          item.previewGradient || 'from-[#FF5238] to-amber-500'
                        } text-white flex items-center justify-center shadow-sm shrink-0`}
                      >
                        {item.category === 'verification' && <BadgeCheck className="w-6 h-6" />}
                        {item.category === 'chat_theme' && <MessageSquare className="w-5 h-5" />}
                        {item.category === 'ui_theme' && <Palette className="w-5 h-5" />}
                        {item.category === 'stickers' && <Sticker className="w-5 h-5" />}
                      </div>
                    )}

                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#141416] dark:text-slate-100 leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-base font-extrabold text-[#FF5238] dark:text-blue-400 tabular-nums mt-0.5">
                        {item.priceRub} ₽
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-neutral-500 dark:text-slate-400 leading-relaxed mb-3">
                    {item.subtitle}
                  </p>

                  <ul className="space-y-1.5">
                    {item.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-neutral-700 dark:text-slate-300"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-1">
                  {owned ? (
                    item.category === 'frame' ||
                    item.category === 'chat_theme' ||
                    item.category === 'ui_theme' ? (
                      <button
                        type="button"
                        disabled={Boolean(equippingKey)}
                        onClick={() => {
                          if (item.category === 'frame') {
                            void handleEquipCosmetic(
                              'frame',
                              equipped ? null : item.framePreview || null
                            );
                          } else if (item.category === 'chat_theme') {
                            void handleEquipCosmetic(
                              'chat_theme',
                              equipped ? null : item.chatThemeId || null
                            );
                          } else if (item.category === 'ui_theme') {
                            void handleEquipCosmetic(
                              'ui_theme',
                              equipped ? null : item.uiThemeId || null
                            );
                          }
                        }}
                        className={`w-full h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          equipped
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 text-[#141416] dark:text-white'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Применено (нажмите чтобы снять)</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>Применить</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="w-full h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Открыто на аккаунте</span>
                      </div>
                    )
                  ) : (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={noPaymentMethods}
                      onClick={() =>
                        openCheckout({
                          itemId: item.id,
                          title: item.title,
                          priceRub: item.priceRub,
                          priceUsd: item.priceUsd,
                        })
                      }
                      className="w-full h-10 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Оплатить {item.priceRub} ₽</span>
                    </motion.button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Произвольный донат автору */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100">
                Свободный донат на развитие MessageMe
              </h2>
              <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
                Поддержите проект переводом по СБП (Газпромбанк, Т-Банк, Сбербанк) или криптовалютой и получите значок «Меценат» в профиле.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[100, 300, 500, 1000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCustomRub(String(preset))}
                className={`h-9 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  customRub === String(preset)
                    ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                    : 'bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700'
                }`}
              >
                {preset} ₽
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-3 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
              ₽
            </span>
            <input
              type="number"
              min={50}
              max={500000}
              step="50"
              value={customRub}
              onChange={(e) => setCustomRub(e.target.value)}
              className="w-full h-11 pl-7 pr-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-[#141416] dark:text-slate-100 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
            />
          </div>
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            maxLength={140}
            placeholder="Пожелание или сообщение автору (необязательно)..."
            className="sm:col-span-6 h-11 px-3.5 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
          />
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            disabled={noPaymentMethods}
            onClick={() => {
              const num = Number(customRub);
              if (!Number.isFinite(num) || num < 50) {
                showToast('Минимальная сумма доната — 50 ₽', 'error');
                return;
              }
              openCheckout({
                itemId: 'donate_support',
                title: `Донат ${Math.round(num)} ₽`,
                priceRub: Math.round(num),
                priceUsd: Number((num / 95).toFixed(2)),
                note: customNote,
              });
            }}
            className="sm:col-span-3 h-11 px-4 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
          >
            <Gem className="w-4 h-4" />
            <span>Поддержать</span>
          </motion.button>
        </div>
      </div>

      {/* Мои заявки */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#141416] dark:text-slate-100">
            История ваших покупок и донатов
          </h2>
          <span className="text-xs text-neutral-400 tabular-nums">{orders.length}</span>
        </div>

        {orders.length === 0 ? (
          <p className="p-8 text-center text-xs text-neutral-500 dark:text-slate-400">
            У вас пока нет оформленных заказов.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-slate-800">
            {orders.map((order) => (
              <div
                key={order.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#141416] dark:text-slate-100">
                      {order.item_title}
                    </span>
                    <span className="text-xs font-mono text-neutral-400">{order.order_code}</span>
                    <span className="text-xs text-neutral-400">
                      · {formatRelativeTime(order.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-slate-400">
                    {order.amount_rub
                      ? `${Math.round(order.amount_rub)} ₽ · ${order.network}`
                      : `$${Number(order.amount_usd).toFixed(2)} · ${order.crypto_amount} ${order.network}`}
                    {order.tx_hash ? ` · Чек/TX: ${order.tx_hash}` : ''}
                  </p>
                  {order.admin_comment && (
                    <p className="text-xs text-blue-600 dark:text-blue-400">
                      Комментарий: {order.admin_comment}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {order.status === 'awaiting_payment' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutItem({
                          itemId: order.item_id,
                          title: order.item_title,
                          priceRub: Number(order.amount_rub || 199),
                          priceUsd: Number(order.amount_usd || 2),
                        });
                        setPayMethod(order.payment_method === 'crypto' ? 'crypto' : 'sbp');
                        setActiveOrder(order);
                        setReceiptInput(order.tx_hash || '');
                      }}
                      className="h-9 px-3 rounded-xl bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Подтвердить перевод
                    </button>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      order.status === 'approved'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : order.status === 'rejected'
                          ? 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                          : order.status === 'pending_review'
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300'
                    }`}
                  >
                    {order.status === 'approved' && (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Выдано
                      </>
                    )}
                    {order.status === 'rejected' && (
                      <>
                        <XCircle className="w-3.5 h-3.5" /> Отклонён
                      </>
                    )}
                    {order.status === 'pending_review' && (
                      <>
                        <Clock className="w-3.5 h-3.5" /> На проверке
                      </>
                    )}
                    {order.status === 'awaiting_payment' && (
                      <>
                        <Clock className="w-3.5 h-3.5" /> Ожидает оплаты
                      </>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Модалка оформления оплаты СБП / Крипто */}
      <AnimatePresence>
        {checkoutItem && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCheckoutItem(null)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-[#141416] dark:text-slate-100 truncate">
                    {checkoutItem.title}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-slate-400">
                    К оплате:{' '}
                    <strong className="text-[#FF5238] dark:text-blue-400">
                      {checkoutItem.priceRub} ₽
                    </strong>{' '}
                    (≈ ${checkoutItem.priceUsd.toFixed(2)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckoutItem(null)}
                  className="w-9 h-9 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto thin-scrollbar space-y-4">
                {!activeOrder ? (
                  <>
                    {/* Выбор способа: СБП или Крипто */}
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-neutral-100 dark:bg-slate-800">
                      <button
                        type="button"
                        disabled={sbpBanks.length === 0}
                        onClick={() => setPayMethod('sbp')}
                        className={`h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-45 ${
                          payMethod === 'sbp'
                            ? 'bg-white dark:bg-slate-900 text-[#141416] dark:text-white shadow-sm'
                            : 'text-neutral-500 dark:text-slate-400'
                        }`}
                      >
                        <Landmark className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Перевод по СБП</span>
                      </button>
                      <button
                        type="button"
                        disabled={wallets.length === 0}
                        onClick={() => setPayMethod('crypto')}
                        className={`h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-45 ${
                          payMethod === 'crypto'
                            ? 'bg-white dark:bg-slate-900 text-[#141416] dark:text-white shadow-sm'
                            : 'text-neutral-500 dark:text-slate-400'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5 text-blue-500" />
                        <span>Криптовалюта</span>
                      </button>
                    </div>

                    {payMethod === 'sbp' ? (
                      <div className="space-y-3">
                        <label className="block text-xs font-bold text-neutral-600 dark:text-slate-300">
                          Выберите банк для перевода по СБП
                        </label>
                        <div className="grid grid-cols-1 gap-2">
                          {sbpBanks.map((bank) => {
                            const accent = getBankAccent(bank.bank_id);
                            const selected = selectedBank?.bank_id === bank.bank_id;
                            return (
                              <button
                                key={bank.bank_id}
                                type="button"
                                onClick={() => setSelectedBankId(bank.bank_id)}
                                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                  selected
                                    ? 'border-[#FF5238] dark:border-blue-500 bg-[#FFF2EF]/60 dark:bg-blue-950/35'
                                    : 'border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`px-2 py-1 rounded-lg text-[11px] font-extrabold text-white shrink-0 ${accent.bg}`}
                                  >
                                    {accent.short}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#141416] dark:text-slate-100">
                                      {bank.bank_name}
                                    </p>
                                    {bank.recipient_name && (
                                      <p className="text-[11px] text-neutral-500 dark:text-slate-400 truncate">
                                        Получатель: {bank.recipient_name}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span className="text-xs font-extrabold text-[#FF5238] dark:text-blue-400 shrink-0 tabular-nums">
                                  {checkoutItem.priceRub} ₽
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <label className="block text-xs font-bold text-neutral-600 dark:text-slate-300">
                          Выберите сеть криптовалюты
                        </label>
                        <div className="grid grid-cols-1 gap-2">
                          {wallets.map((w) => {
                            const cryptoAmt = formatCryptoAmount(
                              checkoutItem.priceUsd,
                              w.symbol,
                              rates
                            );
                            const selected = selectedWallet?.network === w.network;
                            return (
                              <button
                                key={w.network}
                                type="button"
                                onClick={() => setSelectedNetwork(w.network)}
                                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                  selected
                                    ? 'border-[#FF5238] dark:border-blue-500 bg-[#FFF2EF]/60 dark:bg-blue-950/35'
                                    : 'border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                <div>
                                  <p className="text-xs font-bold text-[#141416] dark:text-slate-100">
                                    {w.label}
                                  </p>
                                  <p className="text-[11px] font-mono text-neutral-400 truncate max-w-[230px]">
                                    {w.address}
                                  </p>
                                </div>
                                <span className="text-xs font-mono font-extrabold text-[#FF5238] dark:text-blue-400 shrink-0">
                                  {cryptoAmt} {w.symbol}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={creatingOrder}
                      onClick={handleCreateOrder}
                      className="w-full h-11 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {creatingOrder && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Получить реквизиты для оплаты</span>
                    </motion.button>
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-[#F6F6F8] dark:bg-slate-800/80 border border-neutral-200/80 dark:border-slate-700 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-neutral-500 dark:text-slate-400">Номер заказа:</span>
                        <span className="font-mono font-extrabold text-[#141416] dark:text-white">
                          {activeOrder.order_code}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-neutral-500 dark:text-slate-400">
                          {activeOrder.payment_method === 'sbp' ? 'Банк и сумма:' : 'Сумма перевода:'}
                        </span>
                        <span className="font-extrabold text-[#FF5238] dark:text-blue-400">
                          {activeOrder.payment_method === 'sbp'
                            ? `${activeOrder.bank_name || activeOrder.network} · ${Math.round(
                                Number(activeOrder.amount_rub || checkoutItem.priceRub)
                              )} ₽`
                            : `${activeOrder.crypto_amount} (${activeOrder.network})`}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-xs text-neutral-500 dark:text-slate-400">
                          {activeOrder.payment_method === 'sbp'
                            ? 'Номер телефона для перевода по СБП:'
                            : 'Адрес кошелька получателя:'}
                        </span>
                        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-neutral-200 dark:border-slate-700">
                          <code className="flex-1 text-xs font-mono font-bold text-[#141416] dark:text-slate-100 break-all">
                            {activeOrder.wallet_address}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                activeOrder.wallet_address,
                                activeOrder.payment_method === 'sbp' ? 'Номер СБП' : 'Адрес',
                                'pay-target'
                              )
                            }
                            className="h-8 px-2.5 rounded-lg bg-neutral-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedId === 'pay-target' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>Копировать</span>
                          </button>
                        </div>
                      </div>

                      {activeOrder.payment_method === 'sbp' && (
                        <p className="text-[11px] text-neutral-500 dark:text-slate-400 leading-relaxed">
                          Откройте приложение вашего банка → «Перевести по СБП» → укажите номер и выберите{' '}
                          <strong>{activeOrder.bank_name || 'указанный банк'}</strong>. В комментарии к переводу можете указать код{' '}
                          <span className="font-mono font-bold">{activeOrder.order_code}</span>.
                        </p>
                      )}

                      {activeOrder.payment_method === 'crypto' &&
                        selectedWallet &&
                        buildWalletPaymentUri(
                          selectedWallet,
                          activeOrder.crypto_amount,
                          activeOrder.order_code
                        ) && (
                          <a
                            href={
                              buildWalletPaymentUri(
                                selectedWallet,
                                activeOrder.crypto_amount,
                                activeOrder.order_code
                              )!
                            }
                            className="w-full h-9 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:text-blue-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Открыть в криптокошельке</span>
                          </a>
                        )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#141416] dark:text-slate-200">
                        {activeOrder.payment_method === 'sbp'
                          ? 'Подтверждение перевода (имя отправителя или последние 4 цифры телефона)'
                          : 'TX Hash / идентификатор транзакции'}
                      </label>
                      <input
                        type="text"
                        value={receiptInput}
                        onChange={(e) => setReceiptInput(e.target.value)}
                        placeholder={
                          activeOrder.payment_method === 'sbp'
                            ? 'Например: Иван И. · *4589 (переведено через СБП)'
                            : 'Вставьте TX Hash или ссылку на транзакцию...'
                        }
                        className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                      />
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={submittingProof}
                      onClick={handleSubmitProof}
                      className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {submittingProof ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>Я оплатил(а) — отправить на проверку</span>
                    </motion.button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
