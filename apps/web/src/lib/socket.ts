import { io, Socket } from 'socket.io-client';
import { useEffect, useRef } from 'react';

let socket: Socket | null = null;

const WS_ORIGIN = (import.meta.env.VITE_WS_URL || '').replace(/\/+$/, '');
const WS_NAMESPACE = WS_ORIGIN ? `${WS_ORIGIN}/ws` : '/ws';

export function connectSocket(token: string) {
  if (socket?.connected) return socket;
  socket?.disconnect();
  socket = io(WS_NAMESPACE, {
    path: '/socket.io',
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 8,
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export function useSocketEvent<T = unknown>(event: string, handler: (payload: T) => void, enabled = true) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) return;
    const s = getSocket();
    if (!s) return;
    const listener = (payload: T) => handlerRef.current(payload);
    s.on(event, listener);
    return () => {
      s.off(event, listener);
    };
  }, [event, enabled]);
}
