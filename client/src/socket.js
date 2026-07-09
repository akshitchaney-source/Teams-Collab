import { io } from 'socket.io-client';

const SOCKET_URL = window.location.hostname === 'localhost' ? 'http://localhost:5000' : window.location.origin;

export const initSocket = () => {
  return io(SOCKET_URL, {
    autoConnect: false,
    reconnectionAttempts: 5,
    timeout: 10000,
  });
};
