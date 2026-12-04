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
    if (!selectedWallet) {
      showToast('Криптокошелёк получателя ещё не настроен администратором', 'error');
      return;
    }

    setCreatingOrder(true);
    try {
      const cryptoAmt = formatCryptoAmount(
        checkoutItem.priceUsd,
        selectedWallet.symbol,
        rates
      );

      if (payMethod === 'sbp') {
        if (!selectedBank) {
          showToast('Выберите банк для оплаты', 'error');
          return;
        }
        const created = await createSbpStoreOrder({
          userId,
          itemId: checkoutItem.itemId,
          itemTitle: checkoutItem.title,
          bank: selectedBank,
          wallet: selectedWallet,
          amountRub: checkoutItem.priceRub,
          amountUsd: checkoutItem.priceUsd,
          cryptoAmount: cryptoAmt,
          note: checkoutItem.note,
        });
        setActiveOrder(created);
        setOrders((prev) => [created, ...prev]);
        showToast(
          'Заявка создана! Оплатите эквивалент на наш криптокошелёк и укажите TX Hash.',
          'success'
        );
      } else {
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
        minLength: 6,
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

  const noPaymentMethods = wallets.length === 0;

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-7 space-y-6">
      {/* Баннер магазина */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-slate-900 dark:bg-[#0B152B] text-white p-6 sm:p-8 border border-slate-800 shadow-sm"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <Landmark className="w-3.5 h-3.5 shrink-0" />
              <span>Оплата с Газпромбанк · Т-Банк · Сбербанк → на криптокошелёк</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Магазин оформления, стикеров и верификации
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Оформляйте уникальные фоны чатов, оттенки интерфейса, авторские стикерпаки,
              рамки аватара и официальную синюю галочку. Платите с российского банка или напрямую в криптовалюте — зачисление сразу на наш криптокошелёк.
            </p>
          </div>

          {/* Предпросмотр текущего профиля */}
          {profile && (
            <div className="shrink-0 bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-3.5">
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
                <p className="text-xs font-mono text-slate-400 truncate">@{profile.username}</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {profile.is_verified ? (
                    <span className="text-xs font-semibold text-sky-300">
                      Профиль верифицирован
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Базовый профиль</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Подключённые банки и криптокошельки */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-xs text-slate-400">Способы оплаты:</span>
            {wallets.length > 0 ? (
              <>
                {sbpBanks.map((bank) => (
                  <span
                    key={bank.bank_id}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100 whitespace-nowrap"
                  >
                    <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                    {bank.bank_name}
                  </span>
                ))}
                {wallets.map((w) => (
                  <span
                    key={w.network}
                    className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-sky-300 whitespace-nowrap"
                  >
                    <Wallet className="w-3 h-3" />
                    {w.symbol} ({w.network})
                  </span>
                ))}
              </>
            ) : (
              <span className="text-xs text-amber-300">
                Криптокошелёк для получения оплат ещё настраивается администратором
              </span>
            )}
          </div>

          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Настроить кошелёк в Админке</span>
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
              className={`relative px-4 h-11 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'text-white'
                  : 'mm-card text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
        <div className="mm-card rounded-2xl p-12 flex items-center justify-center gap-2 text-sm text-slate-400">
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
                className="relative mm-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow"
              >
                <div>
                  {item.badgeText && (
                    <span className="absolute top-4 right-4 text-[11px] font-bold text-[#FF5238] dark:text-blue-400">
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
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-base font-extrabold text-[#FF5238] dark:text-blue-400 tabular-nums mt-0.5">
                        {item.priceRub} ₽
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                    {item.subtitle}
                  </p>

                  <ul className="space-y-1.5">
                    {item.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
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
                        className={`w-full h-11 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                          equipped
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Применено (снять)</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4 shrink-0" />
                            <span>Применить</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="w-full h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5">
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
                      className="w-full h-11 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors whitespace-nowrap"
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
      <div className="mm-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Свободный донат на развитие MessageMe
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Поддержите проект с карты/СБП (Газпромбанк, Т-Банк, Сбербанк) или криптовалютой на наш кошелёк и получите значок «Меценат» в профиле.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[100, 300, 500, 1000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCustomRub(String(preset))}
                className={`h-10 px-3.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap tabular-nums ${
                  customRub === String(preset)
                    ? 'bg-[#FF5238] dark:bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {preset} ₽
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-3 relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              ₽
            </span>
            <input
              type="number"
              min={50}
              max={500000}
              step="50"
              value={customRub}
              onChange={(e) => setCustomRub(e.target.value)}
              className="w-full h-11 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
            />
          </div>
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            maxLength={140}
            placeholder="Пожелание или сообщение автору (необязательно)..."
            className="sm:col-span-6 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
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
            className="sm:col-span-3 h-11 px-4 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Gem className="w-4 h-4" />
            <span>Поддержать</span>
          </motion.button>
        </div>
      </div>

      {/* Мои заявки */}
      <div className="mm-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            История ваших покупок и донатов
          </h2>
          <span className="text-xs font-medium text-slate-400 tabular-nums">{orders.length}</span>
        </div>

        {orders.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            У вас пока нет оформленных заказов.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {orders.map((order) => (
              <div
                key={order.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {order.item_title}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{order.order_code}</span>
                    <span className="text-xs text-slate-400">
                      · {formatRelativeTime(order.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {order.crypto_amount} ({order.network})
                    {order.amount_rub
                      ? ` · ≈ ${Math.round(order.amount_rub)} ₽${
                          order.bank_name ? ` (${order.bank_name})` : ''
                        }`
                      : ` · $${Number(order.amount_usd).toFixed(2)}`}
                    {order.tx_hash ? ` · TX: ${order.tx_hash}` : ''}
                  </p>
                  {order.admin_comment && (
                    <p className="text-xs text-blue-600 dark:text-blue-400">
                      Комментарий: {order.admin_comment}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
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
                      className="h-10 px-3.5 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                    >
                      Подтвердить перевод
                    </button>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap ${
                      order.status === 'approved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : order.status === 'rejected'
                          ? 'text-red-600 dark:text-red-400'
                          : order.status === 'pending_review'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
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
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
                    {checkoutItem.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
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
                  className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto thin-scrollbar space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                {!activeOrder ? (
                  <>
                    {/* Выбор способа: с банка РФ на криптокошелёк или напрямую криптокошельком */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                      <button
                        type="button"
                        disabled={sbpBanks.length === 0 || wallets.length === 0}
                        onClick={() => setPayMethod('sbp')}
                        className={`h-10 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-45 whitespace-nowrap ${
                          payMethod === 'sbp'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Landmark className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Банк РФ (СБП)</span>
                      </button>
                      <button
                        type="button"
                        disabled={wallets.length === 0}
                        onClick={() => setPayMethod('crypto')}
                        className={`h-10 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-45 whitespace-nowrap ${
                          payMethod === 'crypto'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5 text-blue-500" />
                        <span>Криптокошелёк</span>
                      </button>
                    </div>

                    {payMethod === 'sbp' && (
                      <div className="space-y-2.5">
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                          1. Выберите банк, с которого будете оплачивать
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
                                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`px-2 py-1 rounded-lg text-[11px] font-extrabold text-white shrink-0 ${accent.bg}`}
                                  >
                                    {accent.short}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                      {bank.bank_name}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      Зачисление на криптокошелёк получателя
                                    </p>
                                  </div>
                                </div>
                                <span className="text-xs font-extrabold text-[#FF5238] dark:text-blue-400 shrink-0 tabular-nums">
                                  ≈ {checkoutItem.priceRub} ₽
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                        {payMethod === 'sbp'
                          ? '2. Сеть криптокошелька для зачисления средств'
                          : 'Выберите сеть криптовалюты'}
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
                                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                              }`}
                            >
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {w.label}
                                </p>
                                <p className="text-[11px] font-mono text-slate-400 truncate max-w-[230px]">
                                  {w.address}
                                </p>
                              </div>
                              <span className="text-xs font-mono font-extrabold text-[#FF5238] dark:text-blue-400 shrink-0 tabular-nums">
                                {cryptoAmt} {w.symbol}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={creatingOrder || !selectedWallet}
                      onClick={handleCreateOrder}
                      className="w-full h-11 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {creatingOrder && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>Перейти к оплате</span>
                    </motion.button>
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl mm-subsurface space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Номер заказа:</span>
                        <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                          {activeOrder.order_code}
                        </span>
                      </div>

                      {activeOrder.bank_name && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Банк оплаты:</span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {activeOrder.bank_name} (≈{' '}
                            {Math.round(Number(activeOrder.amount_rub || checkoutItem.priceRub))} ₽)
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          К зачислению на кошелёк:
                        </span>
                        <span className="font-mono font-extrabold text-[#FF5238] dark:text-blue-400 tabular-nums">
                          {activeOrder.crypto_amount} ({activeOrder.network})
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Адрес криптокошелька получателя:
                        </span>
                        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700">
                          <code className="flex-1 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 break-all">
                            {activeOrder.wallet_address}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                activeOrder.wallet_address,
                                'Адрес кошелька',
                                'pay-target'
                              )
                            }
                            className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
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
                        <div className="space-y-2.5 pt-1">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            Оплатите с карты или СБП <strong>{activeOrder.bank_name || 'выбранного банка'}</strong> через любой удобный обменник или P2P-кошелёк (например, BestChange или Telegram @wallet), указав адрес получателя выше и сумму{' '}
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                              {activeOrder.crypto_amount}
                            </span>
                            . Средства поступят напрямую на наш криптокошелёк.
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <a
                              href="https://www.bestchange.ru/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>BestChange</span>
                            </a>
                            <a
                              href="https://t.me/wallet"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3 rounded-xl bg-sky-600/15 hover:bg-sky-600/25 text-sky-700 dark:text-sky-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Telegram @wallet</span>
                            </a>
                          </div>
                        </div>
                      )}

                      {(() => {
                        const orderWallet =
                          wallets.find((w) => w.network === activeOrder.network) || selectedWallet;
                        const numericCrypto = activeOrder.crypto_amount.split(' ')[0] || '0';
                        const uri = orderWallet
                          ? buildWalletPaymentUri(orderWallet, numericCrypto, activeOrder.order_code)
                          : null;
                        if (!uri) return null;
                        return (
                          <a
                            href={uri}
                            className="w-full h-10 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:text-blue-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Открыть в криптокошельке</span>
                          </a>
                        );
                      })()}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-900 dark:text-slate-200">
                        TX Hash / ссылка на транзакцию
                      </label>
                      <input
                        type="text"
                        value={receiptInput}
                        onChange={(e) => setReceiptInput(e.target.value)}
                        placeholder="Вставьте TX Hash или ссылку на транзакцию..."
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                      />
                    </div>

                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={submittingProof}
                      onClick={handleSubmitProof}
                      className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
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
