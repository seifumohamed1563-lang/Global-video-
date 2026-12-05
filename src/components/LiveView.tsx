import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Heart,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  SwitchCamera,
  Users,
  Video,
  X,
} from 'lucide-react';
import { realtimeClient } from '../services/realtimeClient';
import {
  createSupabaseLiveStream,
  endSupabaseLiveStream,
  fetchActiveSupabaseLiveStreams,
  fetchLiveStreamComments,
  persistLiveStreamComment,
  subscribeToLiveStreamRoom,
} from '../services/supabaseService';
import type {
  Creator,
  LiveChatMessage,
  LiveFloatingHeart,
  LiveStreamRoom,
} from '../types';
import { CreatorAvatar } from './CreatorAvatar';

const HEART_COLORS = ['#FF0050', '#FF2E54', '#00F2EA', '#F59E0B', '#EC4899'];

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

interface LiveViewProps {
  authUserId: string | null;
  currentProfile: Creator;
  liveStreams: LiveStreamRoom[];
  initialCommentsByStream: Record<string, LiveChatMessage[]>;
  initialMode?: 'watch' | 'broadcast';
  onLiveStreamsChange: (streams: LiveStreamRoom[]) => void;
  onShowToast: (message: string) => void;
  onClose: () => void;
}

export function LiveView({
  authUserId,
  currentProfile,
  liveStreams,
  initialCommentsByStream,
  initialMode = 'watch',
  onLiveStreamsChange,
  onShowToast,
  onClose,
}: LiveViewProps) {
  const [mode, setMode] = useState<'browse' | 'setup' | 'broadcasting' | 'watching'>(
    initialMode === 'broadcast' ? 'setup' : 'browse'
  );
  const [selectedStream, setSelectedStream] = useState<LiveStreamRoom | null>(
    null
  );
  const [liveTitle, setLiveTitle] = useState('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [activeBroadcast, setActiveBroadcast] = useState<LiveStreamRoom | null>(
    null
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [viewerConnected, setViewerConnected] = useState(false);

  const [comments, setComments] = useState<LiveChatMessage[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [hearts, setHearts] = useState<LiveFloatingHeart[]>([]);
  const [liveViewerCount, setLiveViewerCount] = useState(1);
  const [liveLikesCount, setLiveLikesCount] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const activeStreamIdRef = useRef<string | null>(null);
  const commentsEndRef = useRef<HTMLDivElement | null>(null);
  const supabaseRoomRef = useRef<{
    sendHeart: (color: string) => void;
    unsubscribe: () => void;
  } | null>(null);

  const activeRoom =
    mode === 'broadcasting'
      ? activeBroadcast
      : mode === 'watching'
      ? selectedStream
      : null;

  const spawnFloatingHeart = useCallback((color?: string) => {
    const id = `hrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const chosenColor =
      color || HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)];
    const xOffset = Math.round((Math.random() - 0.5) * 48);
    setHearts((prev) => [...prev.slice(-24), { id, color: chosenColor, xOffset }]);
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1700);
  }, []);

  const stopMediaTracks = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
  }, []);

  // Load any Supabase-persisted live streams on mount
  useEffect(() => {
    fetchActiveSupabaseLiveStreams()
      .then((remote) => {
        if (remote.length === 0) return;
        const map = new Map<string, LiveStreamRoom>();
        liveStreams.forEach((s) => map.set(s.id, s));
        remote.forEach((s) => {
          if (!map.has(s.id)) map.set(s.id, s);
        });
        onLiveStreamsChange(Array.from(map.values()));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialMode === 'broadcast' && mode === 'browse') {
      setMode('setup');
    }
  }, [initialMode, mode]);

  // Request camera & microphone whenever entering setup
  const startCameraPreview = useCallback(
    async (facing: 'user' | 'environment') => {
      setCameraError(null);
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Camera access is unavailable in this browser context. You can still host live audio/chat.'
        );
        return null;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: true,
        });
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // Hot-swap tracks on active WebRTC peer connections when flipping camera
        const nextVideoTrack = stream.getVideoTracks()[0];
        if (nextVideoTrack) {
          peerConnectionsRef.current.forEach((pc) => {
            const sender = pc
              .getSenders()
              .find((s) => s.track && s.track.kind === 'video');
            if (sender) {
              sender.replaceTrack(nextVideoTrack).catch(() => {});
            }
          });
        }
        return stream;
      } catch {
        setCameraError(
          'Allow camera & microphone permissions to broadcast live video.'
        );
        return null;
      }
    },
    []
  );

  useEffect(() => {
    if (mode === 'setup' || mode === 'broadcasting') {
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      } else if (mode === 'setup' && !localStreamRef.current) {
        startCameraPreview(facingMode);
      }
    }
  }, [mode, facingMode, startCameraPreview]);

  useEffect(() => {
    return () => {
      if (activeStreamIdRef.current && mode === 'broadcasting') {
        realtimeClient.emitLiveStop(activeStreamIdRef.current);
        endSupabaseLiveStream(activeStreamIdRef.current);
      } else if (activeStreamIdRef.current && mode === 'watching') {
        realtimeClient.emitLiveLeave(activeStreamIdRef.current);
      }
      supabaseRoomRef.current?.unsubscribe();
      stopMediaTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Broadcast live timer
  useEffect(() => {
    if (mode !== 'broadcasting') {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  // Subscribe to WebSocket + Supabase Realtime room events for active stream
  useEffect(() => {
    const streamId = activeRoom?.id;
    if (!streamId) return;

    activeStreamIdRef.current = streamId;
    setLiveViewerCount(Math.max(1, activeRoom.viewerCount));
    setLiveLikesCount(activeRoom.likesCount ?? 0);
    setComments(initialCommentsByStream[streamId] ?? []);

    fetchLiveStreamComments(streamId)
      .then((rows) => {
        if (rows.length === 0) return;
        setComments((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...rows.filter((r) => !seen.has(r.id))];
        });
      })
      .catch(() => {});

    const supaRoom = subscribeToLiveStreamRoom(streamId, {
      onComment: (c) => {
        setComments((prev) =>
          prev.some((x) => x.id === c.id) ? prev : [...prev, c]
        );
      },
      onHeart: (color) => {
        setLiveLikesCount((n) => n + 1);
        spawnFloatingHeart(color);
      },
      onViewerCount: (cnt) => {
        setLiveViewerCount((prev) => Math.max(prev, cnt));
      },
      onEnded: () => {
        if (mode === 'watching') {
          onShowToast('Live broadcast ended');
          setMode('browse');
          setSelectedStream(null);
        }
      },
    });
    supabaseRoomRef.current = supaRoom;

    const unsubWs = realtimeClient.subscribeLiveEvents({
      onLiveStats: (sid, viewers, likes) => {
        if (sid !== streamId) return;
        setLiveViewerCount(Math.max(1, viewers));
        setLiveLikesCount(likes);
      },
      onLiveComment: (sid, comment) => {
        if (sid !== streamId) return;
        setComments((prev) =>
          prev.some((c) => c.id === comment.id) ? prev : [...prev, comment]
        );
      },
      onLiveHeart: (sid, color) => {
        if (sid !== streamId) return;
        spawnFloatingHeart(color);
      },
      onLiveEnded: (sid) => {
        if (sid !== streamId) return;
        if (mode === 'watching') {
          onShowToast('Host ended the live stream');
          setViewerConnected(false);
          setSelectedStream(null);
          setMode('browse');
        }
      },
      onLiveViewerJoined: async (sid, viewerSocketId) => {
        if (sid !== streamId || mode !== 'broadcasting') return;
        if (typeof RTCPeerConnection === 'undefined') return;
        try {
          const pc = new RTCPeerConnection(RTC_CONFIG);
          peerConnectionsRef.current.set(viewerSocketId, pc);

          if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((track) => {
              pc.addTrack(track, localStreamRef.current!);
            });
          }

          pc.onicecandidate = (ev) => {
            if (ev.candidate) {
              realtimeClient.emitLiveRtcSignal({
                targetSocketId: viewerSocketId,
                streamId,
                signal: { candidate: ev.candidate.toJSON() },
              });
            }
          };

          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          realtimeClient.emitLiveRtcSignal({
            targetSocketId: viewerSocketId,
            streamId,
            signal: { sdp: pc.localDescription },
          });
        } catch {
          // Non-fatal in constrained WebRTC environments
        }
      },
      onLiveRtcSignal: async (sid, fromSocketId, signal) => {
        if (sid !== streamId || typeof RTCPeerConnection === 'undefined') return;
        try {
          let pc = peerConnectionsRef.current.get(fromSocketId);
          if (!pc && mode === 'watching') {
            pc = new RTCPeerConnection(RTC_CONFIG);
            peerConnectionsRef.current.set(fromSocketId, pc);
            pc.ontrack = (ev) => {
              const stream = ev.streams[0];
              if (stream && remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = stream;
                setViewerConnected(true);
              }
            };
            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                realtimeClient.emitLiveRtcSignal({
                  targetSocketId: fromSocketId,
                  streamId,
                  signal: { candidate: ev.candidate.toJSON() },
                });
              }
            };
          }
          if (!pc) return;

          if (signal.sdp) {
            const desc = new RTCSessionDescription(
              signal.sdp as RTCSessionDescriptionInit
            );
            await pc.setRemoteDescription(desc);
            if (desc.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              realtimeClient.emitLiveRtcSignal({
                targetSocketId: fromSocketId,
                streamId,
                signal: { sdp: pc.localDescription },
              });
            }
          } else if (signal.candidate) {
            await pc.addIceCandidate(
              new RTCIceCandidate(signal.candidate as RTCIceCandidateInit)
            );
          }
        } catch {
          // Ignore transient ICE negotiation errors
        }
      },
    });

    if (mode === 'watching') {
      realtimeClient.emitLiveJoin(streamId);
    }

    return () => {
      if (mode === 'watching') {
        realtimeClient.emitLiveLeave(streamId);
      }
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
      supaRoom.unsubscribe();
      unsubWs();
      activeStreamIdRef.current = null;
      setViewerConnected(false);
    };
  }, [
    activeRoom?.id,
    activeRoom?.likesCount,
    activeRoom?.viewerCount,
    initialCommentsByStream,
    mode,
    onShowToast,
    spawnFloatingHeart,
  ]);

  const handleStartBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = liveTitle.trim() || `${currentProfile.displayName} is Live`;

    if (!localStreamRef.current) {
      await startCameraPreview(facingMode);
    }

    const generatedId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const remoteStream = authUserId
      ? await createSupabaseLiveStream({
          id: generatedId,
          hostId: authUserId,
          creator: currentProfile,
          title,
        })
      : null;

    const room: LiveStreamRoom = remoteStream ?? {
      id: generatedId,
      hostId: authUserId ?? currentProfile.id,
      hostSocketId: realtimeClient.getClientId() ?? undefined,
      hostHandle: currentProfile.handle,
      hostName: currentProfile.displayName,
      hostColor: currentProfile.avatarColor,
      title,
      viewerCount: 1,
      likesCount: 0,
      startedAt: new Date().toISOString(),
      status: 'live',
    };

    setActiveBroadcast(room);
    setMode('broadcasting');
    realtimeClient.emitLiveStart({
      streamId: room.id,
      hostId: room.hostId,
      hostHandle: room.hostHandle,
      hostName: room.hostName,
      hostColor: room.hostColor,
      title: room.title,
    });
    onShowToast('You are LIVE');
  };

  const handleStopBroadcast = async () => {
    if (activeBroadcast) {
      realtimeClient.emitLiveStop(activeBroadcast.id);
      await endSupabaseLiveStream(activeBroadcast.id);
    }
    stopMediaTracks();
    setActiveBroadcast(null);
    setMode('browse');
    onShowToast('Live broadcast ended');
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    await startCameraPreview(nextFacing);
  };

  const handleToggleMic = () => {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
  };

  const handleSendHeart = () => {
    if (!activeRoom) return;
    const color = HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)];
    spawnFloatingHeart(color);
    setLiveLikesCount((n) => n + 1);
    realtimeClient.emitLiveHeart(activeRoom.id, color);
    supabaseRoomRef.current?.sendHeart(color);
  };

  const handleSendLiveComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !commentDraft.trim()) return;
    const text = commentDraft.trim();
    setCommentDraft('');

    const optimistic: LiveChatMessage = {
      id: `lc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      streamId: activeRoom.id,
      authorId: authUserId ?? currentProfile.id,
      authorHandle: currentProfile.handle,
      authorName: currentProfile.displayName,
      authorColor: currentProfile.avatarColor,
      text,
      createdAt: new Date().toISOString(),
    };

    setComments((prev) => [...prev, optimistic]);
    realtimeClient.emitLiveComment(activeRoom.id, optimistic);

    const saved = await persistLiveStreamComment({
      streamId: activeRoom.id,
      userId: authUserId,
      creator: currentProfile,
      text,
    });
    if (saved) {
      setComments((prev) =>
        prev.map((c) => (c.id === optimistic.id ? saved : c))
      );
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Broadcaster Setup View
  if (mode === 'setup') {
    return (
      <section
        aria-label="Go Live setup"
        className="h-full w-full bg-black text-white flex flex-col overflow-y-auto pb-20 lg:pb-8"
      >
        <div className="max-w-xl w-full mx-auto px-4 pt-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#FF0050] text-[11px] font-bold tracking-wide text-white">
                LIVE
              </span>
              <h1 className="text-base font-display font-bold">
                Go Live Studio
              </h1>
            </div>
            <button
              type="button"
              onClick={() => {
                stopMediaTracks();
                setMode('browse');
              }}
              aria-label="Back to live rooms"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/5"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form
            onSubmit={handleStartBroadcast}
            className="mt-4 flex-1 flex flex-col gap-4"
          >
            <div className="relative aspect-[9/16] max-h-[430px] w-full max-w-[300px] mx-auto rounded-3xl overflow-hidden bg-[#10131B] border border-white/15 shadow-2xl">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              {cameraError && (
                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-5 text-center gap-3">
                  <Camera className="w-9 h-9 text-white/45" />
                  <p className="text-xs text-white/75 leading-relaxed">
                    {cameraError}
                  </p>
                  <button
                    type="button"
                    onClick={() => startCameraPreview(facingMode)}
                    className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                  >
                    Retry Camera
                  </button>
                </div>
              )}

              <div className="absolute top-3 right-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  aria-label="Flip front or back camera"
                  className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:bg-black/80"
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleMic}
                  aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                  className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:bg-black/80"
                >
                  {micMuted ? (
                    <MicOff className="w-4 h-4 text-[#FF0050]" />
                  ) : (
                    <Mic className="w-4 h-4 text-[#00F2EA]" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="live-stream-title"
                className="block text-xs font-semibold text-white/70 mb-1.5"
              >
                Live Title
              </label>
              <input
                id="live-stream-title"
                type="text"
                maxLength={100}
                value={liveTitle}
                onChange={(e) => setLiveTitle(e.target.value)}
                placeholder={`What's happening right now, ${currentProfile.displayName}?`}
                className="w-full h-11 px-4 rounded-xl bg-[#12151E] border border-white/12 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FF0050]"
              />
            </div>

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#FF0050]/25"
            >
              <Radio className="w-4 h-4" />
              <span>Start Live Stream</span>
            </button>
          </form>
        </div>
      </section>
    );
  }

  // Active Broadcasting or Watching Room
  if ((mode === 'broadcasting' || mode === 'watching') && activeRoom) {
    const isHost = mode === 'broadcasting';

    return (
      <section
        aria-label={isHost ? 'Live broadcast room' : `Watching ${activeRoom.hostName} live`}
        className="h-full w-full bg-black text-white flex items-center justify-center relative overflow-hidden"
      >
        <div
          onClick={!isHost ? handleSendHeart : undefined}
          className="relative w-full h-full lg:max-h-[calc(100dvh-2rem)] lg:w-auto lg:aspect-[9/16] lg:rounded-3xl overflow-hidden bg-[#0B0D14] lg:border lg:border-white/15 shadow-2xl select-none"
        >
          {/* Live Video Stage */}
          {isHost ? (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${
                facingMode === 'user' ? 'scale-x-[-1]' : ''
              }`}
            />
          ) : (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
              {!viewerConnected && (
                <div className="absolute inset-0 bg-gradient-to-b from-[#111522] via-[#090B11] to-black flex flex-col items-center justify-center p-6 text-center gap-3 pointer-events-none">
                  <CreatorAvatar
                    name={activeRoom.hostName}
                    handle={activeRoom.hostHandle}
                    color={activeRoom.hostColor}
                    size="xl"
                  />
                  <div className="text-base font-display font-bold text-white">
                    {activeRoom.hostName}
                  </div>
                  <p className="text-xs text-white/65 max-w-[240px]">
                    {activeRoom.title}
                  </p>
                  <span className="text-[11px] font-medium text-[#00F2EA]">
                    Connected to Live Room · Tap screen to send hearts
                  </span>
                </div>
              )}
            </>
          )}

          {/* Top Live Overlay Header */}
          <div className="absolute top-0 inset-x-0 z-20 p-3.5 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 bg-black/45 backdrop-blur-md rounded-full pl-1.5 pr-3 py-1 border border-white/10">
              <CreatorAvatar
                name={activeRoom.hostName}
                handle={activeRoom.hostHandle}
                color={activeRoom.hostColor}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {activeRoom.hostName}
                </div>
                <div className="text-[10.5px] text-white/65 truncate">
                  {activeRoom.title}
                </div>
              </div>
              <span className="ml-1 px-1.5 py-0.5 rounded bg-[#FF0050] text-[10px] font-bold text-white shrink-0">
                LIVE
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="h-8 px-2.5 rounded-full bg-black/55 backdrop-blur-md border border-white/10 flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                <Eye className="w-3.5 h-3.5 text-[#00F2EA]" />
                <span>{liveViewerCount}</span>
              </div>
              {isHost && (
                <div className="h-8 px-2.5 rounded-full bg-black/55 backdrop-blur-md border border-white/10 flex items-center text-[11px] font-mono tabular-nums text-white/85">
                  {formatTimer(elapsedSec)}
                </div>
              )}
              {isHost ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStopBroadcast();
                  }}
                  aria-label="End live stream"
                  className="h-8 px-3 rounded-full bg-[#FF0050] hover:bg-[#e00046] text-white text-xs font-bold flex items-center gap-1"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>End</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStream(null);
                    setMode('browse');
                  }}
                  aria-label="Leave live stream"
                  className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/85 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Host Right Camera/Mic Controls */}
          {isHost && (
            <div className="absolute top-20 right-3 z-20 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleFlipCamera}
                aria-label="Flip camera"
                className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center justify-center"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={micMuted ? 'Unmute mic' : 'Mute mic'}
                className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center justify-center"
              >
                {micMuted ? (
                  <MicOff className="w-4 h-4 text-[#FF0050]" />
                ) : (
                  <Mic className="w-4 h-4 text-[#00F2EA]" />
                )}
              </button>
            </div>
          )}

          {/* Floating Hearts Layer */}
          <div className="pointer-events-none absolute right-5 bottom-28 z-20 w-16 h-64 overflow-visible">
            {hearts.map((h) => (
              <span
                key={h.id}
                style={{
                  transform: `translateX(${h.xOffset}px)`,
                  color: h.color,
                }}
                className="absolute bottom-0 right-2 animate-[bounce_1.4s_ease-out_forwards] opacity-90 transition-all duration-1000 -translate-y-44"
              >
                <Heart
                  className="w-6 h-6 fill-current drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
                />
              </span>
            ))}
          </div>

          {/* Bottom Real-Time Live Chat Overlay & Input */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-20 p-3.5 pb-16 lg:pb-4 bg-gradient-to-t from-black/95 via-black/70 to-transparent flex flex-col gap-2.5"
          >
            <div className="max-h-44 overflow-y-auto no-scrollbar space-y-1.5 pr-12">
              {comments.length === 0 ? (
                <p className="text-xs text-white/55">
                  Live chat is open. Say hello to everyone watching!
                </p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="inline-flex max-w-full items-baseline gap-1.5 px-2.5 py-1 rounded-xl bg-black/45 backdrop-blur-sm text-xs leading-snug"
                  >
                    <span className="font-bold text-[#00F2EA] shrink-0">
                      {c.authorHandle}
                    </span>
                    <span className="text-white/95 break-words">{c.text}</span>
                  </div>
                ))
              )}
              <div ref={commentsEndRef} />
            </div>

            <form
              onSubmit={handleSendLiveComment}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Comment live..."
                className="flex-1 h-10 px-3.5 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#00F2EA]"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                aria-label="Send live comment"
                className="w-10 h-10 rounded-full bg-[#FF0050] text-white flex items-center justify-center disabled:opacity-40 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleSendHeart}
                aria-label="Send floating heart"
                className="h-10 px-3 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-white flex items-center gap-1.5 shrink-0 active:scale-90 transition-transform"
              >
                <Heart className="w-4 h-4 text-[#FF0050] fill-[#FF0050]" />
                <span className="text-xs font-bold tabular-nums">
                  {liveLikesCount}
                </span>
              </button>
            </form>
          </div>
        </div>
      </section>
    );
  }

  // Browse Active Live Streams Feed
  return (
    <section
      aria-label="Live video streams"
      className="h-full w-full overflow-y-auto bg-black text-white pb-24 lg:pb-8"
    >
      <div className="max-w-4xl mx-auto px-4 pt-4">
        <div className="flex items-center justify-between pb-4 border-b border-white/10 gap-3">
          <div>
            <h1 className="text-lg font-display font-bold tracking-tight flex items-center gap-2">
              <Radio className="w-5 h-5 text-[#FF0050]" />
              <span>Live Streams</span>
            </h1>
            <p className="text-xs text-white/55 mt-0.5">
              Watch global creators live or start your own camera broadcast
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('setup')}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#FF0050]/20 whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              <span>Go Live</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to feed"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/65 hover:text-white hover:bg-white/5"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {liveStreams.length === 0 ? (
          <div className="py-16 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FF0050]/12 border border-[#FF0050]/25 flex items-center justify-center text-[#FF0050]">
              <Radio className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-display font-bold text-white">
                No active live streams right now
              </h2>
              <p className="text-xs text-white/55 max-w-sm mx-auto">
                Be the first creator to go live. Your followers and viewers across Global Video can join and chat in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMode('setup')}
              className="h-11 px-6 rounded-xl bg-gradient-to-r from-[#FF0050] to-[#FF2E54] text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              <span>Go Live Now</span>
            </button>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveStreams.map((stream) => (
              <button
                key={stream.id}
                type="button"
                onClick={() => {
                  setSelectedStream(stream);
                  setMode('watching');
                }}
                className="group relative aspect-[9/14] rounded-2xl overflow-hidden bg-[#10131C] border border-white/12 text-left hover:border-[#FF0050]/60 transition-colors"
              >
                <div className="absolute inset-0 bg-gradient-to-b from-[#171B2B] via-[#0D1018] to-black flex flex-col items-center justify-center p-5 text-center gap-2.5">
                  <CreatorAvatar
                    name={stream.hostName}
                    handle={stream.hostHandle}
                    color={stream.hostColor}
                    size="xl"
                  />
                  <span className="text-sm font-display font-bold text-white">
                    {stream.hostName}
                  </span>
                </div>

                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#FF0050] text-[10px] font-bold text-white">
                    LIVE
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/65 backdrop-blur-md text-[11px] font-semibold tabular-nums text-white flex items-center gap-1">
                    <Users className="w-3 h-3 text-[#00F2EA]" />
                    {stream.viewerCount}
                  </span>
                </div>

                <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/95 via-black/60 to-transparent">
                  <div className="text-sm font-semibold text-white line-clamp-2">
                    {stream.title}
                  </div>
                  <div className="mt-1 text-xs text-white/60 flex items-center gap-1.5">
                    <span>{stream.hostHandle}</span>
                    <span aria-hidden="true">·</span>
                    <span>Tap to watch</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
