import React, { useEffect, useState } from 'react';
import { socket } from '../services/socket.ts';


export function OfflineBanner() {
  const [desconectado, setDesconectado] = useState(false);


  useEffect(() => {
    function onDisconnect() {
      setDesconectado(true);
    }
    function onConnect() {
      setDesconectado(false);
    }


    socket.on('disconnect', onDisconnect);
    socket.on('connect', onConnect);


    return () => {
      socket.off('disconnect', onDisconnect);
      socket.off('connect', onConnect);
    };
  }, []);


  if (!desconectado) return null;


  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      backgroundColor: '#b91c1c',
      color: '#ffffff',
      padding: '12px 24px',
      textAlign: 'center',
      fontWeight: 700,
      fontSize: '1rem',
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
    }}>
      <span>⚠️ Atenção: Conexão com o servidor do cartório interrompida.</span>
      <span style={{ fontSize: '0.85rem', fontWeight: 500, opacity: 0.9 }}>
        Tentando restabelecer comunicação automaticamente via rede local...
      </span>
    </div>
  );
}
