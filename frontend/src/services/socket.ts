import { io, Socket } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV
    ? `http://${window.location.hostname}:3333`
    : window.location.origin);

export const socket: Socket = io(SOCKET_URL, {
  autoConnect: true,
  reconnection: true,
});
