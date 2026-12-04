import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Megaphone,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { resolveMediaUrl } from '../lib/supabase';
import {
  createChannel,
  deleteChannel,
  isChannelHandleAvailable,
  updateChannel,
} from '../services/channelsService';
import { uploadImage } from '../services/storageService';
import type { Channel } from '../types';
import { Avatar } from './Avatar';
import { ConfirmModal } from './ConfirmModal';
import { translateError } from '../utils/errors';
import {
  isSafeHttpUrl,
  normalizeChannelHandle,
  validateChannelHandle,
  validateChannelTitle,
  validateImageFile,
} from '../utils/validators';

interface ChannelFormModalProps {
  open: boolean;
  initialChannel?: Channel | null;
  onClose: () => void;
  onSaved: (channel: Channel, isNew: boolean) => void;
  onDeleted?: (channelId: string) => void;
}

export function ChannelFormModal({
  open,
  initialChannel,
  onClose,
  onSaved,
  onDeleted,
}: ChannelFormModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isEdit = Boolean(initialChannel);

  const [title, setTitle] = useState('');
  const [handle, setHandle] = useState('');
  const [description, setDescription] = useState('');
  const [allowComments, setAllowComments] = useState(true);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const [checkingHandle, setCheckingHandle] = useState(false);
  const [handleAvailable, setHandleAvailable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialChannel) {
      setTitle(initialChannel.title);
      setHandle(initialChannel.handle);
      setDescription(initialChannel.description);
      setAllowComments(initialChannel.allow_comments);
      setAvatarUrl(initialChannel.avatar_url);
      setCoverUrl(initialChannel.cover_url);
    } else {
      setTitle('');
      setHandle('');
      setDescription('');
      setAllowComments(true);
      setAvatarUrl(null);
      setCoverUrl(null);
    }
    setAvatarFile(null);
    setCoverFile(null);
    setAvatarPreview(null);
    setCoverPreview(null);
    setHandleAvailable(null);
    setCheckingHandle(false);
  }, [open, initialChannel]);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeChannelHandle(handle);
    if (!normalized || validateChannelHandle(normalized)) {
      setHandleAvailable(null);
      setCheckingHandle(false);
      return;
    }
    if (initialChannel && normalized === initialChannel.handle.toLowerCase()) {
      setHandleAvailable(true);
      setCheckingHandle(false);
      return;
    }

    let cancelled = false;
    setCheckingHandle(true);
    const timer = window.setTimeout(async () => {
      try {
        const available = await isChannelHandleAvailable(normalized, initialChannel?.id);
        if (!cancelled) setHandleAvailable(available);
      } catch {
        if (!cancelled) setHandleAvailable(null);
      } finally {
        if (!cancelled) setCheckingHandle(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, handle, initialChannel]);

  const handleSelectAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) return;
    const err = validateImageFile(file, 5);
    if (err) {
      showToast(err, 'error');
      e.target.value = '';
      return;
    }
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) return;
    const err = validateImageFile(file, 8);
    if (err) {
      showToast(err, 'error');
      e.target.value = '';
      return;
    }
    setCoverFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCoverPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;

    const titleErr = validateChannelTitle(title);
    if (titleErr) {
      showToast(titleErr, 'error');
      return;
    }
    const handleErr = validateChannelHandle(handle);
    if (handleErr) {
      showToast(handleErr, 'error');
      return;
    }
    if (handleAvailable === false) {
      showToast('Этот адрес канала уже занят', 'error');
      return;
    }

    setSaving(true);
    try {
      let nextAvatarUrl = avatarUrl;
      let nextCoverUrl = coverUrl;

      if (avatarFile) {
        nextAvatarUrl = await uploadImage('avatars', user.id, avatarFile, 5);
      }
      if (coverFile) {
        nextCoverUrl = await uploadImage('covers', user.id, coverFile, 8);
      }

      if (initialChannel) {
        const updated = await updateChannel({
          channelId: initialChannel.id,
          currentUserId: user.id,
          title,
          handle,
          description,
          avatarUrl: nextAvatarUrl,
          coverUrl: nextCoverUrl,
          allowComments,
        });
        showToast('Настройки канала обновлены', 'success');
        onSaved(updated, false);
      } else {
        const created = await createChannel({
          ownerId: user.id,
          title,
          handle,
          description,
          avatarUrl: nextAvatarUrl,
          coverUrl: nextCoverUrl,
          allowComments,
        });
        showToast('Канал создан', 'success');
        onSaved(created, true);
      }
      onClose();
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialChannel || deleting) return;
    setDeleting(true);
    try {
      await deleteChannel(initialChannel.id);
      setConfirmDeleteOpen(false);
      showToast('Канал удалён', 'info');
      onDeleted?.(initialChannel.id);
      onClose();
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const resolvedCover = resolveMediaUrl(coverUrl);
  const validCover = coverPreview
    ? coverPreview
    : isSafeHttpUrl(resolvedCover)
      ? resolvedCover
      : null;
  const handleErrorMsg = handle.trim() ? validateChannelHandle(handle) : null;

  return (
    <>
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
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF2EF] dark:bg-blue-500/15 text-[#FF5238] dark:text-blue-400 flex items-center justify-center">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isEdit ? 'Управление каналом' : 'Создать канал'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть"
                  className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5"
              >
                {/* Обложка и аватар канала */}
                <div>
                  <div className="relative h-28 rounded-2xl overflow-hidden bg-gradient-to-br from-[#FF5238]/20 via-[#FF7A2F]/15 to-amber-100/60 dark:from-blue-600/25 dark:via-indigo-600/20 dark:to-slate-800 border border-neutral-200/80 dark:border-slate-700/80">
                    {validCover && (
                      <img
                        src={validCover}
                        alt="Обложка канала"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        className="h-8 px-2.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Обложка</span>
                      </button>
                      {validCover && (
                        <button
                          type="button"
                          onClick={() => {
                            setCoverFile(null);
                            setCoverPreview(null);
                            setCoverUrl(null);
                            if (coverInputRef.current) coverInputRef.current.value = '';
                          }}
                          aria-label="Удалить обложку"
                          className="w-8 h-8 rounded-lg bg-black/55 hover:bg-red-600 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="-mt-8 ml-4 flex items-end gap-3 relative z-10">
                    <div className="relative">
                      {avatarPreview ? (
                        <div className="w-16 h-16 rounded-full overflow-hidden ring-4 ring-white dark:ring-slate-900 bg-white dark:bg-slate-900 border border-[#FF5238]/15 dark:border-blue-500/25">
                          <img
                            src={avatarPreview}
                            alt="Предпросмотр аватара канала"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <Avatar
                          src={avatarUrl}
                          name={title || 'Канал'}
                          username={handle || 'channel'}
                          size="lg"
                          className="ring-4 ring-white dark:ring-slate-900 bg-white dark:bg-slate-900"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        aria-label="Загрузить аватар канала"
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#FF5238] dark:bg-blue-600 text-white flex items-center justify-center shadow-md hover:opacity-90 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {(avatarPreview || avatarUrl) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarFile(null);
                          setAvatarPreview(null);
                          setAvatarUrl(null);
                          if (avatarInputRef.current) avatarInputRef.current.value = '';
                        }}
                        className="mb-1 text-xs font-medium text-neutral-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer"
                      >
                        Убрать фото
                      </button>
                    )}
                  </div>

                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleSelectAvatar}
                    className="hidden"
                  />
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleSelectCover}
                    className="hidden"
                  />
                </div>

                {/* Название */}
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-slate-300 mb-1.5">
                    Название канала
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Например: Записки разработчика"
                    maxLength={80}
                    required
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500"
                  />
                </div>

                {/* Короткий адрес */}
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-slate-300 mb-1.5">
                    Короткая ссылка канала
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-neutral-400 dark:text-slate-500">
                      @
                    </span>
                    <input
                      type="text"
                      value={handle}
                      onChange={(e) =>
                        setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30))
                      }
                      placeholder="my_channel"
                      maxLength={30}
                      required
                      className="w-full h-11 pl-8 pr-9 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm font-mono text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      {checkingHandle ? (
                        <Loader2 className="w-4 h-4 animate-spin text-neutral-400" />
                      ) : handleAvailable === true ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : handleAvailable === false ? (
                        <X className="w-4 h-4 text-red-500" />
                      ) : null}
                    </div>
                  </div>
                  {handleErrorMsg ? (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      {handleErrorMsg}
                    </p>
                  ) : handleAvailable === false ? (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      Этот адрес уже занят другим каналом
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-neutral-400 dark:text-slate-500">
                      Латинские буквы, цифры и _, от 3 до 30 символов
                    </p>
                  )}
                </div>

                {/* Описание */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-neutral-600 dark:text-slate-300">
                      Описание
                    </label>
                    <span className="text-[11px] text-neutral-400 dark:text-slate-500 tabular-nums">
                      {description.length}/400
                    </span>
                  </div>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Расскажите, о чём этот канал и что здесь публикуется..."
                    rows={3}
                    maxLength={400}
                    className="w-full p-3.5 rounded-xl bg-[#F6F6F8] dark:bg-slate-800 text-sm text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-[#FF5238]/20 dark:focus:ring-blue-500/25 border border-transparent focus:border-[#FF5238] dark:focus:border-blue-500 resize-none"
                  />
                </div>

                {/* Комментарии */}
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F6F6F8] dark:bg-slate-800/80 cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#141416] dark:text-slate-100">
                      Разрешить комментарии
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Читатели смогут обсуждать ваши посты в канале
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowComments}
                    onChange={(e) => setAllowComments(e.target.checked)}
                    className="w-5 h-5 accent-[#FF5238] dark:accent-blue-600 rounded cursor-pointer shrink-0"
                  />
                </label>

                <div className="pt-2 flex items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)]">
                  {isEdit ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="h-11 px-3.5 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Удалить канал</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Отмена
                    </button>
                    <button
                      type="submit"
                      disabled={saving || checkingHandle || handleAvailable === false}
                      className="h-11 px-5 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{isEdit ? 'Сохранить' : 'Создать канал'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Удалить канал?"
        description="Канал, все его публикации, комментарии и подписчики будут удалены без возможности восстановления."
        confirmLabel="Удалить канал"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
