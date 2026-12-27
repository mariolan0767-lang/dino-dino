import { io, Socket } from 'socket.io-client';
import { getSavedToken } from './storage';

let socketInstance: Socket | null = null;
let lastToken: string | null = null;

export function getSocket(): Socket | null {
  const token = getSavedToken();
  if (!token) {
    disconnectSocket();
    return null;
  }
  if (socketInstance && lastToken === token) {
    return socketInstance;
  }
  disconnectSocket();
  lastToken = token;

  socketInstance = io({
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
    lastToken = null;
  }
}
