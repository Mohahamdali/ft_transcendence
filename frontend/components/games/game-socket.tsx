"use client";

import { useEffect, useState } from "react";
import type { Game } from "./types";

const GAME_EVENT = "game-updated";
const RECONNECT_EVENT = "games-reconnected";

/** One connection per tab; it passes every game change on as a window event. */
export function GameSocket() {
  useEffect(() => {
    let closed = false;
    let opened = false;
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Nginx closes connections that stay silent.
    const heartbeat = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send("{}");
    }, 25000);

    const connect = () => {
      const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${scheme}//${window.location.host}/ws/games/`);
      socket.onopen = () => {
        // Moves made while offline were missed, so pages load the game again.
        if (opened) window.dispatchEvent(new Event(RECONNECT_EVENT));
        opened = true;
      };
      socket.onmessage = ({ data }) => {
        try {
          const event = JSON.parse(data);
          if (event.type === "game") window.dispatchEvent(new CustomEvent<Game>(GAME_EVENT, { detail: event.game }));
        } catch {
          // Ignore an unreadable event; the next one carries the full state.
        }
      };
      socket.onclose = ({ code }) => {
        if (!closed && code !== 4401) retry = setTimeout(connect, 3000);
      };
    };

    connect();
    return () => {
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(retry);
      socket?.close();
    };
  }, []);

  return null;
}

/** Calls back for every change to one of the user's games, and after a reconnection. */
export function useGameEvents(onGame: (game: Game) => void, onReconnect?: () => void) {
  useEffect(() => {
    const changed = (event: Event) => onGame((event as CustomEvent<Game>).detail);
    const reconnected = () => onReconnect?.();
    window.addEventListener(GAME_EVENT, changed);
    window.addEventListener(RECONNECT_EVENT, reconnected);
    return () => {
      window.removeEventListener(GAME_EVENT, changed);
      window.removeEventListener(RECONNECT_EVENT, reconnected);
    };
  }, [onGame, onReconnect]);
}

export function newest(first: Game, second: Game): Game {
  return first.updated_at >= second.updated_at ? first : second;
}

/** The latest known state of a game that was received once, for example in a message. */
export function useLiveGame(initial: Game): [Game, (game: Game) => void] {
  const [live, setLive] = useState(initial);
  const game = live.id === initial.id ? newest(live, initial) : initial;
  const [update] = useState(
    () => (next: Game) => setLive((current) => (current.id === next.id ? newest(next, current) : current)),
  );
  useGameEvents(update);
  return [game, update];
}
