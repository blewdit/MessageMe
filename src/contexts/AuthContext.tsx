import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getRememberMePreference,
  isSupabaseConfigured,
  setRememberMePreference,
  supabase,
} from '../lib/supabase';
import { fetchProfileById } from '../services/profilesService';
import type { Profile, SavedAccount } from '../types';
import {
  getAskAccountOnStart,
  getSavedAccounts,
  isTabAccountChosen,
  markTabAccountChosen,
  removeSavedAccount,
  setAskAccountOnStart as persistAskOnStart,
  upsertSavedAccount,
} from '../utils/accountsVault';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isPasswordRecovery: boolean;
  rememberMe: boolean;
  savedAccounts: SavedAccount[];
  askAccountOnStart: boolean;
  startupChooserOpen: boolean;
  pendingLoginEmail: string | null;
  setRememberMe: (value: boolean) => void;
  setAskAccountOnStart: (value: boolean) => void;
  dismissStartupChooser: () => void;
  clearPendingLoginEmail: () => void;
  clearPasswordRecovery: () => void;
  refreshProfile: () => Promise<Profile | null>;
  setProfileState: (profile: Profile | null) => void;
  switchAccount: (account: SavedAccount) => Promise<{ ok: boolean; error?: string }>;
  removeAccountFromVault: (userId: string) => void;
  signOut: (options?: { forgetAccount?: boolean }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const [rememberMe, setRememberMeState] = useState<boolean>(() => getRememberMePreference());
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => getSavedAccounts());
  const [askAccountOnStart, setAskOnStartState] = useState<boolean>(() =>
    getAskAccountOnStart()
  );
  const [startupChooserOpen, setStartupChooserOpen] = useState<boolean>(false);
  const [pendingLoginEmail, setPendingLoginEmail] = useState<string | null>(null);

  const inflightProfileRef = useRef<{ userId: string; promise: Promise<Profile | null> } | null>(
    null
  );
  const loadedUserIdRef = useRef<string | null>(null);
  const startupCheckedRef = useRef(false);

  const syncAccountToVault = useCallback(
    (activeSession: Session | null, activeProfile: Profile | null, shouldRemember: boolean) => {
      if (!shouldRemember || !activeSession?.user || !activeSession.refresh_token) return;
      const email = activeSession.user.email || '';
      if (!email) return;

      const updated = upsertSavedAccount({
        userId: activeSession.user.id,
        email,
        fullName: activeProfile?.full_name || email.split('@')[0] || 'Пользователь',
        username: activeProfile?.username || null,
        avatarUrl: activeProfile?.avatar_url || null,
        accessToken: activeSession.access_token,
        refreshToken: activeSession.refresh_token,
        savedAt: Date.now(),
      });
      setSavedAccounts(updated);
    },
    []
  );

  const loadOrCreateProfile = useCallback(
    async (userId: string, force = false): Promise<Profile | null> => {
      if (!supabase) return null;

      if (!force && inflightProfileRef.current?.userId === userId) {
        return inflightProfileRef.current.promise;
      }

      const task = (async (): Promise<Profile | null> => {
        try {
          const existing = await fetchProfileById(userId);
          if (existing) {
            loadedUserIdRef.current = userId;
            setProfile(existing);
            return existing;
          }

          const { data: inserted, error } = await supabase
            .from('profiles')
            .upsert({ id: userId, full_name: '', onboarding_completed: false }, { onConflict: 'id' })
            .select('*')
            .single();

          if (error) {
            console.error('Ошибка инициализации профиля:', error);
            return null;
          }
          const created = inserted as Profile;
          loadedUserIdRef.current = userId;
          setProfile(created);
          return created;
        } catch (err) {
          console.error('Ошибка загрузки профиля:', err);
          return null;
        } finally {
          if (inflightProfileRef.current?.userId === userId) {
            inflightProfileRef.current = null;
          }
        }
      })();

      inflightProfileRef.current = { userId, promise: task };
      return task;
    },
    []
  );

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        const {
          data: { session: initialSession },
        } = await client.auth.getSession();

        if (!mounted) return;
        setSession(initialSession);

        if (initialSession?.user) {
          const loaded = await loadOrCreateProfile(initialSession.user.id);
          if (mounted) {
            syncAccountToVault(initialSession, loaded, getRememberMePreference());
            if (!startupCheckedRef.current) {
              startupCheckedRef.current = true;
              const vault = getSavedAccounts();
              if (vault.length >= 2 && getAskAccountOnStart() && !isTabAccountChosen()) {
                setStartupChooserOpen(true);
              } else {
                markTabAccountChosen();
              }
            }
          }
        }
      } catch (err) {
        console.error('Ошибка проверки сессии:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (nextSession?.user) {
        const uid = nextSession.user.id;
        // На TOKEN_REFRESHED не перезапрашиваем профиль заново, только обновляем токен в хранилище
        if (event === 'TOKEN_REFRESHED' && loadedUserIdRef.current === uid) {
          syncAccountToVault(nextSession, null, getRememberMePreference());
          return;
        }

        loadOrCreateProfile(uid).then((loaded) => {
          if (mounted) {
            syncAccountToVault(nextSession, loaded, getRememberMePreference());
          }
        });
      } else {
        loadedUserIdRef.current = null;
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadOrCreateProfile, syncAccountToVault]);

  // Синхронизируем обновлённый профиль в сохранённом аккаунте (имя, username, аватар)
  useEffect(() => {
    if (session && profile) {
      syncAccountToVault(session, profile, rememberMe);
    }
  }, [session, profile, rememberMe, syncAccountToVault]);

  const setRememberMe = useCallback(
    (value: boolean) => {
      setRememberMeState(value);
      setRememberMePreference(value);
      if (!value && session?.user) {
        const nextList = removeSavedAccount(session.user.id);
        setSavedAccounts(nextList);
      } else if (value && session?.user) {
        syncAccountToVault(session, profile, true);
      }
    },
    [session, profile, syncAccountToVault]
  );

  const setAskAccountOnStart = useCallback((value: boolean) => {
    setAskOnStartState(value);
    persistAskOnStart(value);
  }, []);

  const dismissStartupChooser = useCallback(() => {
    markTabAccountChosen();
    setStartupChooserOpen(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return null;
    return loadOrCreateProfile(session.user.id, true);
  }, [session?.user, loadOrCreateProfile]);

  const switchAccount = useCallback(
    async (account: SavedAccount): Promise<{ ok: boolean; error?: string }> => {
      if (!supabase) return { ok: false, error: 'База данных не настроена' };

      // Сохраняем текущую активную сессию перед переключением
      if (session?.user && getRememberMePreference()) {
        syncAccountToVault(session, profile, true);
      }

      try {
        const { data, error } = await supabase.auth.setSession({
          access_token: account.accessToken,
          refresh_token: account.refreshToken,
        });

        if (error || !data.session) {
          throw error || new Error('Сессия истекла');
        }

        // После переключения включаем "Запомнить меня", чтобы оба твинка оставались в быстром доступе
        setRememberMeState(true);
        setRememberMePreference(true);

        setSession(data.session);
        const nextProfile = await loadOrCreateProfile(data.session.user.id, true);
        syncAccountToVault(data.session, nextProfile, true);
        markTabAccountChosen();
        setStartupChooserOpen(false);
        return { ok: true };
      } catch {
        // Если токен истёк — переходим на вход с предзаполненным email
        setPendingLoginEmail(account.email);
        const next = removeSavedAccount(account.userId);
        setSavedAccounts(next);
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        loadedUserIdRef.current = null;
        setSession(null);
        setProfile(null);
        setStartupChooserOpen(false);
        return {
          ok: false,
          error: `Сессия аккаунта ${account.email} истекла. Введите пароль для повторного входа.`,
        };
      }
    },
    [session, profile, loadOrCreateProfile, syncAccountToVault]
  );

  const removeAccountFromVault = useCallback((userId: string) => {
    const next = removeSavedAccount(userId);
    setSavedAccounts(next);
  }, []);

  const signOut = useCallback(
    async (options?: { forgetAccount?: boolean }) => {
      if (!supabase) return;
      const shouldForget = options?.forgetAccount ?? !getRememberMePreference();

      if (session?.user) {
        if (shouldForget) {
          setSavedAccounts(removeSavedAccount(session.user.id));
        } else {
          syncAccountToVault(session, profile, true);
        }
      }

      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      loadedUserIdRef.current = null;
      setSession(null);
      setProfile(null);
      setIsPasswordRecovery(false);
      setStartupChooserOpen(false);
    },
    [session, profile, syncAccountToVault]
  );

  const clearPendingLoginEmail = useCallback(() => {
    setPendingLoginEmail(null);
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        isPasswordRecovery,
        rememberMe,
        savedAccounts,
        askAccountOnStart,
        startupChooserOpen,
        pendingLoginEmail,
        setRememberMe,
        setAskAccountOnStart,
        dismissStartupChooser,
        clearPendingLoginEmail,
        clearPasswordRecovery,
        refreshProfile,
        setProfileState: setProfile,
        switchAccount,
        removeAccountFromVault,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth должен использоваться внутри AuthProvider');
  return ctx;
}
