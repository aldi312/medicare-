import React, { useEffect, useRef, useState } from "react";
import {
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import type { ChatMessage, UserRole } from "../../shared/types";
import { Avatar, formatDateTimeId } from "./UiPrimitives";

interface VideoConsultationRoomProps {
  consultationId: string;
  currentUserId: string;
  currentUserRole: UserRole;
  localName: string;
  remoteName: string;
  remoteRoleLabel: string;
  remotePhotoUrl?: string;
  initialMode: "video" | "audio";
  messages: ChatMessage[];
  onRefreshMessages: () => Promise<void>;
  onClose: () => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export function VideoConsultationRoom({
  consultationId,
  currentUserId,
  currentUserRole,
  localName,
  remoteName,
  remoteRoleLabel,
  remotePhotoUrl,
  initialMode,
  messages,
  onRefreshMessages,
  onClose,
  notify,
}: VideoConsultationRoomProps) {
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(initialMode === "video");
  const [speakerOn, setSpeakerOn] = useState(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [seconds, setSeconds] = useState(0);
  const [hasLocalMedia, setHasLocalMedia] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [remotePeerActive, setRemotePeerActive] = useState(false);
  const [turnConfigured, setTurnConfigured] = useState(false);
  const [rtcStatus, setRtcStatus] = useState<
    "connecting" | "connected_p2p" | "simulation_waiting"
  >("connecting");
  const [showChatDrawer, setShowChatDrawer] = useState(true);
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const lastSignalTsRef = useRef<number>(0);
  const leftSessionRef = useRef(false);

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  const stopTracks = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const initMediaAndRtc = async () => {
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: initialMode === "video" ? { facingMode } : false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          setHasLocalMedia(true);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        } catch {
          setHasLocalMedia(false);
        }
      }

      if (typeof RTCPeerConnection !== "undefined") {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        pcRef.current = pc;

        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((track) => {
            pc.addTrack(track, localStreamRef.current!);
          });
        }

        pc.ontrack = (ev) => {
          const [remoteStream] = ev.streams;
          if (remoteStream && remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
            setHasRemoteStream(true);
            setRtcStatus("connected_p2p");
          }
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            api
              .sendRtcSignal(consultationId, "ice", {
                candidate: ev.candidate.toJSON(),
              })
              .catch(() => {});
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "connected") {
            setRtcStatus("connected_p2p");
          }
        };
      }

      try {
        await api.sendRtcSignal(consultationId, "peer-join", {
          role: currentUserRole,
          mode: initialMode,
        });
        if (currentUserRole === "doctor" && pcRef.current) {
          const offer = await pcRef.current.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pcRef.current.setLocalDescription(offer);
          await api.sendRtcSignal(consultationId, "offer", { sdp: offer.sdp, type: offer.type });
        }
      } catch {
        // Non-blocking signaling error
      }
      if (!cancelled) {
        setRtcStatus((prev) => (prev === "connected_p2p" ? prev : "simulation_waiting"));
      }
    };

    initMediaAndRtc();

    const pollTimer = setInterval(async () => {
      if (cancelled || document.visibilityState === "hidden") return;
      try {
        const res = await api.getRtcSignals(consultationId, lastSignalTsRef.current);
        setTurnConfigured(res.turnConfigured);
        setRemotePeerActive(res.remotePeerActive);
        if (res.serverTimestamp) {
          lastSignalTsRef.current = res.serverTimestamp;
        }
        const pc = pcRef.current;
        for (const sig of res.signals) {
          if (!pc) continue;
          if (sig.type === "offer" && typeof sig.payload.sdp === "string") {
            await pc.setRemoteDescription(
              new RTCSessionDescription({ type: "offer", sdp: sig.payload.sdp })
            );
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await api.sendRtcSignal(consultationId, "answer", {
              sdp: answer.sdp,
              type: answer.type,
            });
          } else if (sig.type === "answer" && typeof sig.payload.sdp === "string") {
            if (pc.signalingState === "have-local-offer") {
              await pc.setRemoteDescription(
                new RTCSessionDescription({ type: "answer", sdp: sig.payload.sdp })
              );
            }
          } else if (sig.type === "ice" && sig.payload.candidate) {
            await pc.addIceCandidate(
              new RTCIceCandidate(sig.payload.candidate as RTCIceCandidateInit)
            );
          } else if (sig.type === "peer-join" && currentUserRole === "doctor") {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            await api.sendRtcSignal(consultationId, "offer", {
              sdp: offer.sdp,
              type: offer.type,
            });
          }
        }
        await onRefreshMessages();
      } catch {
        // Ignore transient polling hiccup
      }
    }, 2500);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      if (!leftSessionRef.current) {
        leftSessionRef.current = true;
        api.leaveRtcSession(consultationId).catch(() => {});
      }
      stopTracks();
    };
  }, [consultationId, currentUserRole]);

  const toggleMic = () => {
    const next = !micOn;
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicOn(next);
  };

  const toggleCam = () => {
    const next = !camOn;
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamOn(next);
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = !next;
    }
    setSpeakerOn(next);
    notify(next ? "Speaker diaktifkan." : "Speaker dibisukan.", "info");
  };

  const handleSwitchCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      notify("Perangkat kamera tidak tersedia pada browser ini.", "info");
      return;
    }
    const nextFacing = facingMode === "user" ? "environment" : "user";
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      const currentTrack = localStreamRef.current?.getVideoTracks()[0];
      let constraints: MediaTrackConstraints = { facingMode: nextFacing };
      if (videoInputs.length > 1 && currentTrack) {
        const currentId = currentTrack.getSettings().deviceId;
        const alt = videoInputs.find((d) => d.deviceId !== currentId) ?? videoInputs[0];
        constraints = { deviceId: { exact: alt.deviceId } };
      }
      const newStream = await navigator.mediaDevices.getUserMedia({ video: constraints });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (newVideoTrack && localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => {
          localStreamRef.current?.removeTrack(t);
          t.stop();
        });
        localStreamRef.current.addTrack(newVideoTrack);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        const sender = pcRef.current
          ?.getSenders()
          .find((s) => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
        setFacingMode(nextFacing);
        setCamOn(true);
        notify("Kamera berhasil dialihkan.", "success");
      }
    } catch {
      notify("Hanya satu kamera terdeteksi atau izin ganti kamera ditolak.", "info");
    }
  };

  const handleSendInCallChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      await api.sendConsultationMessage(consultationId, { text: chatText.trim() });
      setChatText("");
      await onRefreshMessages();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengirim pesan.", "error");
    } finally {
      setSendingChat(false);
    }
  };

  const handleInCallUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    attachmentType: "image" | "document"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      notify("Format SVG tidak diizinkan demi keamanan. Gunakan PNG, JPG, WEBP, atau PDF.", "error");
      e.target.value = "";
      return;
    }
    if (file.size > 450_000) {
      notify("Ukuran lampiran maksimal 450 KB.", "error");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      try {
        await api.sendConsultationMessage(consultationId, {
          text:
            attachmentType === "document"
              ? `Dokumen medis dikirim saat Video Call: ${file.name}`
              : `Foto dikirim saat Video Call: ${file.name}`,
          attachmentName: file.name,
          attachmentType,
          attachmentUrl: reader.result,
        });
        await onRefreshMessages();
        notify(`"${file.name}" terkirim ke ruang konsultasi.`, "success");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Gagal mengirim dokumen.", "error");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleEndCall = () => {
    if (!leftSessionRef.current) {
      leftSessionRef.current = true;
      api.leaveRtcSession(consultationId).catch(() => {});
    }
    stopTracks();
    onClose();
  };

  const statusText =
    rtcStatus === "connected_p2p"
      ? "WebRTC Peer-to-Peer Terhubung"
      : remotePeerActive
        ? "Signaling WebRTC Aktif (Menyambungkan Media)"
        : turnConfigured
          ? "Menunggu Pihak Lawan Bergabung"
          : "Mode Simulasi Lokal — Menunggu Pihak Lawan (TURN Eksternal Belum Dikonfigurasi)";

  return (
    <div className="fixed inset-0 z-50 bg-[#0d222e] text-white flex flex-col">
      {/* Top Bar */}
      <header className="px-4 sm:px-6 py-3 bg-[#173B4D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#087E8B] flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight">
              Ruang Konsultasi Video MediCare+
            </h2>
            <p className="text-[11px] text-[#13B8A6] flex items-center gap-1.5 mt-0.5">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>{statusText}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-xl bg-black/30 text-xs font-mono tabular-nums flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#13B8A6]" />
            {formatTimer(seconds)}
          </span>
          <button
            type="button"
            onClick={() => setShowChatDrawer((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
              showChatDrawer ? "bg-[#087E8B] text-white" : "bg-white/10 text-white"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Chat & Dokumen</span>
          </button>
        </div>
      </header>

      {/* Main Video Stage + Optional Side Chat */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div className="flex-1 p-4 sm:p-6 flex flex-col justify-between gap-4 min-h-0">
          {/* Remote + Local Video Grid */}
          <div className="flex-1 grid md:grid-cols-2 gap-4 min-h-[260px]">
            {/* Remote Participant Panel (Dokter atau Pasien) */}
            <div className="relative rounded-3xl bg-[#173B4D] border border-white/10 overflow-hidden flex flex-col items-center justify-center p-6">
              {hasRemoteStream ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted={!speakerOn}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="text-center space-y-3 z-10">
                  <Avatar src={remotePhotoUrl} name={remoteName} size="xl" />
                  <div>
                    <p className="text-base font-bold">{remoteName}</p>
                    <p className="text-xs text-[#13B8A6] mt-0.5">{remoteRoleLabel}</p>
                    <p className="text-[11px] text-white/65 mt-2 max-w-xs mx-auto">
                      {remotePeerActive
                        ? "Pihak lawan hadir di ruang konsultasi. Menunggu aliran video..."
                        : "Simulasi tampilan pihak lawan aktif hingga peserta kedua membuka ruang panggilan ini."}
                    </p>
                  </div>
                </div>
              )}
              <span className="absolute bottom-3 left-3 px-3 py-1 rounded-xl bg-black/50 backdrop-blur text-[11px] font-semibold">
                {remoteRoleLabel}: {remoteName}
              </span>
            </div>

            {/* Local Participant Panel */}
            <div className="relative rounded-3xl bg-[#132f3e] border border-white/10 overflow-hidden flex flex-col items-center justify-center p-6">
              {hasLocalMedia && camOn ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="text-center space-y-2 z-10">
                  <Avatar name={localName} size="xl" />
                  <p className="text-sm font-bold">{localName} (Anda)</p>
                  <p className="text-[11px] text-white/65">
                    {!camOn
                      ? "Kamera dimatikan"
                      : "Perangkat kamera tidak terdeteksi — mode simulasi audio/chat aktif"}
                  </p>
                </div>
              )}
              <span className="absolute bottom-3 left-3 px-3 py-1 rounded-xl bg-black/50 backdrop-blur text-[11px] font-semibold">
                Anda ({currentUserRole === "doctor" ? "Dokter" : "Pasien"}) ·{" "}
                {micOn ? "Mic Aktif" : "Mic Dibisukan"}
              </span>
            </div>
          </div>

          {/* Control Dock */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={toggleMic}
              aria-label="Toggle Mikrofon"
              className={`h-12 px-4 rounded-2xl flex items-center gap-2 text-xs font-semibold transition-colors ${
                micOn ? "bg-white/15 hover:bg-white/25" : "bg-red-600 hover:bg-red-700"
              }`}
            >
              {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{micOn ? "Mute Mic" : "Unmute"}</span>
            </button>

            <button
              type="button"
              onClick={toggleCam}
              aria-label="Toggle Kamera"
              className={`h-12 px-4 rounded-2xl flex items-center gap-2 text-xs font-semibold transition-colors ${
                camOn ? "bg-white/15 hover:bg-white/25" : "bg-red-600 hover:bg-red-700"
              }`}
            >
              {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              <span className="hidden sm:inline">{camOn ? "Kamera On" : "Kamera Off"}</span>
            </button>

            <button
              type="button"
              onClick={handleSwitchCamera}
              aria-label="Ganti Kamera"
              className="h-12 px-4 rounded-2xl bg-white/15 hover:bg-white/25 flex items-center gap-2 text-xs font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">Switch Kamera</span>
            </button>

            <button
              type="button"
              onClick={toggleSpeaker}
              aria-label="Kontrol Speaker"
              className={`h-12 px-4 rounded-2xl flex items-center gap-2 text-xs font-semibold transition-colors ${
                speakerOn ? "bg-white/15 hover:bg-white/25" : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              {speakerOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{speakerOn ? "Speaker On" : "Speaker Off"}</span>
            </button>

            <button
              type="button"
              onClick={handleEndCall}
              className="h-12 px-5 rounded-2xl bg-red-600 hover:bg-red-700 text-white flex items-center gap-2 text-xs font-bold"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Akhiri Panggilan</span>
            </button>
          </div>
        </div>

        {/* In-Call Chat & Medical Document Upload Sidebar */}
        {showChatDrawer && (
          <aside className="lg:w-96 bg-white text-[#173B4D] border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col max-h-[45vh] lg:max-h-full">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold">Chat & Dokumen Selama Panggilan</p>
                <p className="text-[11px] text-[#81909D]">Pesan langsung tersimpan ke sesi medis</p>
              </div>
              <button
                type="button"
                onClick={() => setShowChatDrawer(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 lg:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#F5F8FC]">
              {messages.map((m) => {
                const isMe = m.senderId === currentUserId;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-3 text-xs ${
                        isMe
                          ? "bg-[#087E8B] text-white"
                          : "bg-white border border-slate-200/80 text-[#173B4D]"
                      }`}
                    >
                      <p className="font-semibold opacity-75 text-[10px] mb-1">{m.senderName}</p>
                      {m.attachmentUrl && m.attachmentType === "image" && (
                        <img
                          src={m.attachmentUrl}
                          alt={m.attachmentName || "Lampiran"}
                          className="rounded-xl max-h-32 object-cover mb-1.5"
                        />
                      )}
                      {m.attachmentName && m.attachmentType === "document" && (
                        <div className="flex items-center gap-1.5 font-semibold underline mb-1">
                          <FileText className="w-3.5 h-3.5" />
                          <span>{m.attachmentName}</span>
                        </div>
                      )}
                      <p>{m.text}</p>
                    </div>
                    <span className="text-[10px] text-[#81909D] mt-0.5">
                      {formatDateTimeId(m.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSendInCallChat}
              className="p-3 border-t border-slate-100 bg-white flex items-center gap-2"
            >
              <label
                title="Unggah foto keluhan"
                className="cursor-pointer w-9 h-9 rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] flex items-center justify-center shrink-0"
              >
                <ImageIcon className="w-4 h-4 text-[#173B4D]" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleInCallUpload(e, "image")}
                  className="hidden"
                />
              </label>
              <label
                title="Unggah dokumen medis (PDF/Gambar)"
                className="cursor-pointer w-9 h-9 rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] flex items-center justify-center shrink-0"
              >
                <FileText className="w-4 h-4 text-[#173B4D]" />
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => handleInCallUpload(e, "document")}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Ketik pesan..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatText.trim()}
                className="w-9 h-9 rounded-xl bg-[#087E8B] text-white flex items-center justify-center disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
