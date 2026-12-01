import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { getAccessToken } from '../lib/api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
const SocketContext = createContext({ socket: null, lastEvent: null });

const EVENT_TYPES = ['notification:new', 'transaction:new', 'fraud:blocked', 'session:anomaly', 'split:updated'];

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [lastEvent, setLastEvent] = useState(null);

  useEffect(() => {
    if (!user) return undefined;
    const token = getAccessToken();
    if (!token) return undefined;

    const connection = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
    const handlers = EVENT_TYPES.map((type) => {
      const handler = (payload) => setLastEvent({ type, payload, at: Date.now() });
      connection.on(type, handler);
      return [type, handler];
    });
    setSocket(connection);

    return () => {
      handlers.forEach(([type, handler]) => connection.off(type, handler));
      connection.close();
      setSocket(null);
    };
  }, [user?.id]);

  return <SocketContext.Provider value={{ socket, lastEvent }}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
