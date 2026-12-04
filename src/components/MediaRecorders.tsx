import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Loader2, Send, Square, Trash2, Video, X } from 'lucide-react';

interface VoiceRecorderBarProps {
  onSendVoice: (blob: Blob, durationSec: number) => Promise<void>;
  onCancel: () => void;
  onError: (msg: string) => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function VoiceRecorderBar({
  onSendVoice,
  onCancel,
  onError,
}: VoiceRecorderBarProps) {
  const [seconds, setSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array(14).fill(25));

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const secondsRef = useRef(0);
  const sendingIntentRef = useRef(false);

  const cleanup = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timerId: number | null = null;
    let levelTimerId: number | null = null;
    let audioCtx: AudioContext | null = null;

    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        onError('Браузер не поддерживает запись голосовых сообщений');
        onCancel();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : MediaRecorder.isTypeSupported('audio/mp4')
              ? 'audio/mp4'
              : '';

        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const shouldSend = sendingIntentRef.current;
          const mime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: mime });
          const dur = Math.max(1, secondsRef.current);
          cleanup();
          if (shouldSend) {
            try {
              await onSendVoice(blob, dur);
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Ошибка отправки голосового');
            } finally {
              setSending(false);
            }
          }
        };

        recorderRef.current = recorder;
        recorder.start(250);

        timerId = window.setInterval(() => {
          secondsRef.current += 1;
          setSeconds(secondsRef.current);
          if (secondsRef.current >= 120) {
            sendingIntentRef.current = true;
            setSending(true);
            recorder.stop();
          }
        }, 1000);

        if (typeof AudioContext !== 'undefined') {
          try {
            audioCtx = new AudioContext();
            const src = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 32;
            src.connect(analyser);
            const buf = new Uint8Array(analyser.frequencyBinCount);
            levelTimerId = window.setInterval(() => {
              analyser.getByteFrequencyData(buf);
              const avg = buf.reduce((s, v) => s + v, 0) / Math.max(1, buf.length);
              const bar = Math.max(18, Math.min(96, Math.round(avg * 1.4)));
              setLevels((prev) => [...prev.slice(1), bar]);
            }, 90);
          } catch {
            // ignore visualiser fallback
          }
        }
      } catch {
        onError('Разрешите доступ к микрофону для записи голосового сообщения');
        onCancel();
      }
    }

    void start();

    return () => {
      cancelled = true;
      if (timerId) window.clearInterval(timerId);
      if (levelTimerId) window.clearInterval(levelTimerId);
      if (audioCtx) void audioCtx.close().catch(() => {});
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        sendingIntentRef.current = false;
        recorderRef.current.stop();
      } else {
        cleanup();
      }
    };
  }, [cleanup, onCancel, onError, onSendVoice]);

  const handleFinishAndSend = () => {
    if (sending) return;
    const rec = recorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    sendingIntentRef.current = true;
    setSending(true);
    rec.stop();
  };

  const handleAbort = () => {
    const rec = recorderRef.current;
    sendingIntentRef.current = false;
    if (rec && rec.state === 'recording') {
      rec.stop();
    } else {
      cleanup();
    }
    onCancel();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto flex items-center justify-between gap-3 h-11 px-3 rounded-2xl bg-[#FFF2EF] dark:bg-blue-950/60 border border-[#FF5238]/30 dark:border-blue-500/40"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
        <span className="text-xs font-mono font-bold text-[#141416] dark:text-white tabular-nums shrink-0">
          {formatTimer(seconds)}
        </span>
        <div className="flex-1 flex items-center gap-1 h-5 max-w-[180px] overflow-hidden">
          {levels.map((lvl, idx) => (
            <span
              key={idx}
              style={{ height: `${lvl}%` }}
              className="w-1 rounded-full bg-[#FF5238] dark:bg-blue-400 transition-[height] duration-75"
            />
          ))}
        </div>
        <span className="hidden sm:inline text-xs text-neutral-500 dark:text-slate-400 truncate">
          Идёт запись голоса...
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={sending}
          onClick={handleAbort}
          aria-label="Отменить запись"
          className="h-8 px-2.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 inline-flex items-center gap-1 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Отмена</span>
        </button>

        <button
          type="button"
          disabled={sending || seconds < 1}
          onClick={handleFinishAndSend}
          aria-label="Отправить голосовое"
          className="h-8 px-3 rounded-xl bg-[#FF5238] dark:bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>Отправить</span>
        </button>
      </div>
    </motion.div>
  );
}

