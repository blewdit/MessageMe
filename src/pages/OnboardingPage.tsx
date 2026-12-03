import React, { useEffect, useState } from 'react';
import { Camera, Check, Loader2, LogOut, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isUsernameAvailable, updateProfile } from '../services/profilesService';
import { uploadImage } from '../services/storageService';
import { BrandLogo } from '../components/BrandLogo';
import { Avatar } from '../components/Avatar';
import { translateError } from '../utils/errors';
import {
  normalizeUsername,
  validateFullName,
  validateImageFile,
  validateUsername,
} from '../utils/validators';

export function OnboardingPage() {
  const { user, profile, setProfileState, signOut } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(profile?.avatar_url || null);

  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameFree, setUsernameFree] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!normalized || validateUsername(normalized)) {
      setUsernameFree(null);
      setCheckingUsername(false);
      return;
    }

    let cancelled = false;
    setCheckingUsername(true);
    const timer = window.setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(normalized, user?.id);
        if (!cancelled) {
          setUsernameFree(available);
        }
      } catch {
        if (!cancelled) setUsernameFree(null);
      } finally {
        if (!cancelled) setCheckingUsername(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, user?.id]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file, 5);
    if (err) {
      showToast(err, 'error');
      return;
    }
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorText(null);

    const nameErr = validateFullName(fullName);
    if (nameErr) {
      setErrorText(nameErr);
      return;
    }

    const normalized = normalizeUsername(username);
    const userErr = validateUsername(normalized);
    if (userErr) {
      setErrorText(userErr);
      return;
    }

    if (usernameFree === false) {
      setErrorText('Это имя пользователя уже занято');
      return;
    }

    setSubmitting(true);
    try {
      let avatarUrl = profile?.avatar_url ?? null;
      if (avatarFile) {
        avatarUrl = await uploadImage('avatars', user.id, avatarFile, 5);
      }

      const updated = await updateProfile(user.id, {
        full_name: fullName,
        username: normalized,
        bio,
        avatar_url: avatarUrl,
        onboarding_completed: true,
      });

      setProfileState(updated);
      showToast('Профиль создан! Добро пожаловать в MessageMe', 'success');
    } catch (err) {
      setErrorText(translateError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const usernameValidationMsg = username ? validateUsername(username) : null;

  return (
    <div className="min-h-screen bg-[#F6F6F8] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-neutral-200/90 shadow-sm p-6 sm:p-9">
        <div className="flex items-center justify-between">
          <BrandLogo size="md" />
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-[#141416] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Выйти
          </button>
        </div>

        <h1 className="mt-7 text-2xl font-extrabold text-[#141416]">
          Создание вашего профиля
        </h1>
        <p className="mt-1.5 text-sm text-neutral-500">
          Расскажите о себе, чтобы друзья могли легко найти вас в MessageMe.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {errorText && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {errorText}
            </div>
          )}

          {/* Загрузка аватара */}
          <div className="flex items-center gap-4">
            <div className="relative">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Предпросмотр аватара"
                  className="w-20 h-20 rounded-full object-cover border border-neutral-200"
                />
              ) : (
                <Avatar name={fullName} username={username} size="xl" className="!w-20 !h-20" />
              )}
              <label className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#FF5238] hover:bg-[#EB3B22] text-white flex items-center justify-center shadow-md cursor-pointer transition-colors">
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#141416]">Фотография профиля</p>
              <p className="text-xs text-neutral-500 mt-0.5">JPEG, PNG или WebP до 5 МБ</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Имя и фамилия *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Например, Анна Соколова"
              maxLength={80}
              className="w-full h-11 px-3.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Уникальный username *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-neutral-400">
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                placeholder="anna_sokolova"
                maxLength={24}
                className="w-full h-11 pl-8 pr-10 rounded-xl border border-neutral-200 text-sm font-mono focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
                required
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {checkingUsername && <Loader2 className="w-4 h-4 animate-spin text-neutral-400" />}
                {!checkingUsername && usernameFree === true && !usernameValidationMsg && (
                  <Check className="w-4 h-4 text-emerald-600" />
                )}
                {!checkingUsername && usernameFree === false && (
                  <X className="w-4 h-4 text-red-600" />
                )}
              </div>
            </div>
            {usernameValidationMsg ? (
              <p className="mt-1 text-xs text-red-600">{usernameValidationMsg}</p>
            ) : usernameFree === true ? (
              <p className="mt-1 text-xs text-emerald-600">Имя пользователя свободно</p>
            ) : usernameFree === false ? (
              <p className="mt-1 text-xs text-red-600">Это имя пользователя уже занято</p>
            ) : (
              <p className="mt-1 text-xs text-neutral-400">
                От 3 до 24 символов: латинские буквы, цифры и _
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-neutral-700">О себе</label>
              <span className="text-[11px] text-neutral-400 tabular-nums">{bio.length}/300</span>
            </div>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Чем вы увлекаетесь, о чём пишете..."
              maxLength={300}
              rows={3}
              className="w-full p-3.5 rounded-xl border border-neutral-200 text-sm resize-none focus:outline-none focus:border-[#FF5238] focus:ring-2 focus:ring-[#FF5238]/15"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || checkingUsername || usernameFree === false}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Завершить настройку и войти
          </button>
        </form>
      </div>
    </div>
  );
}
