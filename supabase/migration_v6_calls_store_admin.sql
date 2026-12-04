-- ============================================================================
-- MessageMe v6 Migration:
-- 1. Аудиозвонки между друзьями (WebRTC signaling + ICE)
-- 2. Донаты, магазин PRO/рамок и прямая оплата на криптокошелёк владельца
-- 3. Управление каналами в админ-панели (is_verified, редактирование админом)
-- Выполните этот скрипт в Supabase SQL Editor
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ПРОФИЛИ: PRO-СТАТУС, РАМКИ И ЗНАЧОК МЕЦЕНАТА
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_pro boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pro_until timestamptz,
  ADD COLUMN IF NOT EXISTS active_frame text,
  ADD COLUMN IF NOT EXISTS supporter_badge boolean NOT NULL DEFAULT false;

-- Обновляем политику обновления профиля: сам пользователь не может подделать role, is_banned, is_pro, pro_until, supporter_badge
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id AND public.is_not_banned(auth.uid()))
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_banned = (SELECT p.is_banned FROM public.profiles p WHERE p.id = auth.uid())
    AND is_pro = (SELECT p.is_pro FROM public.profiles p WHERE p.id = auth.uid())
    AND pro_until IS NOT DISTINCT FROM (SELECT p.pro_until FROM public.profiles p WHERE p.id = auth.uid())
    AND supporter_badge = (SELECT p.supporter_badge FROM public.profiles p WHERE p.id = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 2. КАНАЛЫ: ВЕРИФИКАЦИЯ И ПРАВА АДМИНИСТРАТОРА НА РЕДАКТИРОВАНИЕ
-- ----------------------------------------------------------------------------
ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS "channels_update_owner" ON public.channels;
DROP POLICY IF EXISTS "channels_update_owner_or_admin" ON public.channels;
CREATE POLICY "channels_update_owner_or_admin"
  ON public.channels FOR UPDATE TO authenticated
  USING (
    (auth.uid() = owner_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  )
  WITH CHECK (
    (
      (auth.uid() = owner_id AND public.is_not_banned(auth.uid()))
      AND is_verified = (SELECT c.is_verified FROM public.channels c WHERE c.id = id)
    )
    OR public.is_admin(auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 3. УВЕДОМЛЕНИЯ: ТИП 'store' ДЛЯ ПОДТВЕРЖДЕНИЯ ПОКУПОК
-- ----------------------------------------------------------------------------
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('follow', 'like', 'comment', 'message', 'repost', 'store'));

-- ----------------------------------------------------------------------------
-- 4. АУДИОЗВОНКИ МЕЖДУ ДРУЗЬЯМИ (WebRTC SIGNALING)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.are_friends(u1 uuid, u2 uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u1 IS NOT NULL
    AND u2 IS NOT NULL
    AND u1 <> u2
    AND EXISTS (SELECT 1 FROM public.follows WHERE follower_id = u1 AND following_id = u2)
    AND EXISTS (SELECT 1 FROM public.follows WHERE follower_id = u2 AND following_id = u1);
$$;

CREATE TABLE IF NOT EXISTS public.call_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  callee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'active', 'ended', 'declined', 'missed')),
  offer jsonb,
  answer jsonb,
  caller_candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  callee_candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT call_sessions_diff_users CHECK (caller_id <> callee_id)
);

CREATE INDEX IF NOT EXISTS idx_call_sessions_caller ON public.call_sessions (caller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_callee ON public.call_sessions (callee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON public.call_sessions (status);

DROP TRIGGER IF EXISTS trg_call_sessions_updated_at ON public.call_sessions;
CREATE TRIGGER trg_call_sessions_updated_at
  BEFORE UPDATE ON public.call_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.call_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "call_sessions_select_participant" ON public.call_sessions;
CREATE POLICY "call_sessions_select_participant"
  ON public.call_sessions FOR SELECT TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id);

DROP POLICY IF EXISTS "call_sessions_insert_friend" ON public.call_sessions;
CREATE POLICY "call_sessions_insert_friend"
  ON public.call_sessions FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = caller_id
    AND public.is_not_banned(auth.uid())
    AND public.are_friends(caller_id, callee_id)
  );

DROP POLICY IF EXISTS "call_sessions_update_participant" ON public.call_sessions;
CREATE POLICY "call_sessions_update_participant"
  ON public.call_sessions FOR UPDATE TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id)
  WITH CHECK (auth.uid() = caller_id OR auth.uid() = callee_id);

