import { requireSupabase } from '../lib/supabase';
import type {
  AvatarFrameId,
  ChatThemeId,
  CryptoNetworkId,
  CryptoWallet,
  SbpBankConfig,
  SbpBankId,
  StoreItem,
  StoreOrder,
  UiThemeId,
  UserPerk,
} from '../types';

export const STORE_ITEMS: StoreItem[] = [
  {
    id: 'verify_account',
    title: 'Верификация профиля',
    subtitle: 'Официальная синяя галочка подтверждения рядом с вашим именем',
    category: 'verification',
    priceRub: 299,
    priceUsd: 3.99,
    badgeText: 'Хит',
    previewGradient: 'from-sky-500 via-blue-500 to-indigo-600',
    features: [
      'Синяя галочка в профиле, ленте, чатах и рилсах',
      'Повышенное доверие и выделение в поиске',
      'Активируется навсегда после проверки перевода',
    ],
  },
  // Донатное оформление чата
  {
    id: 'chat_cosmos',
    title: 'Тема чата «Звёздный космос»',
    subtitle: 'Глубокое космическое полотно со звёздной пылью и фиолетовым сиянием',
    category: 'chat_theme',
    priceRub: 199,
    priceUsd: 2.49,
    badgeText: 'Новинка',
    chatThemeId: 'chat_cosmos',
    previewGradient: 'from-[#10132a] via-violet-800 to-sky-700',
    features: [
      'Уникальный фон для всех ваших переписок',
      'Светящиеся акценты сообщений',
    ],
  },
  {
    id: 'chat_emerald',
    title: 'Тема чата «Изумрудный бриз»',
    subtitle: 'Спокойный изумрудно-бирюзовый градиент для комфортной переписки',
    category: 'chat_theme',
    priceRub: 199,
    priceUsd: 2.49,
    chatThemeId: 'chat_emerald',
    previewGradient: 'from-emerald-600 via-teal-500 to-cyan-500',
    features: ['Адаптирована под светлую и тёмную тему', 'Остаётся навсегда'],
  },
  {
    id: 'chat_sunset',
    title: 'Тема чата «Закатный неон»',
    subtitle: 'Тёплое кораллово-розовое свечение в духе вечернего города',
    category: 'chat_theme',
    priceRub: 199,
    priceUsd: 2.49,
    chatThemeId: 'chat_sunset',
    previewGradient: 'from-rose-500 via-[#FF5238] to-amber-500',
    features: ['Плавная палитра без усталости глаз', 'Остаётся навсегда'],
  },
  {
    id: 'chat_midnight',
    title: 'Тема чата «Полночный сапфир»',
    subtitle: 'Строгий глубокий сапфировый стиль с мягкой подсветкой',
    category: 'chat_theme',
    priceRub: 199,
    priceUsd: 2.49,
    chatThemeId: 'chat_midnight',
    previewGradient: 'from-slate-950 via-blue-900 to-sky-700',
    features: ['Максимальный контраст текста', 'Остаётся навсегда'],
  },
  // Донатный интерфейс
  {
    id: 'ui_aurora',
    title: 'Интерфейс «Северное сияние»',
    subtitle: 'Изумрудно-бирюзовая аура вокруг всех разделов приложения',
    category: 'ui_theme',
    priceRub: 249,
    priceUsd: 2.99,
    badgeText: 'Топ',
    uiThemeId: 'ui_aurora',
    previewGradient: 'from-emerald-500 via-teal-400 to-sky-500',
    features: ['Преображает общий фон ленты и меню', 'Переключение в 1 клик'],
  },
  {
    id: 'ui_obsidian',
    title: 'Интерфейс «Аметистовое стекло»',
    subtitle: 'Неоновое фиолетово-розовое свечение оболочки MessageMe',
    category: 'ui_theme',
    priceRub: 249,
    priceUsd: 2.99,
    uiThemeId: 'ui_obsidian',
    previewGradient: 'from-violet-600 via-purple-500 to-pink-500',
    features: ['Премиальный градиентный акцент', 'Переключение в 1 клик'],
  },
  {
    id: 'ui_rose',
    title: 'Интерфейс «Коралловый рассвет»',
    subtitle: 'Фирменное тёплое сияние заката по всему интерфейсу',
    category: 'ui_theme',
    priceRub: 249,
    priceUsd: 2.99,
    uiThemeId: 'ui_rose',
    previewGradient: 'from-rose-500 via-orange-500 to-amber-400',
    features: ['Гармонирует со светлой и тёмной темой', 'Остаётся навсегда'],
  },
  {
    id: 'ui_cyberblue',
    title: 'Интерфейс «Кибер-синий»',
    subtitle: 'Насыщенная сине-голубая подсветка в стиле ночного мегаполиса',
    category: 'ui_theme',
    priceRub: 249,
    priceUsd: 2.99,
    uiThemeId: 'ui_cyberblue',
    previewGradient: 'from-blue-600 via-cyan-500 to-indigo-600',
    features: ['Идеально для тёмно-синего режима', 'Остаётся навсегда'],
  },
  // Донатные стикерпаки
  {
    id: 'stickers_cats',
    title: 'Стикерпак «Космические котики»',
    subtitle: '8 выразительных авторских стикеров с котиками для чата',
    category: 'stickers',
    priceRub: 149,
    priceUsd: 1.99,
    badgeText: '8 стикеров',
    stickerPackId: 'stickers_cats',
    previewGradient: 'from-amber-400 via-orange-500 to-rose-500',
    features: ['Отправка в любом личном чате', 'Высокое векторное качество'],
  },
  {
    id: 'stickers_memes',
    title: 'Стикерпак «Мем-реакции»',
    subtitle: '8 ярких стикеров-реакций для любого случая в переписке',
    category: 'stickers',
    priceRub: 149,
    priceUsd: 1.99,
    badgeText: '8 стикеров',
    stickerPackId: 'stickers_memes',
    previewGradient: 'from-pink-500 via-fuchsia-500 to-indigo-500',
    features: ['Мгновенная вставка из панели стикеров', 'Остаются навсегда'],
  },
  {
    id: 'stickers_neon',
    title: 'Стикерпак «Неоновый вайб»',
    subtitle: '8 стильных неоновых стикеров для ночных переписок',
    category: 'stickers',
    priceRub: 149,
    priceUsd: 1.99,
    badgeText: '8 стикеров',
    stickerPackId: 'stickers_neon',
    previewGradient: 'from-cyan-500 via-blue-600 to-purple-600',
    features: ['Анимированное появление в чате', 'Остаются навсегда'],
  },
  // Рамки аватара
  {
    id: 'frame_gold',
    title: 'Рамка «Золотое сияние»',
    subtitle: 'Роскошная золотая подсветка вокруг вашего аватара',
    category: 'frame',
    priceRub: 149,
    priceUsd: 1.99,
    framePreview: 'gold',
    features: ['Видна в профиле, чатах, рилсах и звонках', 'Остаётся навсегда'],
  },
  {
    id: 'frame_neon',
    title: 'Рамка «Кибер-неон»',
    subtitle: 'Яркое голубое неоновое кольцо в стиле Dark Blue',
    category: 'frame',
    priceRub: 149,
    priceUsd: 1.99,
    framePreview: 'neon',
    features: ['Видна в профиле, чатах, рилсах и звонках', 'Остаётся навсегда'],
  },
  {
    id: 'frame_emerald',
    title: 'Рамка «Изумруд»',
    subtitle: 'Свежее изумрудное свечение вокруг фото профиля',
    category: 'frame',
    priceRub: 149,
    priceUsd: 1.99,
    framePreview: 'emerald',
    features: ['Видна в профиле, чатах, рилсах и звонках', 'Остаётся навсегда'],
  },
  {
    id: 'frame_fire',
    title: 'Рамка «Феникс»',
    subtitle: 'Фирменный коралловый огонь MessageMe',
    category: 'frame',
    priceRub: 149,
    priceUsd: 1.99,
    framePreview: 'fire',
    features: ['Видна в профиле, чатах, рилсах и звонках', 'Остаётся навсегда'],
  },
];

