import { requireSupabase } from '../lib/supabase';
import { validateAudioFile, validateImageFile } from '../utils/validators';

export type StorageBucket = 'avatars' | 'covers' | 'post-images' | 'chat-images' | 'audio-files';

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export async function uploadImage(
  bucket: Exclude<StorageBucket, 'audio-files'>,
  userId: string,
  file: File,
  maxSizeMb = bucket === 'avatars' ? 5 : 8
): Promise<string> {
  const validationError = validateImageFile(file, maxSizeMb);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const extFromName = file.name.split('.').pop()?.toLowerCase();
  const ext =
    EXT_MAP[file.type] ||
    (extFromName && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extFromName)
      ? extFromName === 'jpeg'
        ? 'jpg'
        : extFromName
      : 'jpg');
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const path = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type || (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg'),
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadAudio(
  userId: string,
  file: File
): Promise<{ url: string; title: string }> {
  const validationError = validateAudioFile(file, 15);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.mp3`;
  const path = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabase.storage
    .from('audio-files')
    .upload(path, file, {
      cacheControl: '3600',
      contentType: 'audio/mpeg',
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from('audio-files').getPublicUrl(path);
  const cleanTitle = file.name.replace(/\.mp3$/i, '').trim() || 'Аудиозапись';
  return { url: data.publicUrl, title: cleanTitle.slice(0, 120) };
}