CREATE OR REPLACE FUNCTION public.append_call_ice_candidate(
  p_call_id uuid,
  p_role text,
  p_candidate jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  rec record;
BEGIN
  IF uid IS NULL OR p_candidate IS NULL THEN
    RETURN;
  END IF;

  SELECT caller_id, callee_id INTO rec
  FROM public.call_sessions
  WHERE id = p_call_id;

  IF rec IS NULL THEN
    RETURN;
  END IF;

  IF p_role = 'caller' AND rec.caller_id = uid THEN
    UPDATE public.call_sessions
    SET caller_candidates = COALESCE(caller_candidates, '[]'::jsonb) || jsonb_build_array(p_candidate)
    WHERE id = p_call_id;
  ELSIF p_role = 'callee' AND rec.callee_id = uid THEN
    UPDATE public.call_sessions
    SET callee_candidates = COALESCE(callee_candidates, '[]'::jsonb) || jsonb_build_array(p_candidate)
    WHERE id = p_call_id;
  END IF;
END;
$$;

ALTER TABLE public.call_sessions REPLICA IDENTITY FULL;

-- ----------------------------------------------------------------------------
-- 5. МАГАЗИН ДОНАТОВ, КРИПТОКОШЕЛЬКИ И ЗАКАЗЫ
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crypto_wallets (
  network text PRIMARY KEY,
  label text NOT NULL,
  symbol text NOT NULL,
  address text NOT NULL DEFAULT '',
  is_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_crypto_wallets_updated_at ON public.crypto_wallets;
CREATE TRIGGER trg_crypto_wallets_updated_at
  BEFORE UPDATE ON public.crypto_wallets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.crypto_wallets (network, label, symbol, address, is_enabled)
VALUES
  ('TON', 'TON (Tonkeeper / Telegram Wallet)', 'TON', '', false),
  ('USDT_TRC20', 'USDT (Сеть TRC-20 / Tron)', 'USDT', '', false),
  ('USDT_TON', 'USDT (Сеть TON)', 'USDT', '', false),
  ('ETH', 'Ethereum (ERC-20 / ETH)', 'ETH', '', false),
  ('BTC', 'Bitcoin (BTC)', 'BTC', '', false),
  ('SOL', 'Solana (SOL)', 'SOL', '', false)
ON CONFLICT (network) DO NOTHING;

ALTER TABLE public.crypto_wallets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crypto_wallets_select_authenticated" ON public.crypto_wallets;
CREATE POLICY "crypto_wallets_select_authenticated"
  ON public.crypto_wallets FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "crypto_wallets_admin_all" ON public.crypto_wallets;
CREATE POLICY "crypto_wallets_admin_all"
  ON public.crypto_wallets FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.store_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  item_title text NOT NULL,
  network text NOT NULL,
  wallet_address text NOT NULL,
  amount_usd numeric(10, 2) NOT NULL CHECK (amount_usd > 0),
  crypto_amount text NOT NULL,
  tx_hash text,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  status text NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN ('awaiting_payment', 'pending_review', 'approved', 'rejected')),
  admin_comment text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_orders_user ON public.store_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_orders_status ON public.store_orders (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_store_orders_updated_at ON public.store_orders;
CREATE TRIGGER trg_store_orders_updated_at
  BEFORE UPDATE ON public.store_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "store_orders_select_own_or_admin" ON public.store_orders;
CREATE POLICY "store_orders_select_own_or_admin"
  ON public.store_orders FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "store_orders_insert_own" ON public.store_orders;
CREATE POLICY "store_orders_insert_own"
  ON public.store_orders FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'awaiting_payment'
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "store_orders_update_submit_tx" ON public.store_orders;
CREATE POLICY "store_orders_update_submit_tx"
  ON public.store_orders FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    AND status IN ('awaiting_payment', 'pending_review')
  )
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending_review'
    AND reviewed_by IS NULL
  );

CREATE TABLE IF NOT EXISTS public.user_perks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  perk_id text NOT NULL,
  granted_by_order_id uuid REFERENCES public.store_orders(id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_perks_unique UNIQUE (user_id, perk_id)
);

CREATE INDEX IF NOT EXISTS idx_user_perks_user ON public.user_perks (user_id);

