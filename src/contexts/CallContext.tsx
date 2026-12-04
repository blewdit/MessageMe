import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Volume2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  answerCallSession,
  appendCallCandidate,
  checkAreFriends,
  createCallSession,
  fetchCallSession,
  fetchIncomingRingingCall,
  updateCallStatus,
} from '../services/callService';
import { fetchProfileById } from '../services/profilesService';
import type { CallSession, Profile } from '../types';
import { Avatar } from '../components/Avatar';
import { VolumeSlider } from '../components/VolumeSlider';
import { translateError } from '../utils/errors';
import {
  getMediaVolume,
  playCallConnectedSound,
  playCallEndedSound,
  startCallRingtone,
  startDialTone,
  stopCallTones,
  toMediaElementVolume,
} from '../utils/sound';

type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active';

export type CallPeerInfo = Pick<
  Profile,
  'id' | 'username' | 'full_name' | 'avatar_url' | 'active_frame' | 'is_verified'
>;

interface CallContextValue {
  callPhase: CallPhase;
  activePeer: CallPeerInfo | null;
  startAudioCall: (peer: CallPeerInfo) => Promise<void>;
  endCurrentCall: () => Promise<void>;
}

const CallContext = createContext<CallContextValue | null>(null);

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

function pauseAllHtmlAudio(): void {
  try {
    document.querySelectorAll('audio').forEach((el) => {
      if (el.dataset.callAudio === 'true') return;
      if (!el.paused) {
        el.pause();
      }
    });
  } catch {
    // ignore
  }
}

function formatCallDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const userId = user?.id ?? null;

  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [session, setSession] = useState<CallSession | null>(null);
  const [activePeer, setActivePeer] = useState<CallPeerInfo | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [callVolume, setCallVolume] = useState(() => getMediaVolume());
  const [minimized, setMinimized] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [remoteSpeaking, setRemoteSpeaking] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const appliedRemoteAnswerRef = useRef<boolean>(false);
  const appliedCandidatesCountRef = useRef<number>(0);
  const sessionRef = useRef<CallSession | null>(null);
  sessionRef.current = session;
  const callPhaseRef = useRef<CallPhase>(callPhase);
  callPhaseRef.current = callPhase;
  const myRoleRef = useRef<'caller' | 'callee' | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const handledTerminalIdsRef = useRef<Set<string>>(new Set());
  const pendingLocalCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const callPersistedRef = useRef<boolean>(false);

  const cleanupMediaAndPc = useCallback(() => {
    stopCallTones();
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    appliedRemoteAnswerRef.current = false;
    appliedCandidatesCountRef.current = 0;
    pendingLocalCandidatesRef.current = [];
    callPersistedRef.current = false;
    myRoleRef.current = null;
  }, []);

  const resetCallUi = useCallback(() => {
    cleanupMediaAndPc();
    setCallPhase('idle');
    setSession(null);
    setActivePeer(null);
    setIsMuted(false);
    setMinimized(false);
    setElapsedSec(0);
    setRemoteSpeaking(false);
  }, [cleanupMediaAndPc]);

  const applyIncomingCandidates = useCallback(
    async (pc: RTCPeerConnection, list: RTCIceCandidateInit[]) => {
      if (!pc.remoteDescription || !Array.isArray(list)) return;
      for (let i = appliedCandidatesCountRef.current; i < list.length; i++) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(list[i]));
          appliedCandidatesCountRef.current = i + 1;
        } catch {
          // ignore duplicate/late candidate
        }
      }
    },
    []
  );

  const createPeerConnection = useCallback(
    (callId: string, role: 'caller' | 'callee', localStream: MediaStream) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      pc.ontrack = (event) => {
        const incomingStream = event.streams[0];
        if (incomingStream) {
          incomingStream.getTracks().forEach((t) => remoteStream.addTrack(t));
        } else if (event.track) {
          remoteStream.addTrack(event.track);
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.volume = toMediaElementVolume(callVolume);
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          const candidateJson = event.candidate.toJSON();
          if (callPersistedRef.current) {
            void appendCallCandidate(callId, role, candidateJson);
          } else {
            pendingLocalCandidatesRef.current.push(candidateJson);
          }
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          stopCallTones();
          if (callPhaseRef.current !== 'active') {
            playCallConnectedSound();
          }
          setCallPhase('active');
        } else if (pc.connectionState === 'failed') {
          showToast('Не удалось установить голосовое соединение', 'error');
          if (sessionRef.current) {
            void updateCallStatus(sessionRef.current.id, 'ended');
          }
          playCallEndedSound();
          resetCallUi();
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [callVolume, resetCallUi, showToast]
  );

  // Синхронизируем громкость входящего голоса
  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = toMediaElementVolume(callVolume);
    }
  }, [callVolume]);

  // Таймер длительности активного разговора + лёгкая анимация голоса
  useEffect(() => {
    if (callPhase !== 'active') return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    let animTimer: number | null = null;
    const stream = remoteStreamRef.current;
    if (stream && stream.getAudioTracks().length > 0 && typeof AudioContext !== 'undefined') {
      try {
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        animTimer = window.setInterval(() => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((s, v) => s + v, 0) / buf.length;
          setRemoteSpeaking(avg > 12);
        }, 180);
        return () => {
          window.clearInterval(timer);
          if (animTimer) window.clearInterval(animTimer);
          void ctx.close().catch(() => {});
        };
      } catch {
        // fallback below
      }
    }

    return () => {
      window.clearInterval(timer);
      if (animTimer) window.clearInterval(animTimer);
    };
  }, [callPhase]);

  const handleRemoteCallUpdate = useCallback(
    async (updated: CallSession) => {
      if (!userId) return;

      if (
        updated.status === 'ended' ||
        updated.status === 'declined' ||
        updated.status === 'missed'
      ) {
        if (handledTerminalIdsRef.current.has(updated.id)) return;
        handledTerminalIdsRef.current.add(updated.id);

        if (sessionRef.current?.id === updated.id) {
          stopCallTones();
          playCallEndedSound();
          if (updated.status === 'declined') {
            showToast('Собеседник отклонил звонок', 'info');
          } else if (updated.status === 'missed') {
            showToast('Абонент не отвечает', 'info');
          } else {
            showToast('Звонок завершён', 'info');
          }
          resetCallUi();
        }
        return;
      }

      if (sessionRef.current?.id !== updated.id) return;
      setSession(updated);

      const pc = pcRef.current;
      if (!pc) return;

      // Если мы звонящий и собеседник принял вызов (пришёл answer)
      if (
        myRoleRef.current === 'caller' &&
        updated.answer &&
        !appliedRemoteAnswerRef.current &&
        pc.signalingState === 'have-local-offer'
      ) {
        try {
          appliedRemoteAnswerRef.current = true;
          stopCallTones();
          if (ringTimeoutRef.current !== null) {
            window.clearTimeout(ringTimeoutRef.current);
            ringTimeoutRef.current = null;
          }
          await pc.setRemoteDescription(
            new RTCSessionDescription({
              type: updated.answer.type,
              sdp: updated.answer.sdp,
            })
          );
          setCallPhase('connecting');
          await applyIncomingCandidates(pc, updated.callee_candidates || []);
          playCallConnectedSound();
          setCallPhase('active');
        } catch {
          appliedRemoteAnswerRef.current = false;
        }
      } else {
        const remoteCandidates =
          myRoleRef.current === 'caller'
            ? updated.callee_candidates || []
            : updated.caller_candidates || [];
        await applyIncomingCandidates(pc, remoteCandidates);
      }
    },
    [userId, applyIncomingCandidates, resetCallUi, showToast]
  );

  const handleIncomingRinging = useCallback(
    async (incoming: CallSession) => {
      if (!userId || incoming.callee_id !== userId) return;
      if (handledTerminalIdsRef.current.has(incoming.id)) return;

      // Если уже идёт другой звонок — не перебиваем активный
      if (sessionRef.current && sessionRef.current.id !== incoming.id) return;
      if (callPhaseRef.current !== 'idle') return;

      try {
        const callerProfile = await fetchProfileById(incoming.caller_id);
        pauseAllHtmlAudio();
        myRoleRef.current = 'callee';
        setSession(incoming);
        setActivePeer(
          callerProfile || {
            id: incoming.caller_id,
            username: null,
            full_name: 'Друг',
            avatar_url: null,
          }
        );
        setCallPhase('incoming');
        startCallRingtone();
      } catch {
        // ignore
      }
    },
    [userId]
  );

  // Глобальная подписка на входящие звонки + резервный опрос во время звонка / ожидания
  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !profile?.onboarding_completed || profile.is_banned) return;

    // Проверяем активный входящий звонок сразу при загрузке
    fetchIncomingRingingCall(userId)
      .then((pending) => {
        if (pending) void handleIncomingRinging(pending);
      })
      .catch(() => {});

    const channel = client
      .channel(`user-calls-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'call_sessions',
          filter: `callee_id=eq.${userId}`,
        },
        (payload) => {
          const incoming = payload.new as CallSession;
          if (incoming.status === 'ringing') {
            void handleIncomingRinging(incoming);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'call_sessions',
        },
        (payload) => {
          const updated = payload.new as CallSession;
          if (updated.caller_id === userId || updated.callee_id === userId) {
            void handleRemoteCallUpdate(updated);
          }
        }
      )
      .subscribe();

    const pollTimer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        if (sessionRef.current) {
          const fresh = await fetchCallSession(sessionRef.current.id);
          if (fresh) await handleRemoteCallUpdate(fresh);
        } else if (callPhaseRef.current === 'idle') {
          const pending = await fetchIncomingRingingCall(userId);
          if (pending) await handleIncomingRinging(pending);
        }
      } catch {
        // ignore transient errors
      }
    }, 2500);

    return () => {
      window.clearInterval(pollTimer);
      client.removeChannel(channel);
    };
  }, [
    userId,
    profile?.onboarding_completed,
    profile?.is_banned,
    handleIncomingRinging,
    handleRemoteCallUpdate,
  ]);

  const startAudioCall = useCallback(
    async (peer: CallPeerInfo) => {
      if (!userId) return;
      if (peer.id === userId) {
        showToast('Нельзя позвонить самому себе', 'info');
        return;
      }
      if (callPhaseRef.current !== 'idle') {
        showToast('Сначала завершите текущий звонок', 'info');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast('Ваш браузер не поддерживает голосовые звонки WebRTC', 'error');
        return;
      }

      try {
        const friends = await checkAreFriends(userId, peer.id);
        if (!friends) {
          showToast(
            'Аудиозвонки доступны только между друзьями (нужна взаимная подписка)',
            'info'
          );
          return;
        }

        const localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        pauseAllHtmlAudio();
        localStreamRef.current = localStream;
        myRoleRef.current = 'caller';
        setActivePeer(peer);
        setCallPhase('outgoing');
        setIsMuted(false);

        const callId = crypto.randomUUID();
        callPersistedRef.current = false;
        pendingLocalCandidatesRef.current = [];

        const pc = createPeerConnection(callId, 'caller', localStream);
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);

        const serializedOffer: RTCSessionDescriptionInit = {
          type: offer.type,
          sdp: offer.sdp,
        };

        const created = await createCallSession({
          id: callId,
          callerId: userId,
          calleeId: peer.id,
          offer: serializedOffer,
        });

        setSession(created);
        callPersistedRef.current = true;

        const queuedCandidates = [...pendingLocalCandidatesRef.current];
        pendingLocalCandidatesRef.current = [];
        for (const candidate of queuedCandidates) {
          await appendCallCandidate(created.id, 'caller', candidate);
        }

        startDialTone();

        ringTimeoutRef.current = window.setTimeout(() => {
          if (
            sessionRef.current?.id === created.id &&
            callPhaseRef.current === 'outgoing'
          ) {
            void updateCallStatus(created.id, 'missed');
            stopCallTones();
            playCallEndedSound();
            showToast('Друг не ответил на звонок', 'info');
            resetCallUi();
          }
        }, 45000);
      } catch (err) {
        cleanupMediaAndPc();
        setCallPhase('idle');
        setSession(null);
        setActivePeer(null);
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
          showToast('Разрешите доступ к микрофону в браузере для аудиозвонка', 'error');
        } else {
          showToast(translateError(err), 'error');
        }
      }
    },
    [userId, createPeerConnection, cleanupMediaAndPc, resetCallUi, showToast]
  );

  const acceptIncomingCall = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || !current.offer) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Браузер не поддерживает микрофон WebRTC', 'error');
      return;
    }

    stopCallTones();
    setCallPhase('connecting');

    try {
      const localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      pauseAllHtmlAudio();
      localStreamRef.current = localStream;
      myRoleRef.current = 'callee';
      callPersistedRef.current = true;
      pendingLocalCandidatesRef.current = [];

      const pc = createPeerConnection(current.id, 'callee', localStream);
      await pc.setRemoteDescription(
        new RTCSessionDescription({
          type: current.offer.type,
          sdp: current.offer.sdp,
        })
      );
      await applyIncomingCandidates(pc, current.caller_candidates || []);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const serializedAnswer: RTCSessionDescriptionInit = {
        type: answer.type,
        sdp: answer.sdp,
      };

      const updated = await answerCallSession(current.id, serializedAnswer);
      setSession(updated);
      playCallConnectedSound();
      setCallPhase('active');
    } catch (err) {
      await updateCallStatus(current.id, 'ended').catch(() => {});
      resetCallUi();
      showToast(translateError(err), 'error');
    }
  }, [applyIncomingCandidates, createPeerConnection, resetCallUi, showToast]);

  const declineIncomingCall = useCallback(async () => {
    const current = sessionRef.current;
    if (current) {
      handledTerminalIdsRef.current.add(current.id);
      await updateCallStatus(current.id, 'declined').catch(() => {});
    }
    playCallEndedSound();
    resetCallUi();
  }, [resetCallUi]);

  const endCurrentCall = useCallback(async () => {
    const current = sessionRef.current;
    if (current) {
      handledTerminalIdsRef.current.add(current.id);
      await updateCallStatus(current.id, 'ended').catch(() => {});
    }
    playCallEndedSound();
    resetCallUi();
  }, [resetCallUi]);

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  useEffect(() => {
    return () => {
      cleanupMediaAndPc();
    };
  }, [cleanupMediaAndPc]);

  return (
    <CallContext.Provider value={{ callPhase, activePeer, startAudioCall, endCurrentCall }}>
      {children}

      {/* Скрытый аудиопоток собеседника */}
      <audio ref={remoteAudioRef} data-call-audio="true" autoPlay playsInline className="hidden" />

      {/* Оверлей активного/входящего звонка */}
      <AnimatePresence>
        {callPhase !== 'idle' && activePeer && (
          minimized && callPhase !== 'incoming' ? (
            <motion.div
              key="call-mini-pill"
              initial={{ opacity: 0, y: -16, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.92 }}
              className="fixed top-14 md:top-4 left-1/2 -translate-x-1/2 z-[75] flex items-center gap-3 pl-2.5 pr-2 py-2 rounded-full bg-slate-900/95 text-white border border-slate-700/80 backdrop-blur-xl shadow-2xl"
            >
              <Avatar
                src={activePeer.avatar_url}
                name={activePeer.full_name}
                username={activePeer.username}
                size="xs"
                frame={activePeer.active_frame}
              />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate max-w-[130px]">{activePeer.full_name}</p>
                <p className="text-[11px] text-emerald-400 font-mono tabular-nums">
                  {callPhase === 'active'
                    ? formatCallDuration(elapsedSec)
                    : callPhase === 'outgoing'
                      ? 'Вызов...'
                      : 'Соединение...'}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Включить микрофон' : 'Выключить микрофон'}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  isMuted ? 'bg-amber-500 text-white' : 'bg-white/15 hover:bg-white/25'
                }`}
              >
                {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setMinimized(false)}
                aria-label="Развернуть окно звонка"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void endCurrentCall()}
                aria-label="Завершить звонок"
                className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ) : (
            <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
              <motion.div
                key="call-full-card"
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 16 }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                className="relative w-full max-w-sm rounded-3xl overflow-hidden bg-gradient-to-b from-slate-900 via-[#0F172A] to-[#080E1E] text-white border border-blue-500/25 shadow-2xl p-6 text-center space-y-5"
              >
                {callPhase !== 'incoming' && (
                  <button
                    type="button"
                    onClick={() => setMinimized(true)}
                    aria-label="Свернуть звонок"
                    className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                )}

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-[11px] font-semibold text-blue-300">
                  {callPhase === 'incoming' ? (
                    <>
                      <PhoneIncoming className="w-3.5 h-3.5 animate-pulse" />
                      <span>Входящий аудиозвонок</span>
                    </>
                  ) : (
                    <>
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Голосовой звонок</span>
                    </>
                  )}
                </div>

                {/* Аватар с пульсирующими волнами */}
                <div className="relative flex items-center justify-center py-3">
                  {(callPhase === 'incoming' || callPhase === 'outgoing' || remoteSpeaking) && (
                    <>
                      <motion.span
                        animate={{ scale: [1, 1.45, 1], opacity: [0.45, 0, 0.45] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="absolute w-24 h-24 rounded-full bg-blue-500/30"
                      />
                      <motion.span
                        animate={{ scale: [1, 1.75, 1], opacity: [0.25, 0, 0.25] }}
                        transition={{
                          duration: 1.8,
                          repeat: Infinity,
                          delay: 0.4,
                          ease: 'easeInOut',
                        }}
                        className="absolute w-24 h-24 rounded-full bg-blue-400/20"
                      />
                    </>
                  )}
                  <Avatar
                    src={activePeer.avatar_url}
                    name={activePeer.full_name}
                    username={activePeer.username}
                    size="xl"
                    frame={activePeer.active_frame}
                    className="relative z-10 shadow-xl"
                  />
                </div>

                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold truncate">{activePeer.full_name}</h2>
                  {activePeer.username && (
                    <p className="text-xs font-mono text-slate-400">@{activePeer.username}</p>
                  )}
                  <p className="text-sm font-medium text-blue-300 pt-1 tabular-nums">
                    {callPhase === 'incoming'
                      ? 'Приглашает вас в голосовой звонок...'
                      : callPhase === 'outgoing'
                        ? 'Вызов друга...'
                        : callPhase === 'connecting'
                          ? 'Установка соединения...'
                          : `На связи · ${formatCallDuration(elapsedSec)}`}
                  </p>
                </div>

                {callPhase === 'active' && (
                  <div className="bg-white/5 rounded-2xl p-3 border border-white/10 space-y-2 text-left">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                      <span>Громкость собеседника</span>
                    </div>
                    <VolumeSlider
                      value={callVolume}
                      onChange={setCallVolume}
                      label="Громкость звонка"
                      compact
                      inverted
                      showPercent
                    />
                  </div>
                )}

                {/* Кнопки управления звонком */}
                <div className="flex items-center justify-center gap-4 pt-2">
                  {callPhase === 'incoming' ? (
                    <>
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => void declineIncomingCall()}
                        className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg shadow-red-600/30 cursor-pointer"
                        aria-label="Отклонить звонок"
                      >
                        <PhoneOff className="w-6 h-6" />
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => void acceptIncomingCall()}
                        className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 cursor-pointer"
                        aria-label="Ответить на звонок"
                      >
                        <Phone className="w-6 h-6" />
                      </motion.button>
                    </>
                  ) : (
                    <>
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={toggleMute}
                        className={`w-13 h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isMuted
                            ? 'bg-amber-500 text-white'
                            : 'bg-white/15 hover:bg-white/25 text-white'
                        }`}
                        aria-label={isMuted ? 'Включить микрофон' : 'Выключить микрофон'}
                      >
                        {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => void endCurrentCall()}
                        className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg shadow-red-600/30 cursor-pointer"
                        aria-label="Завершить звонок"
                      >
                        <PhoneOff className="w-6 h-6" />
                      </motion.button>
                    </>
                  )}
                </div>
              </motion.div>
            </div>
          )
        )}
      </AnimatePresence>
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCall должен использоваться внутри CallProvider');
  return ctx;
}