interface VideoNoteRecorderModalProps {
  open: boolean;
  onClose: () => void;
  onSendVideoNote: (blob: Blob, durationSec: number) => Promise<void>;
  onError: (msg: string) => void;
}

export function VideoNoteRecorderModal({
  open,
  onClose,
  onSendVideoNote,
  onError,
}: VideoNoteRecorderModalProps) {
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const secondsRef = useRef(0);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setRecording(false);
      setSeconds(0);
      secondsRef.current = 0;
      setRecordedBlob(null);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
      return;
    }

    let cancelled = false;
    async function initCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        onError('Браузер не поддерживает камеру для видеосообщений');
        onClose();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          void videoPreviewRef.current.play().catch(() => {});
        }
      } catch {
        onError('Разрешите доступ к камере и микрофону для видеосообщения');
        onClose();
      }
    }

    void initCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
      if (secondsRef.current >= 45 && recorderRef.current?.state === 'recording') {
        recorderRef.current.stop();
        setRecording(false);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  if (!open) return null;

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    chunksRef.current = [];
    secondsRef.current = 0;
    setSeconds(0);
    setRecordedBlob(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : MediaRecorder.isTypeSupported('video/mp4')
          ? 'video/mp4'
          : '';

    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'video/webm' });
      setRecordedBlob(blob);
      const url = URL.createObjectURL(blob);
      setRecordedUrl(url);
      setRecording(false);
    };
    recorderRef.current = rec;
    rec.start(250);
    setRecording(true);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const handleSend = async () => {
    if (!recordedBlob || sending) return;
    setSending(true);
    try {
      await onSendVideoNote(recordedBlob, Math.max(1, secondsRef.current));
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Не удалось отправить видеосообщение');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 p-6 shadow-2xl space-y-5 text-center"
      >
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#141416] dark:text-white">
            <Video className="w-4 h-4 text-[#FF5238] dark:text-blue-400" />
            <span>Видеосообщение</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Предпросмотр в уникальной НЕ-круглой сквиркл-форме */}
        <div className="flex justify-center">
          <div
            className={`relative w-56 h-56 p-1.5 squircle-video-note transition-all ${
              recording
                ? 'bg-gradient-to-tr from-red-500 via-[#FF5238] to-amber-400 shadow-xl shadow-red-500/25'
                : 'bg-gradient-to-tr from-[#FF5238] to-amber-400 dark:from-blue-600 dark:to-cyan-400 shadow-md'
            }`}
          >
            <div className="w-full h-full squircle-video-note overflow-hidden bg-slate-950 relative">
              {recordedUrl ? (
                <video
                  src={recordedUrl}
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              )}

              <div className="absolute top-3 left-4 px-2 py-0.5 rounded-lg bg-black/60 text-white text-xs font-mono font-bold tabular-nums">
                {recording ? `● ${formatTimer(seconds)}` : formatTimer(seconds)}
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-neutral-500 dark:text-slate-400">
          {recordedBlob
            ? 'Готово! Проверьте видеосообщение и отправьте его в чат.'
            : recording
              ? 'Идёт запись видеосообщения (до 45 сек)...'
              : 'Нажмите «Начать запись», чтобы записать короткое видео.'}
        </p>

        <div className="flex items-center justify-center gap-3">
          {recordedBlob ? (
            <>
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  setRecordedBlob(null);
                  if (recordedUrl) URL.revokeObjectURL(recordedUrl);
                  setRecordedUrl(null);
                  setSeconds(0);
                }}
                className="h-10 px-4 rounded-xl bg-neutral-100 dark:bg-slate-800 text-xs font-semibold text-neutral-700 dark:text-slate-200 cursor-pointer"
              >
                Переснять
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleSend}
                className="h-10 px-5 rounded-xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Отправить</span>
              </button>
            </>
          ) : recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="h-11 px-6 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>Остановить запись</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className="h-11 px-6 rounded-2xl bg-[#FF5238] hover:bg-[#EB3B22] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Video className="w-4 h-4" />
              <span>Начать запись</span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
