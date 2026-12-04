import { requireSupabase } from '../lib/supabase';
import {
  validateAudioFile,
  validateImageFile,
  validateVideoFile,
  validateVideoNoteBlob,
  validateVoiceBlob,
} from '../utils/validators';

export type StorageBucket =
  | 'avatars'
  | 'covers'
  | 'post-images'
  | 'chat-images'
  | 'audio-files'
  | 'voice-notes'
  | 'video-notes'
  | 'reels-videos';

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export async function uploadImage(
  bucket: 'avatars' | 'covers' | 'post-images' | 'chat-images',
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
      contentType:
        file.type ||
        (ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'gif'
              ? 'image/gif'
              : 'image/jpeg'),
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

export async function uploadVoiceNote(
  userId: string,
  blob: Blob
): Promise<string> {
  const validationError = validateVoiceBlob(blob, 10);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const baseMime = (blob.type || 'audio/webm').split(';')[0].trim();
  const ext = baseMime.includes('mp4')
    ? 'm4a'
    : baseMime.includes('ogg')
      ? 'ogg'
      : baseMime.includes('mpeg')
        ? 'mp3'
        : 'webm';
  const uniqueName = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabase.storage
    .from('voice-notes')
    .upload(path, blob, {
      cacheControl: '3600',
      contentType: baseMime || 'audio/webm',
      upsert: false,
    });

  if (uploadError) {
    if (uploadError.message?.toLowerCase().includes('bucket')) {
      throw new Error(
        'Bucket «voice-notes» ещё не создан. Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase.'
      );
    }
    throw uploadError;
  }

  const { data } = supabase.storage.from('voice-notes').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadVideoNote(
  userId: string,
  blob: Blob
): Promise<string> {
  const validationError = validateVideoNoteBlob(blob, 24);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const baseMime = (blob.type || 'video/webm').split(';')[0].trim();
  const ext = baseMime.includes('mp4') ? 'mp4' : 'webm';
  const uniqueName = `videonote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabase.storage
    .from('video-notes')
    .upload(path, blob, {
      cacheControl: '3600',
      contentType: baseMime || 'video/webm',
      upsert: false,
    });

  if (uploadError) {
    if (uploadError.message?.toLowerCase().includes('bucket')) {
      throw new Error(
        'Bucket «video-notes» ещё не создан. Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase.'
      );
    }
    throw uploadError;
  }

  const { data } = supabase.storage.from('video-notes').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadReelVideo(
  userId: string,
  fileOrBlob: File | Blob
): Promise<string> {
  const validationError = validateVideoFile(fileOrBlob, 55);
  if (validationError) {
    throw new Error(validationError);
  }

  const supabase = requireSupabase();
  const baseMime = (fileOrBlob.type || 'video/mp4').split(';')[0].trim();
  let ext = 'mp4';
  if (fileOrBlob instanceof File) {
    const nameExt = fileOrBlob.name.split('.').pop()?.toLowerCase();
    if (nameExt && ['mp4', 'webm', 'mov', 'm4v'].includes(nameExt)) {
      ext = nameExt === 'mov' || nameExt === 'm4v' ? 'mp4' : nameExt;
    }
  } else if (baseMime.includes('webm')) {
    ext = 'webm';
  }

  const uniqueName = `reel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = `${userId}/${uniqueName}`;

  const { error: uploadError } = await supabase.storage
    .from('reels-videos')
    .upload(path, fileOrBlob, {
      cacheControl: '3600',
      contentType: baseMime || 'video/mp4',
      upsert: false,
    });

  if (uploadError) {
    if (uploadError.message?.toLowerCase().includes('bucket')) {
      throw new Error(
        'Bucket «reels-videos» ещё не создан. Выполните SQL-скрипт supabase/migration_v7_reels_voice_sbp_themes.sql в Supabase.'
      );
    }
    throw uploadError;
  }

  const { data } = supabase.storage.from('reels-videos').getPublicUrl(path);
  return data.publicUrl;
}
