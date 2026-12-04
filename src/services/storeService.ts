import { requireSupabase } from '../lib/supabase';
import type {
  AvatarFrameId,
  CryptoNetworkId,
  CryptoWallet,
  StoreItem,
  StoreOrder,
  UserPerk,
} from '../types';

export const STORE_ITEMS: StoreItem[] = [
  {
    id: 'pro_30d',
    title: 'MessageMe PRO · 30 дней',
    subtitle: 'Премиальный значок и все рамки аватара на месяц',
    category: 'pro',
    priceUsd: 3.99,
    badgeText: 'Популярное',
    features: [
      'Золотой значок PRO рядом с именем везде в приложении',
      'Доступ ко всем 4 светящимся рамкам аватара',
      'Значок «Меценат» в профиле',
    ],
  },
  {
    id: 'pro_forever',
    title: 'MessageMe PRO · Навсегда',
    subtitle: 'Вечный статус PRO без ежемесячных списаний',
    category: 'pro',
    priceUsd: 14.99,
    badgeText: 'Выгодно',
    features: [
      'Бессрочный статус MessageMe PRO',
      'Все текущие и будущие рамки аватара',
      'Пожизненный значок «Меценат» и приоритетная поддержка',
    ],
  },
  {
    id: 'frame_gold',
    title: 'Рамка «Золотое сияние»',
    subtitle: 'Роскошная золотая подсветка вокруг вашего аватара',
    category: 'frame',
    priceUsd: 1.99,
    framePreview: 'gold',
    features: ['Видна в профиле, чатах и звонках', 'Остаётся навсегда'],
  },
  {
    id: 'frame_neon',
    title: 'Рамка «Кибер-неон»',
    subtitle: 'Яркое голубое неоновое кольцо в стиле Dark Blue',
    category: 'frame',
    priceUsd: 1.99,
    framePreview: 'neon',
    features: ['Видна в профиле, чатах и звонках', 'Остаётся навсегда'],
  },
  {
    id: 'frame_emerald',
    title: 'Рамка «Изумруд»',
    subtitle: 'Свежее изумрудное свечение вокруг фото профиля',
    category: 'frame',
    priceUsd: 1.99,
    framePreview: 'emerald',
    features: ['Видна в профиле, чатах и звонках', 'Остаётся навсегда'],
  },
  {
    id: 'frame_fire',
    title: 'Рамка «Феникс»',
    subtitle: 'Фирменный коралловый огонь MessageMe',
    category: 'frame',
    priceUsd: 1.99,
    framePreview: 'fire',
    features: ['Видна в профиле, чатах и звонках', 'Остаётся навсегда'],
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
    ((message.includes('crypto_wallets') ||
      message.includes('store_orders') ||
      message.includes('user_perks')) &&
      (message.includes('does not exist') ||
        message.includes('could not find the table') ||
        message.includes('schema cache')))
  );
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

export async function createStoreOrder(params: {
  userId: string;
  itemId: string;
  itemTitle: string;
  wallet: CryptoWallet;
  amountUsd: number;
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

  const { data, error } = await supabase
    .from('store_orders')
    .insert({
      order_code: orderCode,
      user_id: params.userId,
      item_id: params.itemId,
      item_title: params.itemTitle,
      network: params.wallet.network,
      wallet_address: params.wallet.address.trim(),
      amount_usd: Number(params.amountUsd.toFixed(2)),
      crypto_amount: params.cryptoAmount,
      note: (params.note || '').trim().slice(0, 300),
      status: 'awaiting_payment',
    })
    .select('*')
    .single();

  if (error) {
    if (isStoreSchemaMissingError(error)) {
      throw new Error(
        'Таблицы магазина ещё не созданы. Выполните SQL-скрипт supabase/migration_v6_calls_store_admin.sql.'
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
}): Promise<StoreOrder> {
  const cleanHash = params.txHash.trim();
  if (cleanHash.length < 6) {
    throw new Error('Укажите TX Hash или ссылку на транзакцию (минимум 6 символов)');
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
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('equip_avatar_frame', {
    p_frame: frame,
  });
  if (error) throw error;
}
