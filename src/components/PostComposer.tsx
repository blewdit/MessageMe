import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Send, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { createPost } from '../services/postsService';
import { uploadImage } from '../services/storageService';
import type { Post } from '../types';
import { Avatar } from './Avatar';
import { translateError } from '../utils/errors';
import { validateImageFile } from '../utils/validators';

interface PostComposerProps {
  onCreated: (post: Post) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export function PostComposer({
  onCreated,
  placeholder = 'Поделитесь мыслями, новостью или фотографией...',
  autoFocus = false,
}: PostComposerProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!user || !profile) return null;

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !imageFile) {
      showToast('Добавьте текст или прикрепите изображение', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | null = null;
      if (imageFile) {
        imageUrl = await uploadImage('post-images', user.id, imageFile, 8);
      }

      const created = await createPost({
        authorId: user.id,
        content,
        imageUrl,
      });

      setContent('');
      clearImage();
      onCreated(created);
      showToast('Публикация добавлена', 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-neutral-200/80 p-4 sm:p-5"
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
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={placeholder}
            maxLength={2000}
            rows={3}
            autoFocus={autoFocus}
            className="w-full text-[15px] text-[#141416] placeholder:text-neutral-400 bg-transparent resize-none focus:outline-none leading-relaxed"
          />

          {imagePreview && (
            <div className="relative mt-2 rounded-xl overflow-hidden border border-neutral-200 max-h-72 bg-neutral-50">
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
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-neutral-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleSelectImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-neutral-600 hover:text-[#FF5238] hover:bg-[#FFF2EF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Фото</span>
          </button>
          <span className="text-xs text-neutral-400 tabular-nums">
            {content.length}/2000
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting || (!content.trim() && !imageFile)}
          className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#FF5238] to-[#FF7A2F] hover:from-[#EB3B22] hover:to-[#FF661A] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>Опубликовать</span>
        </button>
      </div>
    </form>
  );
}
