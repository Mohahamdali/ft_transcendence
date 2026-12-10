"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ChatSocketEvent = { type?: string; [key: string]: unknown };

export function useChatSocket(
  roomName: string | null,
  enabled: boolean,
  onEvent: (event: ChatSocketEvent) => void,
) {
  const socketRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  const [connected, setConnected] = useState(false);
  onEventRef.current = onEvent;

  useEffect(() => {
    setConnected(false);
    if (!roomName || !enabled) return;

    let closed = false;
    let retryDelay = 1000;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (closed) return;
      const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(
        `${scheme}//${window.location.host}/ws/chat/${roomName}/`,
      );
      socketRef.current = socket;

      socket.onopen = () => {
        retryDelay = 1000;
        setConnected(true);
        onEventRef.current({ type: "opened" });
        heartbeat = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "heartbeat" }));
          }
        }, 25000);
      };

      socket.onmessage = ({ data }) => {
        if (socketRef.current !== socket) return;
        try {
          onEventRef.current(JSON.parse(data));
        } catch {
          onEventRef.current({ type: "malformed" });
        }
      };

      socket.onclose = ({ code }) => {
        if (heartbeat) clearInterval(heartbeat);
        if (closed || socketRef.current !== socket) return;
        socketRef.current = null;
        setConnected(false);
        onEventRef.current({ type: "closed", code });
        if (code === 4401 || code === 4403) return;
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15000);
      };

      socket.onerror = () => setConnected(false);
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (heartbeat) clearInterval(heartbeat);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [enabled, roomName]);

  const send = useCallback((event: object) => {
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(event));
    return true;
  }, []);

  return { connected, send };
}