export const FALLBACK_USD_RATES: Record<string, number> = {
  USDT: 1,
  TON: 5.2,
  ETH: 3200,
  BTC: 95000,
  SOL: 210,
};

export async function fetchLiveCryptoUsdRates(): Promise<Record<string, number>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2600);
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network,ethereum,bitcoin,solana,tether&vs_currencies=usd',
      { signal: controller.signal }
    );
    if (!res.ok) return FALLBACK_USD_RATES;
    const json = (await res.json()) as Record<string, { usd?: number }>;
    return {
      USDT: json.tether?.usd ?? FALLBACK_USD_RATES.USDT,
      TON: json['the-open-network']?.usd ?? FALLBACK_USD_RATES.TON,
      ETH: json.ethereum?.usd ?? FALLBACK_USD_RATES.ETH,
      BTC: json.bitcoin?.usd ?? FALLBACK_USD_RATES.BTC,
      SOL: json.solana?.usd ?? FALLBACK_USD_RATES.SOL,
    };
  } catch {
    return FALLBACK_USD_RATES;
  } finally {
    window.clearTimeout(timer);
  }
}

export function formatCryptoAmount(
  amountUsd: number,
  symbol: string,
  rates: Record<string, number>
): string {
  const price = rates[symbol] || FALLBACK_USD_RATES[symbol] || 1;
  const raw = amountUsd / price;
  if (symbol === 'USDT') return raw.toFixed(2);
  if (symbol === 'TON' || symbol === 'SOL') return raw.toFixed(4);
  if (symbol === 'ETH') return raw.toFixed(5);
  return raw.toFixed(6);
}

