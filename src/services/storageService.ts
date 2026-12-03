import { requireSupabase } from '../lib/supabase';
import { validateImageFile } from '../utils/validators';

export type StorageBucket = 'avatars' | 'covers' | 'post-images' | 'chat-images';

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export async function uploadImage(
  bucket: StorageBucket,
  userId: string,
  file: File,
  maxSizeMb = bucket === 'avatars' ? 5 : 8
): Promise<string> {
  const validationError = validateImageFile(file, maxSizeMb);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const ext = EXT_MAP[file.type] || 'jpg';
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const path = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}
