import React, { useEffect, useState } from 'react';
import { webSocketService } from '../services/websocket.service';

const ConnectionStatus: React.FC = () => {
  const [isConnected, setIsConnected] = useState<boolean>(webSocketService.isConnected());

  useEffect(() => {
    // Initial state sync and subscribe to connection changes
    setIsConnected(webSocketService.isConnected());
    const off = webSocketService.on<boolean>('connected', (flag) => setIsConnected(!!flag));
    return () => off();
  }, []);

  const statusStyle = {
    position: 'fixed' as const,
    bottom: '16px',
    right: '16px',
    padding: '8px 12px',
    backgroundColor: isConnected ? '#e6f7e6' : '#fff3e6',
    color: isConnected ? '#2e7d32' : '#e65100',
    borderRadius: '4px',
    boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '14px',
    border: `1px solid ${isConnected ? '#a5d6a7' : '#ffcc80'}`
  };

  return (
    <div style={statusStyle}>
      <div style={{
        width: '10px',
        height: '10px',
        borderRadius: '50%',
        backgroundColor: isConnected ? '#4caf50' : '#ff9800',
        flexShrink: 0
      }} />
      <span>{isConnected ? 'Connecté' : 'Déconnecté'}</span>
    </div>
  );
};

export default ConnectionStatus;
