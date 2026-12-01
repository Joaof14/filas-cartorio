import type { Servico, Guiche, Senha, TipoPrioridade } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL ||
                    (import.meta.env.DEV ? `http://${window.location.hostname}:3333/api` : '/api');
                  
const HEALTH_URL = import.meta.env.DEV
  ? `http://${window.location.hostname}:3333/health`
  : '/health';

export interface ChamadaRecente {
  id: string;
  codigo: string;
  tipoPrioridade: TipoPrioridade;
  chamadaEm: string;
  servico: { nome: string };
  guiche: { numero: number; nome: string };
}

export interface EstatisticasFila {
  totalAguardando: number;
  prioritarias: number;
  gerais: number;
}

export const api = {
  async getServicos(): Promise<Servico[]> {
    const res = await fetch(`${API_BASE_URL}/servicos`);
    if (!res.ok) throw new Error('Falha ao carregar serviços');
    return res.json();
  },

  async getGuiches(): Promise<Guiche[]> {
    const res = await fetch(`${API_BASE_URL}/guiches`);
    if (!res.ok) throw new Error('Falha ao carregar guichês');
    return res.json();
  },

  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(HEALTH_URL);
      return res.ok;
    } catch {
      return false;
    }
  },

  // Sprint 2: Emissão de senha pelo Totem
  async emitirSenha(servicoId: string, tipoPrioridade: TipoPrioridade): Promise<Senha> {
    const res = await fetch(`${API_BASE_URL}/senhas/emitir`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servicoId, tipoPrioridade }),
    });
    if (!res.ok) throw new Error('Erro ao emitir senha.');
    return res.json();
  },

  // Sprint 3: Últimas chamadas para o Monitor TV
  async getUltimasChamadas(): Promise<ChamadaRecente[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/senhas/ultimas-chamadas`);
      return res.ok ? res.json() : [];
    } catch {
      return [];
    }
  }, 
  async getEstatisticasFila(): Promise<EstatisticasFila> {
    try {
      const res = await fetch(`${API_BASE_URL}/atendimento/estatisticas-fila`);
      return res.ok ? res.json() : { totalAguardando: 0, prioritarias: 0, gerais: 0 };
    } catch {
      return { totalAguardando: 0, prioritarias: 0, gerais: 0 };
    }
  },

  async chamarProximo(guicheId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/atendimento/chamar-proximo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guicheId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Fila vazia.');
    }
    return res.json();
  },

  async rechamar(senhaId: string, guicheNumero: number): Promise<void> {
    await fetch(`${API_BASE_URL}/atendimento/rechamar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senhaId, guicheNumero }),
    });
  },

  async iniciarAtendimento(senhaId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/atendimento/iniciar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senhaId }),
    });
    return res.json();
  },

  async finalizarAtendimento(senhaId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/atendimento/finalizar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senhaId }),
    });
    return res.json();
  },

  async marcarAusente(senhaId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/atendimento/ausente`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senhaId }),
    });
    return res.json();
  },

  async transferirSenha(senhaId: string, novoServicoId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/atendimento/transferir`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senhaId, novoServicoId }),
    });
    return res.json();
  },

  async getGuichesOcupados(): Promise<Record<string, string>> {
    try {
      const res = await fetch(`${API_BASE_URL}/guiches/ocupados`);
      return res.ok ? res.json() : {};
    } catch {
      return {};
    }
  },

  async ocuparGuiche(guicheId: string, sessaoId: string): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${API_BASE_URL}/guiches/${guicheId}/ocupar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessaoId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, error: err.error || 'Guichê já está em uso.' };
    }
    return { ok: true };
  },

  liberarGuicheServidor(guicheId: string, sessaoId: string): void {
    fetch(`${API_BASE_URL}/guiches/${guicheId}/liberar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessaoId }),
      keepalive: true,
    }).catch(() => {});
  },
};