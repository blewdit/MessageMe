import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Image as ImageIcon, Loader2, Music, Send, Smile, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { createPost } from '../services/postsService';
import { uploadAudio, uploadImage } from '../services/storageService';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import { translateError } from '../utils/errors';
import { validateAudioFile, validateImageFile } from '../utils/validators';

interface PostComposerProps {
  onCreated: (post: Post) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export function PostComposer({
  onCreated,
  placeholder = 'Поделитесь мыслями, фото или MP3-треком...',
  autoFocus = false,
}: PostComposerProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!user || !profile) return null;

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) return;
    const err = validateImageFile(file, 8);
    if (err) {
      showToast(err, 'error');
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImagePreview(reader.result);
    };
    reader.readAsDataURL(file);
    // Возвращаем фокус в текстовое поле, чтобы Enter не открывал снова выбор файла
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleSelectAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.blur();
    if (!file) return;
    const err = validateAudioFile(file, 15);
    if (err) {
      showToast(err, 'error');
      return;
    }
    setAudioFile(file);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const clearAudio = () => {
    setAudioFile(null);
    if (audioInputRef.current) audioInputRef.current.value = '';
  };

  const submitPost = async () => {
    if (submitting) return;
    if (!content.trim() && !imageFile && !audioFile) {
      showToast('Добавьте текст, фото или MP3-файл', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | null = null;
      let audioUrl: string | null = null;
      let audioTitle: string | null = null;

      if (imageFile) {
        imageUrl = await uploadImage('post-images', user.id, imageFile, 8);
      }
      if (audioFile) {
        const uploadedAudio = await uploadAudio(user.id, audioFile);
        audioUrl = uploadedAudio.url;
        audioTitle = uploadedAudio.title;
      }

      const created = await createPost({
        authorId: user.id,
        content,
        imageUrl,
        audioUrl,
        audioTitle,
      });

      setContent('');
      clearImage();
      clearAudio();
      onCreated(created);
      showToast('Публикация добавлена', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitPost();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!e.shiftKey && !content.trim() && (imageFile || audioFile)))) {
      e.preventDefault();
      submitPost();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <Avatar
          src={profile.avatar_url}
          name={profile.full_name}
          username={profile.username}
          size="md"
        />
        <div className="flex-1 min-w-0">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder={placeholder}
            maxLength={2000}
            rows={3}
            autoFocus={autoFocus}
            className="w-full text-[15px] text-[#141416] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 bg-transparent resize-none focus:outline-none leading-relaxed"
          />

          {imagePreview && (
            <div className="relative mt-2 rounded-xl overflow-hidden border border-neutral-200 dark:border-slate-700 max-h-72 bg-neutral-50 dark:bg-slate-800">
              <img
                src={imagePreview}
                alt="Предпросмотр вложения"
                className="w-full max-h-72 object-cover"
              />
              <button
                type="button"
                onClick={clearImage}
                aria-label="Убрать изображение"
                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {audioFile && (
            <div className="mt-2 rounded-xl border border-neutral-200 dark:border-slate-700 bg-[#F6F6F8] dark:bg-slate-800/80 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FFF2EF] dark:bg-blue-950/80 text-[#FF5238] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Music className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#141416] dark:text-slate-100 truncate">
                    {audioFile.name}
                  </p>
                  <p className="text-[11px] text-neutral-400 dark:text-slate-400 tabular-nums">
                    {(audioFile.size / (1024 * 1024)).toFixed(2)} МБ · MP3
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearAudio}
                aria-label="Убрать аудиофайл"
                className="w-7 h-7 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-200/60 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 sm:gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleSelectImage}
            tabIndex={-1}
            className="hidden"
          />
          <input
            ref={audioInputRef}
            type="file"
            accept=".mp3,audio/mpeg,audio/mp3"
            onChange={handleSelectAudio}
            tabIndex={-1}
            className="hidden"
          />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-slate-300 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-950/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Фото</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-slate-300 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-950/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Music className="w-4 h-4" />
            <span>MP3</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label="Добавить смайлик"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-slate-300 hover:text-[#FF5238] dark:hover:text-blue-400 hover:bg-[#FFF2EF] dark:hover:bg-blue-950/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Smile className="w-4 h-4" />
            </button>
            <EmojiPickerPopover
              open={emojiOpen}
              onClose={() => setEmojiOpen(false)}
              onSelect={(em) => {
                setContent((prev) => prev + em);
                window.setTimeout(() => textareaRef.current?.focus(), 0);
              }}
              align="left"
            />
          </div>

          <span className="text-xs text-neutral-400 dark:text-slate-500 tabular-nums ml-1">
            {content.length}/2000
          </span>
        </div>

        <motion.button
          whileTap={{ scale: 0.96 }}
          type="submit"
          disabled={submitting || (!content.trim() && !imageFile && !audioFile)}
          className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] dark:from-blue-600 dark:to-blue-500 hover:opacity-95 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>Опубликовать</span>
        </motion.button>
      </div>
    </form>
  );
}
