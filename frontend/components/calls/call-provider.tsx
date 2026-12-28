"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useCurrentUser } from "@/components/use-current-user";
import { installAudioUnlock, playRingback, playRingtone } from "@/lib/sound";
import { CallOverlay } from "./call-overlay";

export type CallPerson = { id: number; username: string; avatar: string | null };
export type CallState = {
  phase: "calling" | "incoming" | "connecting" | "active";
  id: string | null;
  person: CallPerson;
  video: boolean;
  startedAt: number | null;
};

type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type ServerEvent = {
  type: string;
  id: string;
  reason?: string;
  video?: boolean;
  from?: CallPerson;
  ice_servers?: RTCIceServer[];
  data?: Signal;
};

const RING_LIMIT_MS = 45_000;
const CallContext = createContext<{ start: (person: CallPerson, video: boolean) => void; busy: boolean } | null>(null);

export function useCall() {
  const value = useContext(CallContext);
  if (!value) throw new Error("useCall must be used inside CallProvider");
  return value;
}

async function openMedia(video: boolean) {
  const audio = { echoCancellation: true, noiseSuppression: true };
  if (!navigator.mediaDevices) throw new Error("unsupported");
  if (!video) return navigator.mediaDevices.getUserMedia({ audio });
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio,
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
    });
  } catch {
    // Without a usable camera people can still talk, and see the other person.
    return navigator.mediaDevices.getUserMedia({ audio });
  }
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { user } = useCurrentUser();
  const [call, setCallState] = useState<CallState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const callRef = useRef<CallState | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([]);
  // Network routes can arrive before the other side's description; they wait here.
  const candidatesRef = useRef<RTCIceCandidateInit[]>([]);

  const setCall = useCallback((next: CallState | null) => {
    callRef.current = next;
    setCallState(next);
  }, []);

  const send = useCallback((message: object) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(message));
    return true;
  }, []);

  const cleanUp = useCallback(
    (message: string | null = null) => {
      peerRef.current?.close();
      peerRef.current = null;
      mediaRef.current?.getTracks().forEach((track) => track.stop());
      mediaRef.current = null;
      candidatesRef.current = [];
      setLocalStream(null);
      setRemoteStream(null);
      setCall(null);
      setNotice(message);
    },
    [setCall],
  );

  const hangUp = useCallback(
    (message: string | null = null) => {
      const id = callRef.current?.id;
      if (id) send({ type: "end", id });
      cleanUp(message);
    },
    [cleanUp, send],
  );

  const createPeer = useCallback(() => {
    const current = callRef.current;
    const media = mediaRef.current;
    if (!current || !media) return null;
    const peer = new RTCPeerConnection({ iceServers: iceServersRef.current });
    peerRef.current = peer;
    media.getTracks().forEach((track) => peer.addTrack(track, media));
    peer.onicecandidate = ({ candidate }) => {
      if (candidate) send({ type: "signal", data: { candidate: candidate.toJSON() } });
    };
    peer.ontrack = ({ streams }) => setRemoteStream(streams[0] ?? null);
    peer.onconnectionstatechange = () => {
      if (peerRef.current !== peer || !callRef.current) return;
      if (peer.connectionState === "connected") {
        setCall({ ...callRef.current, phase: "active", startedAt: callRef.current.startedAt ?? Date.now() });
      } else if (peer.connectionState === "failed") {
        hangUp("calls.connectionFailed");
      }
    };
    return peer;
  }, [hangUp, send, setCall]);

  const handleSignal = useCallback(
    async (data: Signal) => {
      const peer = peerRef.current;
      if (!peer) return;
      if (data.description) {
        await peer.setRemoteDescription(data.description);
        for (const candidate of candidatesRef.current.splice(0)) await peer.addIceCandidate(candidate);
        if (data.description.type === "offer") {
          await peer.setLocalDescription();
          send({ type: "signal", data: { description: peer.localDescription } });
        }
      } else if (data.candidate) {
        if (peer.remoteDescription) await peer.addIceCandidate(data.candidate);
        else candidatesRef.current.push(data.candidate);
      }
    },
    [send],
  );

  const handleEvent = useCallback(
    async (event: ServerEvent) => {
      const current = callRef.current;
      if (event.type === "incoming" && event.from) {
        // Already on a call in this tab: the server reports "busy" to other callers.
        if (current) return;
        setNotice(null);
        setCall({ phase: "incoming", id: event.id, person: event.from, video: event.video === true, startedAt: null });
      } else if (event.type === "failed") {
        cleanUp(`calls.reason.${event.reason ?? "unavailable"}`);
      } else if (event.type === "started") {
        iceServersRef.current = event.ice_servers ?? [];
        if (current?.phase === "calling") setCall({ ...current, id: event.id });
        else send({ type: "end", id: event.id });
      } else if (!current || event.id !== current.id) {
        return;
      } else if (event.type === "accepted") {
        const peer = createPeer();
        if (!peer) return;
        setCall({ ...current, phase: "connecting" });
        if (current.video && !mediaRef.current?.getVideoTracks().length) {
          peer.addTransceiver("video", { direction: "recvonly" });
        }
        await peer.setLocalDescription();
        send({ type: "signal", data: { description: peer.localDescription } });
      } else if (event.type === "connected") {
        iceServersRef.current = event.ice_servers ?? [];
        createPeer();
      } else if (event.type === "signal" && event.data) {
        await handleSignal(event.data);
      } else if (event.type === "handled") {
        cleanUp();
      } else if (event.type === "ended") {
        const quiet = current.phase === "incoming";
        cleanUp(quiet ? null : event.reason === "declined" ? "calls.reason.declined" : "calls.ended");
      }
    },
    [cleanUp, createPeer, handleSignal, send, setCall],
  );

  const handlerRef = useRef(handleEvent);
  handlerRef.current = handleEvent;

  useEffect(() => {
    if (!user) return;
    installAudioUnlock();
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Setup messages must be applied one after the other, in the order they arrive.
    let queue = Promise.resolve();
    const connect = () => {
      const socket = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws/calls/`);
      socketRef.current = socket;
      socket.onmessage = ({ data }) => {
        queue = queue
          .then(() => handlerRef.current(JSON.parse(data)))
          .catch((error) => console.error("Call message failed.", error));
      };
      socket.onclose = () => {
        if (stopped) return;
        if (callRef.current) cleanUp("calls.connectionLost");
        retry = setTimeout(connect, 3000);
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socketRef.current?.close();
      cleanUp();
    };
  }, [user?.id, cleanUp]);

  const phase = call?.phase;
  const inCall = Boolean(call);

  useEffect(() => {
    if (!inCall) return;
    const heartbeat = setInterval(() => send({ type: "ping" }), 25_000);
    return () => clearInterval(heartbeat);
  }, [inCall, send]);

  useEffect(() => {
    if (phase !== "calling" && phase !== "incoming") return;
    const ring = phase === "calling" ? playRingback : playRingtone;
    ring();
    const sound = setInterval(ring, 3000);
    const limit =
      phase === "calling" ? setTimeout(() => hangUp("calls.noAnswer"), RING_LIMIT_MS) : undefined;
    return () => {
      clearInterval(sound);
      clearTimeout(limit);
    };
  }, [phase, hangUp]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Opens the microphone (and camera); false when refused or when the call is already over. */
  async function prepareMedia(expected: CallState) {
    try {
      const media = await openMedia(expected.video);
      if (callRef.current !== expected) {
        media.getTracks().forEach((track) => track.stop());
        return false;
      }
      mediaRef.current = media;
      setLocalStream(media);
      return true;
    } catch {
      if (callRef.current === expected) hangUp("calls.noMicrophone");
      return false;
    }
  }

  async function start(person: CallPerson, video: boolean) {
    if (callRef.current) return;
    setNotice(null);
    const next: CallState = { phase: "calling", id: null, person, video, startedAt: null };
    setCall(next);
    if ((await prepareMedia(next)) && !send({ type: "start", to: person.id, video })) {
      cleanUp("calls.connectionLost");
    }
  }

  async function accept() {
    const current = callRef.current;
    if (current?.phase !== "incoming") return;
    const next: CallState = { ...current, phase: "connecting" };
    setCall(next);
    if (await prepareMedia(next)) send({ type: "accept", id: next.id });
  }

  return (
    <CallContext.Provider value={{ start: (person, video) => void start(person, video), busy: inCall }}>
      {children}
      <CallOverlay
        call={call}
        notice={notice}
        localStream={localStream}
        remoteStream={remoteStream}
        onAccept={() => void accept()}
        onHangUp={() => hangUp()}
      />
    </CallContext.Provider>
  );
}