export function buildWalletPaymentUri(
  wallet: CryptoWallet,
  cryptoAmount: string,
  orderCode: string
): string | null {
  const addr = wallet.address.trim();
  if (!addr) return null;

  switch (wallet.network) {
    case 'TON': {
      const nano = Math.max(1, Math.round(Number(cryptoAmount) * 1e9));
      return `ton://transfer/${encodeURIComponent(addr)}?amount=${nano}&text=${encodeURIComponent(
        `MessageMe ${orderCode}`
      )}`;
    }
    case 'BTC':
      return `bitcoin:${addr}?amount=${cryptoAmount}&label=${encodeURIComponent(
        `MessageMe ${orderCode}`
      )}`;
    case 'ETH':
      return `ethereum:${addr}`;
    case 'SOL':
      return `solana:${addr}?amount=${cryptoAmount}&memo=${encodeURIComponent(orderCode)}`;
    default:
      return null;
  }
}

export function isStoreSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const message =
    'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42703' ||
    ((message.includes('crypto_wallets') ||
      message.includes('sbp_banks') ||
      message.includes('store_orders') ||
      message.includes('user_perks')) &&
      (message.includes('does not exist') ||
        message.includes('could not find the table') ||
        message.includes('schema cache')))
  );
}

export const DEFAULT_SBP_BANKS: SbpBankConfig[] = [
  {
    bank_id: 'gazprom',
    bank_name: 'Газпромбанк',
    phone: '',
    recipient_name: '',
    is_enabled: true,
    updated_at: '',
  },
  {
    bank_id: 'tbank',
    bank_name: 'Т-Банк (Тинькофф)',
    phone: '',
    recipient_name: '',
    is_enabled: true,
    updated_at: '',
  },
  {
    bank_id: 'sber',
    bank_name: 'Сбербанк',
    phone: '',
    recipient_name: '',
    is_enabled: true,
    updated_at: '',
  },
];