ALTER TABLE public.user_perks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_perks_select_authenticated" ON public.user_perks;
CREATE POLICY "user_perks_select_authenticated"
  ON public.user_perks FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "user_perks_admin_write" ON public.user_perks;
CREATE POLICY "user_perks_admin_write"
  ON public.user_perks FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- Админ подтверждает или отклоняет крипто-оплату и автоматически выдаёт товар
CREATE OR REPLACE FUNCTION public.admin_review_store_order(
  p_order_id uuid,
  p_approve boolean,
  p_comment text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := auth.uid();
  ord record;
  frame_name text;
  next_pro_until timestamptz;
BEGIN
  IF NOT public.is_admin(caller_id) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;

  SELECT * INTO ord FROM public.store_orders WHERE id = p_order_id FOR UPDATE;
  IF ord IS NULL THEN
    RAISE EXCEPTION 'Заказ не найден';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.store_orders
    SET
      status = 'rejected',
      admin_comment = NULLIF(trim(COALESCE(p_comment, '')), ''),
      reviewed_by = caller_id,
      reviewed_at = now()
    WHERE id = p_order_id;

    INSERT INTO public.notifications (user_id, actor_id, type)
    VALUES (ord.user_id, caller_id, 'store');
    RETURN;
  END IF;

  UPDATE public.store_orders
  SET
    status = 'approved',
    admin_comment = NULLIF(trim(COALESCE(p_comment, '')), ''),
    reviewed_by = caller_id,
    reviewed_at = now()
  WHERE id = p_order_id;

  -- Выдаём награду в зависимости от item_id
  IF ord.item_id = 'pro_30d' THEN
    next_pro_until := now() + interval '30 days';
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'pro_30d', ord.id, next_pro_until)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET expires_at = GREATEST(COALESCE(user_perks.expires_at, now()), now()) + interval '30 days',
                  granted_by_order_id = ord.id;

    UPDATE public.profiles
    SET is_pro = true,
        pro_until = GREATEST(COALESCE(pro_until, now()), now()) + interval '30 days',
        supporter_badge = true
    WHERE id = ord.user_id;

  ELSIF ord.item_id = 'pro_forever' THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'pro_forever', ord.id, NULL)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET expires_at = NULL, granted_by_order_id = ord.id;

    UPDATE public.profiles
    SET is_pro = true,
        pro_until = NULL,
        supporter_badge = true
    WHERE id = ord.user_id;

  ELSIF ord.item_id IN ('frame_gold', 'frame_neon', 'frame_emerald', 'frame_fire') THEN
    frame_name := replace(ord.item_id, 'frame_', '');
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, ord.item_id, ord.id, NULL)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET granted_by_order_id = ord.id;

    UPDATE public.profiles
    SET active_frame = frame_name,
        supporter_badge = true
    WHERE id = ord.user_id;

  ELSE
    -- Донат на поддержку проекта
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'supporter', ord.id, NULL)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET granted_by_order_id = ord.id;

    UPDATE public.profiles
    SET supporter_badge = true
    WHERE id = ord.user_id;
  END IF;

  INSERT INTO public.notifications (user_id, actor_id, type)
  VALUES (ord.user_id, caller_id, 'store');
END;
$$;

-- Безопасная смена купленной рамки аватара самим пользователем
CREATE OR REPLACE FUNCTION public.equip_avatar_frame(p_frame text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  has_access boolean := false;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Необходима авторизация';
  END IF;

  IF p_frame IS NULL OR trim(p_frame) = '' THEN
    UPDATE public.profiles SET active_frame = NULL WHERE id = uid;
    RETURN;
  END IF;

  IF p_frame NOT IN ('gold', 'neon', 'emerald', 'fire') THEN
    RAISE EXCEPTION 'Неизвестная рамка аватара';
  END IF;

  SELECT (
    public.is_admin(uid)
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = uid AND is_pro = true AND (pro_until IS NULL OR pro_until > now())
    )
    OR EXISTS (
      SELECT 1 FROM public.user_perks
      WHERE user_id = uid AND perk_id = 'frame_' || p_frame
    )
  ) INTO has_access;

  IF NOT has_access THEN
    RAISE EXCEPTION 'Эта рамка ещё не разблокирована';
  END IF;

  UPDATE public.profiles SET active_frame = p_frame WHERE id = uid;
END;
$$;

-- Включаем Realtime для звонков и заказов магазина
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'call_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.call_sessions;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'store_orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.store_orders;
  END IF;
END $$;
