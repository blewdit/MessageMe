import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Clapperboard,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  Music2,
  Play,
  Plus,
  Send,
  Share2,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  REELS_SCHEMA_MISSING_CODE,
  createReel,
  createReelComment,
  deleteReel,
  deleteReelComment,
  fetchReelComments,
  fetchReels,
  recordReelView,
  toggleReelLike,
} from '../services/reelsService';
import type { Reel, ReelComment } from '../types';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { translateError } from '../utils/errors';
import { formatRelativeTime } from '../utils/formatters';
import {
  AUDIO_PLAY_EVENT,
  VOLUME_CHANGE_EVENT,
  getMediaVolume,
  playReactionSound,
  toMediaElementVolume,
} from '../utils/sound';
import { isSafeHttpUrl, validateVideoFile } from '../utils/validators';

interface ReelsPageProps {
  onOpenProfile: (userId: string) => void;
}

interface ReelSlideProps {
  reel: Reel;
  isActive: boolean;
  muted: boolean;
  canDelete: boolean;
  onToggleMute: () => void;
  onToggleLike: (reel: Reel, forceLike?: boolean) => void;
  onOpenComments: (reel: Reel) => void;
  onDeleteRequest: (reel: Reel) => void;
  onOpenProfile: (userId: string) => void;
  onShare: (reel: Reel) => void;
}

