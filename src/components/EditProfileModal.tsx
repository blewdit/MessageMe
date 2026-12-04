import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isUsernameAvailable, updateProfile } from '../services/profilesService';
import { uploadImage } from '../services/storageService';
import type { Profile } from '../types';
import { Avatar } from './Avatar';
import { translateError } from '../utils/errors';
import {
  isSafeHttpUrl,
  normalizeUsername,
  validateFullName,
  validateImageFile,
  validateUsername,
} from '../utils/validators';

interface EditProfileModalProps {
  open: boolean;
  profile: Profile;
  onClose: () => void;
  onUpdated: (updated: Profile) => void;
}

export function EditProfileModal({
  open,
  profile,
  onClose,
  onUpdated,
}: EditProfileModalProps) {
  const { user, setProfileState } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username || '');
  const [bio, setBio] = useState(profile.bio || '');

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(profile.avatar_url);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(profile.cover_url);

  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameFree, setUsernameFree] = useState<boolean | null>(true);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFullName(profile.full_name);
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setAvatarFile(null);
    setAvatarPreview(profile.avatar_url);
    setCoverFile(null);
    setCoverPreview(profile.cover_url);
    setErrorText(null);
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeUsername(username);
    if (!normalized || validateUsername(normalized)) {
      setUsernameFree(null);
      return;
    }
    if (normalized === (profile.username || '').toLowerCase()) {
      setUsernameFree(true);
      setCheckingUsername(false);
      return;
    }

    let cancelled = false;
    setCheckingUsername(true);
    const timer = window.setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(normalized, user?.id);
        if (!cancelled) setUsernameFree(available);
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
  }, [open, username, profile.username, user?.id]);

  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) return;
    const maxMb = kind === 'avatar' ? 5 : 8;
    const err = validateImageFile(file, maxMb);
    if (err) {
      showToast(err, 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      if (kind === 'avatar') {
        setAvatarFile(file);
        setAvatarPreview(reader.result);
      } else {
        setCoverFile(file);
        setCoverPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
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

    setSaving(true);
    try {
      let avatarUrl = profile.avatar_url;
      let coverUrl = profile.cover_url;

      if (avatarFile) {
        avatarUrl = await uploadImage('avatars', user.id, avatarFile, 5);
      }
      if (coverFile) {
        coverUrl = await uploadImage('covers', user.id, coverFile, 8);
      }

      const updated = await updateProfile(user.id, {
        full_name: fullName,
        username: normalized,
        bio,
        avatar_url: avatarUrl,
        cover_url: coverUrl,
        onboarding_completed: true,
      });

      setProfileState(updated);
      onUpdated(updated);
      showToast('Профиль обновлён', 'success');
      onClose();
    } catch (err) {
      setErrorText(translateError(err));
    } finally {
      setSaving(false);
    }
  };

  const usernameMsg = username ? validateUsername(username) : null;
  const resolvedCover = coverPreview?.startsWith('data:image/')
    ? coverPreview
    : resolveMediaUrl(coverPreview);
  const safeCover =
    resolvedCover && (resolvedCover.startsWith('data:image/') || isSafeHttpUrl(resolvedCover))
      ? resolvedCover
      : null;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Редактировать профиль
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto thin-scrollbar">
              {/* Обложка */}
              <div className="relative h-36 bg-gradient-to-br from-slate-100 via-[#FFF3EF] to-slate-100 dark:from-slate-800 dark:via-slate-800/90 dark:to-slate-900">
                {safeCover && (
                  <img
                    src={safeCover}
                    alt="Обложка профиля"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-slate-950/15 flex items-center justify-center">
                  <label className="h-10 px-3.5 rounded-xl bg-slate-950/65 hover:bg-slate-950/80 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors backdrop-blur-xs">
                    <ImageIcon className="w-4 h-4" />
                    <span>Изменить обложку</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleFileSelect(e, 'cover')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="px-5 pb-6">
                {/* Аватар */}
                <div className="-mt-11 mb-5 relative inline-block">
                  {avatarPreview && avatarPreview.startsWith('data:image/') ? (
                    <img
                      src={avatarPreview}
                      alt="Аватар"
                      className="w-20 h-20 rounded-full object-cover ring-4 ring-white dark:ring-slate-900 shadow-sm"
                    />
                  ) : (
                    <Avatar
                      src={avatarPreview}
                      name={fullName}
                      username={username}
                      size="xl"
                      className="!w-20 !h-20 ring-4 ring-white dark:ring-slate-900 shadow-sm"
                    />
                  )}
                  <label className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900 cursor-pointer shadow-sm transition-colors">
                    <Camera className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => handleFileSelect(e, 'avatar')}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-4">
                  {errorText && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                      {errorText}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Имя и фамилия
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      maxLength={80}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Username
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-400 dark:text-slate-500">
                        @
                      </span>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                        maxLength={24}
                        className="w-full h-11 pl-8 pr-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                        required
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        {checkingUsername && (
                          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                        )}
                        {!checkingUsername && usernameFree === true && !usernameMsg && (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                        {!checkingUsername && usernameFree === false && (
                          <X className="w-4 h-4 text-red-600 dark:text-red-400" />
                        )}
                      </div>
                    </div>
                    {usernameMsg ? (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{usernameMsg}</p>
                    ) : usernameFree === false ? (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        Это имя пользователя уже занято
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Описание профиля
                      </label>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                        {bio.length}/300
                      </span>
                    </div>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      maxLength={300}
                      rows={3}
                      placeholder="Расскажите о себе..."
                      className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 focus:ring-2 focus:ring-[#FF5238]/15 dark:focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-end gap-2.5 pb-[env(safe-area-inset-bottom)]">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={saving}
                    className="h-11 px-4 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 dark:text-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={saving || checkingUsername || usernameFree === false}
                    className="h-11 px-5 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Сохранить изменения
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
