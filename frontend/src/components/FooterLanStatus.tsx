import React from 'react';
import { CARTORIO_INFO } from '../constants/cartorioInfo.ts';


export const FooterLanStatus: React.FC = () => {
  return (
    <footer
      style={{
        marginTop: '40px',
        padding: '16px',
        textAlign: 'center',
        color: '#64748b',
        fontSize: '0.85rem',
        borderTop: '1px solid #e2e8f0',
      }}
    >
      <span>🔒 Operação 100% em Rede Local (LAN) • Conformidade LGPD • </span>
      <strong>{CARTORIO_INFO.nomeOficial}</strong>
    </footer>
  );
};