function ReelSlide({
  reel,
  isActive,
  muted,
  canDelete,
  onToggleMute,
  onToggleLike,
  onOpenComments,
  onDeleteRequest,
  onOpenProfile,
  onShare,
}: ReelSlideProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerId = useId();
  const [pausedByTap, setPausedByTap] = useState(false);
  const [progress, setProgress] = useState(0);
  const [heartBurst, setHeartBurst] = useState(false);
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);

  const resolvedUrl = resolveMediaUrl(reel.video_url);
  const safeUrl = isSafeHttpUrl(resolvedUrl) ? resolvedUrl : null;

  useEffect(() => {
    const syncVol = () => {
      if (videoRef.current) {
        videoRef.current.volume = toMediaElementVolume(getMediaVolume());
      }
    };
    syncVol();
    window.addEventListener(VOLUME_CHANGE_EVENT, syncVol);
    return () => window.removeEventListener(VOLUME_CHANGE_EVENT, syncVol);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (isActive) {
      setPausedByTap(false);
      v.volume = toMediaElementVolume(getMediaVolume());
      window.dispatchEvent(new CustomEvent(AUDIO_PLAY_EVENT, { detail: { sourceId: playerId } }));
      void v.play().catch(() => {
        // Fallback if autoplay with sound was blocked by browser policy
        v.muted = true;
        void v.play().catch(() => {});
      });
    } else {
      v.pause();
      v.currentTime = 0;
    }
  }, [isActive, playerId]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.muted = muted;
  }, [muted]);

  const handleVideoTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      setHeartBurst(true);
      window.setTimeout(() => setHeartBurst(false), 750);
      onToggleLike(reel, true);
      return;
    }
    lastTapRef.current = now;
    singleTapTimerRef.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        v.volume = toMediaElementVolume(getMediaVolume());
        void v.play().catch(() => {});
        setPausedByTap(false);
      } else {
        v.pause();
        setPausedByTap(true);
      }
    }, 240);
  };

  return (
    <div
      data-reel-id={reel.id}
      className="relative h-full w-full snap-start snap-always flex items-center justify-center bg-[#060913] overflow-hidden select-none"
    >
      {/* Вертикальный контейнер 9:16 на десктопе, полный экран на мобильном */}
      <div className="relative h-full w-full md:max-w-[430px] md:h-[calc(100%-1.5rem)] md:rounded-3xl overflow-hidden bg-slate-950 shadow-2xl border border-white/10">
        {safeUrl ? (
          <video
            ref={videoRef}
            src={safeUrl}
            loop
            playsInline
            muted={muted}
            onClick={handleVideoTap}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) setProgress((v.currentTime / v.duration) * 100);
            }}
            className="w-full h-full object-cover cursor-pointer"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
            Недоступный видеофайл
          </div>
        )}

        {/* Верхний и нижний градиенты для читаемости */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

        {/* Индикатор паузы */}
        <AnimatePresence>
          {pausedByTap && (
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
            >
              <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center">
                <Play className="w-7 h-7 fill-current ml-1" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Анимация двойного тапа (Instagram Heart Burst) */}
        <AnimatePresence>
          {heartBurst && (
            <motion.div
              initial={{ scale: 0.2, opacity: 0, rotate: -14 }}
              animate={{
                scale: [0.2, 1.35, 1, 1.15],
                opacity: [0, 1, 1, 0],
                rotate: [-14, 8, -4, 0],
                y: [0, -10, -18, -32],
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
            >
              <Heart className="w-24 h-24 fill-[#FF5238] text-[#FF5238] drop-shadow-2xl" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Правая панель действий */}
        <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4">
          <motion.button
            whileTap={{ scale: 0.84 }}
            type="button"
            onClick={() => onToggleLike(reel)}
            aria-label="Лайк"
            className="flex flex-col items-center gap-1 cursor-pointer group"
          >
            <div
              className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition-colors ${
                reel.liked_by_me
                  ? 'bg-[#FF5238] text-white shadow-lg shadow-[#FF5238]/35'
                  : 'bg-black/45 text-white hover:bg-black/65'
              }`}
            >
              <Heart className={`w-5 h-5 ${reel.liked_by_me ? 'fill-current' : ''}`} />
            </div>
            <span className="text-xs font-bold text-white drop-shadow tabular-nums">
              {reel.likes_count}
            </span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.84 }}
            type="button"
            onClick={() => onOpenComments(reel)}
            aria-label="Комментарии"
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white flex items-center justify-center transition-colors">
              <MessageCircle className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white drop-shadow tabular-nums">
              {reel.comments_count}
            </span>
          </motion.button>

          <div className="flex flex-col items-center gap-1">
            <div className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md text-white/90 flex items-center justify-center">
              <Eye className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white/90 drop-shadow tabular-nums">
              {reel.views_count}
            </span>
          </div>

          <motion.button
            whileTap={{ scale: 0.84 }}
            type="button"
            onClick={() => onShare(reel)}
            aria-label="Поделиться"
            className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <Share2 className="w-5 h-5" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.84 }}
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </motion.button>

          {canDelete && (
            <motion.button
              whileTap={{ scale: 0.84 }}
              type="button"
              onClick={() => onDeleteRequest(reel)}
              aria-label="Удалить рилс"
              className="w-11 h-11 rounded-full bg-red-600/85 hover:bg-red-600 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </motion.button>
          )}
        </div>

        {/* Нижняя информация об авторе и музыке */}
        <div className="absolute left-4 right-18 bottom-6 z-20 space-y-2.5 text-white">
          <button
            type="button"
            onClick={() => onOpenProfile(reel.author.id)}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <Avatar
              src={reel.author.avatar_url}
              name={reel.author.full_name}
              username={reel.author.username}
              frame={reel.author.active_frame}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-sm font-extrabold truncate group-hover:underline">
                  {reel.author.full_name}
                </span>
                {reel.author.is_verified && <VerifiedBadge size="xs" />}
              </div>
              {reel.author.username && (
                <p className="text-[11px] font-mono text-white/75 truncate">
                  @{reel.author.username} · {formatRelativeTime(reel.created_at)}
                </p>
              )}
            </div>
          </button>

          {reel.caption && (
            <p className="text-xs sm:text-sm text-white/95 line-clamp-3 leading-snug drop-shadow">
              {reel.caption}
            </p>
          )}

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 max-w-full drop-shadow">
            <motion.span
              animate={{ rotate: pausedByTap ? 0 : 360 }}
              transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
              className="inline-flex shrink-0"
            >
              <Music2 className="w-3.5 h-3.5" />
            </motion.span>
            <span className="truncate">{reel.music_title}</span>
          </div>
        </div>

        {/* Полоса прогресса видео */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20 z-20">
          <div
            style={{ width: `${progress}%` }}
            className="h-full bg-[#FF5238] dark:bg-blue-500 transition-[width] duration-150"
          />
        </div>
      </div>
    </div>
  );
}

export function ReelsPage({ onOpenProfile }: ReelsPageProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id ?? null;
  const isAdmin = profile?.role === 'admin';

  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [activeReelId, setActiveReelId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const [commentsReel, setCommentsReel] = useState<Reel | null>(null);
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'upload' | 'camera'>('upload');
  const [videoFile, setVideoFile] = useState<File | Blob | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Запись рилса с камеры
  const cameraPreviewRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraRecorderRef = useRef<MediaRecorder | null>(null);
  const cameraChunksRef = useRef<Blob[]>([]);
  const [recordingCam, setRecordingCam] = useState(false);
  const [camSeconds, setCamSeconds] = useState(0);

  const [reelToDelete, setReelToDelete] = useState<Reel | null>(null);
  const [deletingReel, setDeletingReel] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  const loadReels = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const list = await fetchReels(userId);
      setReels(list);
      setSchemaMissing(false);
      if (list.length > 0) {
        setActiveReelId((prev) => prev || list[0].id);
      }
    } catch (err) {
      if (err instanceof Error && err.message === REELS_SCHEMA_MISSING_CODE) {
        setSchemaMissing(true);
      } else {
        showToast(translateError(err), 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    void loadReels();
  }, [loadReels]);

  // Отслеживание активного рилса в скролл-ленте
  useEffect(() => {
    const root = containerRef.current;
    if (!root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const rid = (entry.target as HTMLElement).dataset.reelId;
            if (rid) {
              setActiveReelId(rid);
              if (!viewedIdsRef.current.has(rid)) {
                viewedIdsRef.current.add(rid);
                void recordReelView(rid).catch(() => {});
                setReels((prev) =>
                  prev.map((r) => (r.id === rid ? { ...r, views_count: r.views_count + 1 } : r))
                );
              }
            }
          }
        }
      },
      { root, threshold: 0.65 }
    );

    const slides = root.querySelectorAll('[data-reel-id]');
    slides.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [reels.length]);

  const stopCamera = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    setRecordingCam(false);
  }, []);

  useEffect(() => {
    if (!createOpen || createMode !== 'camera' || videoPreviewUrl) {
      stopCamera();
      return;
    }
    let cancelled = false;
    async function initCam() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast('Камера не поддерживается в этом браузере', 'error');
        setCreateMode('upload');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } },
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraPreviewRef.current) {
          cameraPreviewRef.current.srcObject = stream;
          void cameraPreviewRef.current.play().catch(() => {});
        }
      } catch {
        showToast('Разрешите доступ к камере и микрофону', 'error');
        setCreateMode('upload');
      }
    }
    void initCam();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [createOpen, createMode, videoPreviewUrl, stopCamera, showToast]);

  useEffect(() => {
    if (!recordingCam) return;
    const t = window.setInterval(() => {
      setCamSeconds((s) => {
        if (s + 1 >= 60 && cameraRecorderRef.current?.state === 'recording') {
          cameraRecorderRef.current.stop();
        }
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [recordingCam]);

  const resetCreateModal = () => {
    stopCamera();
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setCaption('');
    setMusicTitle('');
    setCamSeconds(0);
    setCreateOpen(false);
  };

  const handleToggleLike = async (reel: Reel, forceLike = false) => {
    if (!userId) return;
    if (forceLike && reel.liked_by_me) {
      playReactionSound();
      return;
    }
    const prevLiked = reel.liked_by_me;
    const nextLiked = forceLike ? true : !prevLiked;
    if (nextLiked) playReactionSound();

    setReels((prev) =>
      prev.map((r) =>
        r.id === reel.id
          ? {
              ...r,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, r.likes_count + (nextLiked ? 1 : -1)),
            }
          : r
      )
    );

    try {
      await toggleReelLike(reel.id, userId, prevLiked);
    } catch (err) {
      setReels((prev) =>
        prev.map((r) =>
          r.id === reel.id
            ? { ...r, liked_by_me: prevLiked, likes_count: reel.likes_count }
            : r
        )
      );
      showToast(translateError(err), 'error');
    }
  };

  const handleOpenComments = async (reel: Reel) => {
    setCommentsReel(reel);
    setLoadingComments(true);
    setComments([]);
    try {
      const list = await fetchReelComments(reel.id);
      setComments(list);
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setLoadingComments(false);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !commentsReel || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    try {
      const created = await createReelComment({
        reelId: commentsReel.id,
        authorId: userId,
        content: commentText,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setReels((prev) =>
        prev.map((r) =>
          r.id === commentsReel.id ? { ...r, comments_count: r.comments_count + 1 } : r
        )
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!commentsReel) return;
    try {
      await deleteReelComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setReels((prev) =>
        prev.map((r) =>
          r.id === commentsReel.id
            ? { ...r, comments_count: Math.max(0, r.comments_count - 1) }
            : r
        )
      );
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };

  const handlePickVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateVideoFile(file, 55);
    if (err) {
      showToast(err, 'error');
      return;
    }
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
  };

  const handleStartCamRecording = () => {
    const stream = cameraStreamRef.current;
    if (!stream) return;
    cameraChunksRef.current = [];
    setCamSeconds(0);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : MediaRecorder.isTypeSupported('video/mp4')
          ? 'video/mp4'
          : '';
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) cameraChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(cameraChunksRef.current, { type: rec.mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      setVideoFile(blob);
      setVideoPreviewUrl(url);
      setRecordingCam(false);
      stopCamera();
    };
    cameraRecorderRef.current = rec;
    rec.start(250);
    setRecordingCam(true);
  };

  const handlePublishReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !videoFile || publishing) return;
    setPublishing(true);
    try {
      const created = await createReel({
        authorId: userId,
        videoFileOrBlob: videoFile,
        caption,
        musicTitle,
      });
      setReels((prev) => [created, ...prev]);
      setActiveReelId(created.id);
      resetCreateModal();
      showToast('Рилс опубликован!', 'success');
      if (containerRef.current) {
        containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteReel = async () => {
    if (!reelToDelete || deletingReel) return;
    setDeletingReel(true);
    try {
      await deleteReel(reelToDelete.id);
      setReels((prev) => prev.filter((r) => r.id !== reelToDelete.id));
      setReelToDelete(null);
      showToast('Рилс удалён', 'info');
    } catch (err) {
      showToast(translateError(err), 'error');
    } finally {
      setDeletingReel(false);
    }
  };

  const handleShareReel = async (reel: Reel) => {
    const shareText = `${reel.author.full_name} в MessageMe Рилсах: ${reel.caption || 'Смотри новое видео!'}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'MessageMe Рилсы', text: shareText, url: window.location.href });
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      showToast('Ссылка скопирована', 'success');
    } catch {
      showToast('Не удалось поделиться', 'error');
    }
  };

  return (
    <div className="relative h-[calc(100dvh-6.25rem-env(safe-area-inset-bottom))] md:h-screen bg-[#060913] overflow-hidden flex flex-col">
      {/* Плавающая верхняя панель Рилсов */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 h-11 rounded-2xl bg-black/50 backdrop-blur-xl border border-white/10 text-white shadow-sm">
          <Clapperboard className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
          <span className="text-xs sm:text-sm font-extrabold">Рилсы</span>
        </div>

        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={() => setCreateOpen(true)}
          className="pointer-events-auto h-11 px-4 rounded-2xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Снять рилс</span>
        </motion.button>
      </div>

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-300">
          <Loader2 className="w-7 h-7 animate-spin text-[#FF5238] dark:text-blue-400" />
          <span className="text-sm font-medium">Загружаем ленту Рилсов...</span>
        </div>
      ) : schemaMissing ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-800 p-6 text-center space-y-3 text-white">
            <Clapperboard className="w-10 h-10 text-[#FF5238] dark:text-blue-400 mx-auto" />
            <h2 className="text-base font-extrabold">Требуется обновление базы для Рилсов</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Выполните SQL-скрипт{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                supabase/migration_v7_reels_voice_sbp_themes.sql
              </code>{' '}
              в Supabase SQL Editor, чтобы активировать Рилсы, голосовые, видеосообщения и оплату СБП.
            </p>
            <button
              type="button"
              onClick={() => void loadReels()}
              className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold cursor-pointer transition-colors"
            >
              Проверить снова
            </button>
          </div>
        </div>
      ) : reels.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-sm w-full rounded-3xl bg-slate-900/95 border border-slate-800 p-7 text-center space-y-4 text-white"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#FF5238]/15 dark:bg-blue-500/15 flex items-center justify-center mx-auto">
              <Clapperboard className="w-7 h-7 text-[#FF5238] dark:text-blue-400" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">Рилсов пока нет</h2>
              <p className="mt-1 text-xs text-slate-400">
                Станьте первым! Запишите короткое вертикальное видео с камеры или загрузите MP4.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="h-11 px-5 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Опубликовать первый рилс</span>
            </button>
          </motion.div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="flex-1 h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
        >
          {reels.map((reel) => (
            <ReelSlide
              key={reel.id}
              reel={reel}
              isActive={activeReelId === reel.id}
              muted={muted}
              canDelete={reel.author_id === userId || isAdmin}
              onToggleMute={() => setMuted((m) => !m)}
              onToggleLike={handleToggleLike}
              onOpenComments={handleOpenComments}
              onDeleteRequest={setReelToDelete}
              onOpenProfile={onOpenProfile}
              onShare={handleShareReel}
            />
          ))}
        </div>
      )}

      {/* Модалка публикации рилса */}
      <AnimatePresence>
        {createOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/70 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl flex flex-col max-h-[90dvh]"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clapperboard className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Новый рилс
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={resetCreateModal}
                  className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handlePublishReel} className="p-5 space-y-4 overflow-y-auto thin-scrollbar pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                {/* Переключатель: загрузить файл или снять с камеры */}
                {!videoPreviewUrl && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setCreateMode('upload')}
                      className={`h-10 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        createMode === 'upload'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Загрузить видео</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateMode('camera')}
                      className={`h-10 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        createMode === 'camera'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Снять с камеры</span>
                    </button>
                  </div>
                )}

                {videoPreviewUrl ? (
                  <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[9/14] max-h-72 mx-auto">
                    <video
                      src={videoPreviewUrl}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(videoPreviewUrl);
                        setVideoPreviewUrl(null);
                        setVideoFile(null);
                      }}
                      className="absolute top-2.5 right-2.5 px-3 py-1.5 rounded-xl bg-black/70 text-white text-xs font-semibold cursor-pointer"
                    >
                      Заменить
                    </button>
                  </div>
                ) : createMode === 'upload' ? (
                  <label className="flex flex-col items-center justify-center gap-2 p-7 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#FF5238] dark:hover:border-blue-500 bg-slate-50 dark:bg-slate-800/40 cursor-pointer transition-colors text-center">
                    <Upload className="w-7 h-7 text-[#FF5238] dark:text-blue-400" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Выберите MP4, WebM или MOV до 55 МБ
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Идеально подходят вертикальные видео 9:16
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handlePickVideoFile}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="space-y-3 text-center">
                    <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[9/14] max-h-64 mx-auto">
                      <video
                        ref={cameraPreviewRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover scale-x-[-1]"
                      />
                      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-lg bg-black/65 text-white text-xs font-mono font-bold tabular-nums">
                        {recordingCam ? `● ${camSeconds}s / 60s` : 'Готово к съёмке'}
                      </div>
                    </div>
                    {recordingCam ? (
                      <button
                        type="button"
                        onClick={() => cameraRecorderRef.current?.stop()}
                        className="h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Остановить</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStartCamRecording}
                        className="h-11 px-5 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Video className="w-4 h-4" />
                        <span>Начать запись</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Описание к рилсу
                  </label>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="О чём это видео? #тренды"
                    className="w-full p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Название трека / звука (необязательно)
                  </label>
                  <input
                    type="text"
                    value={musicTitle}
                    onChange={(e) => setMusicTitle(e.target.value)}
                    maxLength={80}
                    placeholder="Оригинальный звук"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!videoFile || publishing}
                  className="w-full h-11 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Загружаем видео...</span>
                    </>
                  ) : (
                    <span>Опубликовать рилс</span>
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Шторка комментариев к рилсу */}
      <AnimatePresence>
        {commentsReel && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/55 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[78dvh]"
            >
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 shrink-0" />
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                  Комментарии ({commentsReel.comments_count})
                </h3>
                <button
                  type="button"
                  onClick={() => setCommentsReel(null)}
                  className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-3">
                {loadingComments ? (
                  <div className="py-8 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-[#FF5238] dark:text-blue-400" />
                  </div>
                ) : comments.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Комментариев пока нет. Напишите первый!
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex items-start gap-2.5">
                      <Avatar
                        src={c.author.avatar_url}
                        name={c.author.full_name}
                        username={c.author.username}
                        size="xs"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {c.author.full_name}
                            </span>
                            {c.author.is_verified && <VerifiedBadge size="xs" />}
                            <span className="text-[10px] text-slate-400">
                              {formatRelativeTime(c.created_at)}
                            </span>
                          </div>
                          {(c.author_id === userId || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteComment(c.id)}
                              aria-label="Удалить комментарий"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 break-words">
                          {c.content}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSendComment}
                className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  maxLength={600}
                  placeholder="Написать комментарий..."
                  className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FF5238] dark:focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim() || sendingComment}
                  className="w-11 h-11 rounded-xl bg-[#FF5238] hover:bg-[#E03521] dark:bg-blue-600 dark:hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors shrink-0"
                >
                  {sendingComment ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmModal
        open={Boolean(reelToDelete)}
        title="Удалить рилс?"
        description="Видео, лайки и комментарии будут удалены без возможности восстановления."
        confirmLabel="Удалить"
        loading={deletingReel}
        onConfirm={handleDeleteReel}
        onCancel={() => setReelToDelete(null)}
      />
    </div>
  );
}
