import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchProfileById } from '../services/profilesService';
import type { Profile } from '../types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  refreshProfile: () => Promise<Profile | null>;
  setProfileState: (profile: Profile | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const loadOrCreateProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    if (!supabase) return null;
    try {
      const existing = await fetchProfileById(userId);
      if (existing) {
        setProfile(existing);
        return existing;
      }
      // На случай, если профиль ещё не создан триггером
      const { data: inserted, error } = await supabase
        .from('profiles')
        .upsert({ id: userId, full_name: '', onboarding_completed: false }, { onConflict: 'id' })
        .select('*')
        .single();

      if (error) {
        console.error('Ошибка инициализации профиля:', error);
        return null;
      }
      setProfile(inserted as Profile);
      return inserted as Profile;
    } catch (err) {
      console.error('Ошибка загрузки профиля:', err);
      return null;
    }
  }, []);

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
          await loadOrCreateProfile(initialSession.user.id);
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
        loadOrCreateProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadOrCreateProfile]);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return null;
    return loadOrCreateProfile(session.user.id);
  }, [session?.user, loadOrCreateProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setIsPasswordRecovery(false);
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
        clearPasswordRecovery,
        refreshProfile,
        setProfileState: setProfile,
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