export async function fetchSbpBanks(onlyEnabled = true): Promise<SbpBankConfig[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('sbp_banks')
    .select('*')
    .order('bank_id', { ascending: true });

  if (error) {
    if (isStoreSchemaMissingError(error)) return DEFAULT_SBP_BANKS;
    throw error;
  }

  const rows = (data || []) as SbpBankConfig[];
  if (rows.length === 0) {
    return DEFAULT_SBP_BANKS;
  }

  // Если таблица осталась с дефолтными выключенными строками из миграции v7 (ни один банк не настраивался вручную),
  // считаем все 3 банка включёнными по умолчанию, так как личные реквизиты админа не требуются.
  const untouchedMigrationDefaults = rows.every(
    (b) => !b.is_enabled && !b.phone.trim() && !b.recipient_name.trim()
  );

  const normalized = untouchedMigrationDefaults
    ? rows.map((b) => ({ ...b, is_enabled: true }))
    : rows;

  return onlyEnabled ? normalized.filter((b) => b.is_enabled) : normalized;
}

export async function updateSbpBank(params: {
  bank_id: SbpBankId;
  is_enabled: boolean;
}): Promise<SbpBankConfig> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('sbp_banks')
    .update({
      phone: '',
      recipient_name: 'crypto_payout',
      is_enabled: params.is_enabled,
    })
    .eq('bank_id', params.bank_id)
    .select('*')
    .single();

  if (error) throw error;
  return data as SbpBankConfig;
}

export async function fetchCryptoWallets(onlyEnabled = true): Promise<CryptoWallet[]> {
  const supabase = requireSupabase();
  let query = supabase.from('crypto_wallets').select('*').order('network', { ascending: true });
  if (onlyEnabled) {
    query = query.eq('is_enabled', true);
  }
  const { data, error } = await query;
  if (error) {
    if (isStoreSchemaMissingError(error)) return [];
    throw error;
  }
  return ((data || []) as CryptoWallet[]).filter((w) =>
    onlyEnabled ? Boolean(w.address.trim()) && w.is_enabled : true
  );
}

export async function updateCryptoWallet(params: {
  network: CryptoNetworkId;
  address: string;
  is_enabled: boolean;
}): Promise<CryptoWallet> {
  const supabase = requireSupabase();
  const cleanAddr = params.address.trim();
  const { data, error } = await supabase
    .from('crypto_wallets')
    .update({
      address: cleanAddr,
      is_enabled: Boolean(cleanAddr) && params.is_enabled,
    })
    .eq('network', params.network)
    .select('*')
    .single();

  if (error) throw error;
  return data as CryptoWallet;
}

export async function fetchMyStoreOrders(userId: string): Promise<StoreOrder[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('store_orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    if (isStoreSchemaMissingError(error)) return [];
    throw error;
  }
  return (data || []) as StoreOrder[];
}

export async function fetchMyPerks(userId: string): Promise<UserPerk[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('user_perks')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    if (isStoreSchemaMissingError(error)) return [];
    throw error;
  }
  return (data || []) as UserPerk[];
}

export async function createSbpStoreOrder(params: {
  userId: string;
  itemId: string;
  itemTitle: string;
  bank: SbpBankConfig;
  wallet: CryptoWallet;
  amountRub: number;
  amountUsd: number;
  cryptoAmount: string;
  note?: string;
}): Promise<StoreOrder> {
  if (!params.wallet.address.trim()) {
    throw new Error('Администратор ещё не указал криптокошелёк для получения оплаты');
  }
  if (!Number.isFinite(params.amountRub) || params.amountRub < 50 || params.amountRub > 500000) {
    throw new Error('Укажите корректную сумму от 50 ₽ до 500 000 ₽');
  }

  const supabase = requireSupabase();
  const orderCode = `MM-${Math.floor(100000 + Math.random() * 900000)}`;

  const { data, error } = await supabase
    .from('store_orders')
    .insert({
      order_code: orderCode,
      user_id: params.userId,
      item_id: params.itemId,
      item_title: params.itemTitle,
      payment_method: 'sbp',
      bank_name: params.bank.bank_name,
      network: params.wallet.network,
      wallet_address: params.wallet.address.trim(),
      amount_usd: Number(params.amountUsd.toFixed(2)),
      amount_rub: Number(params.amountRub.toFixed(2)),
      crypto_amount: `${params.cryptoAmount} ${params.wallet.symbol}`,
      note: (params.note || '').trim().slice(0, 300),
      status: 'awaiting_payment',
    })
    .select('*')
    .single();

  if (error) {
    if (isStoreSchemaMissingError(error)) {
      throw new Error(
        'Таблицы СБП-магазина ещё не обновлены. Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql.'
      );
    }
    throw error;
  }
  return data as StoreOrder;
}

