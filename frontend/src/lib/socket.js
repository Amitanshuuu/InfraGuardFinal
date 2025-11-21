// TEMP: restored by automation — verify and remove if needed
// Singleton Socket.IO client instance with lazy initialization.
import { io } from 'socket.io-client';

let socketInstance = null;

const deriveBaseOrigin = () => {
  const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
  try {
    const url = new URL(base);
    // Remove trailing /api if present
    const pathname = url.pathname.replace(/\/api\/?$/, '/');
    return `${url.protocol}//${url.host}`;
  } catch (error) {
    return 'http://localhost:5000';
  }
};

export const getSocket = () => {
  if (socketInstance) {
    return socketInstance;
  }

  const origin = deriveBaseOrigin();
  socketInstance = io(origin, {
    withCredentials: true,
    autoConnect: true,
    transports: ['websocket', 'polling']
  });

  // TEMP: connection debug — remove if noisy
  socketInstance.on('connect', () => {
    // eslint-disable-next-line no-console
    console.log('[socket] connected', socketInstance.id);
  });
  socketInstance.on('disconnect', (reason) => {
    // eslint-disable-next-line no-console
    console.log('[socket] disconnected', reason);
  });

  return socketInstance;
};

export default getSocket;