export async function createStoreOrder(params: {
  userId: string;
  itemId: string;
  itemTitle: string;
  wallet: CryptoWallet;
  amountUsd: number;
  amountRub?: number;
  cryptoAmount: string;
  note?: string;
}): Promise<StoreOrder> {
  if (!params.wallet.address.trim()) {
    throw new Error('Для выбранной сети ещё не настроен адрес криптокошелька');
  }
  if (!Number.isFinite(params.amountUsd) || params.amountUsd <= 0 || params.amountUsd > 10000) {
    throw new Error('Укажите корректную сумму от $1 до $10 000');
  }

  const supabase = requireSupabase();
  const orderCode = `MM-${Math.floor(100000 + Math.random() * 900000)}`;

  const payload: Record<string, unknown> = {
    order_code: orderCode,
    user_id: params.userId,
    item_id: params.itemId,
    item_title: params.itemTitle,
    payment_method: 'crypto',
    network: params.wallet.network,
    wallet_address: params.wallet.address.trim(),
    amount_usd: Number(params.amountUsd.toFixed(2)),
    amount_rub: params.amountRub ?? Math.round(params.amountUsd * 95),
    crypto_amount: params.cryptoAmount,
    note: (params.note || '').trim().slice(0, 300),
    status: 'awaiting_payment',
  };

  let { data, error } = await supabase
    .from('store_orders')
    .insert(payload)
    .select('*')
    .single();

  if (error && (error.code === '42703' || error.message?.includes('payment_method'))) {
    delete payload.payment_method;
    delete payload.amount_rub;
    const retry = await supabase.from('store_orders').insert(payload).select('*').single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (isStoreSchemaMissingError(error)) {
      throw new Error(
        'Таблицы магазина ещё не созданы. Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql.'
      );
    }
    throw error;
  }
  return data as StoreOrder;
}

export async function submitOrderTxHash(params: {
  orderId: string;
  userId: string;
  txHash: string;
  minLength?: number;
}): Promise<StoreOrder> {
  const cleanHash = params.txHash.trim();
  const minLen = params.minLength ?? 4;
  if (cleanHash.length < minLen) {
    throw new Error(`Укажите подтверждение перевода (минимум ${minLen} символа)`);
  }

  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('store_orders')
    .update({
      tx_hash: cleanHash.slice(0, 240),
      status: 'pending_review',
    })
    .eq('id', params.orderId)
    .eq('user_id', params.userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as StoreOrder;
}

export async function equipAvatarFrame(frame: AvatarFrameId | null): Promise<void> {
  return equipUserCosmetic('frame', frame);
}

export async function equipUserCosmetic(
  type: 'frame' | 'chat_theme' | 'ui_theme',
  value: AvatarFrameId | ChatThemeId | UiThemeId | null
): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('equip_user_cosmetic', {
    p_type: type,
    p_value: value,
  });

  if (error) {
    if (
      type === 'frame' &&
      (error.message?.includes('equip_user_cosmetic') || error.code === 'PGRST202')
    ) {
      const fallback = await supabase.rpc('equip_avatar_frame', { p_frame: value });
      if (fallback.error) throw fallback.error;
      return;
    }
    throw error;
  }
}
