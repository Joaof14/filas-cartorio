import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type EstatisticasFila } from '../services/api.ts';
import { type Guiche, type Servico } from '../types/index.ts';
import { socket } from '../services/socket.ts';
import { ResumoFilaBar } from '../components/ResumoFilaBar.tsx';
import {
  LOCK_STORAGE_KEY,
  getGuichesOcupadosPorOutraAba,
  liberarGuiche,
  renovarLockGuiche,
  tentarOcuparGuiche,
} from '../utils/guicheLock.ts';

export function AtendentePage() {
  const [guiches, setGuiches] = useState<Guiche[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [guicheAtual, setGuicheAtual] = useState<Guiche | null>(null);
  const [guichesOcupados, setGuichesOcupados] = useState<Set<string>>(() =>
    getGuichesOcupadosPorOutraAba()
  );
  const [carregando, setCarregando] = useState(true);
  const [stats, setStats] = useState<EstatisticasFila>({
    totalAguardando: 0,
    prioritarias: 0,
    gerais: 0,
  });
  const [senhaAtual, setSenhaAtual] = useState<any | null>(null);
  const [segundos, setSegundos] = useState(0);
  const [aviso, setAviso] = useState('');

  const atualizarFila = () => api.getEstatisticasFila().then(setStats);
  const atualizarOcupados = () => setGuichesOcupados(getGuichesOcupadosPorOutraAba());

  useEffect(() => {
    Promise.all([api.getGuiches(), api.getServicos(), api.getEstatisticasFila()])
      .then(([g, s, st]) => {
        setGuiches(g);
        setServicos(s);
        setStats(st);
      })
      .finally(() => setCarregando(false));

    socket.on('senha:emitida', atualizarFila);
    socket.on('senha:chamada', atualizarFila);
    return () => {
      socket.off('senha:emitida', atualizarFila);
      socket.off('senha:chamada', atualizarFila);
    };
  }, []);

  // Sincroniza guiches ocupados por outras abas em tempo real
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCK_STORAGE_KEY) atualizarOcupados();
    };
    window.addEventListener('storage', onStorage);
    const interval = setInterval(atualizarOcupados, 2000);

    return () => {
      window.removeEventListener('storage', onStorage);
      clearInterval(interval);
    };
  }, []);

  // Mantem heartbeat do guiche selecionado e libera ao sair/fechar aba
  useEffect(() => {
    if (!guicheAtual) return;
    const guicheId = guicheAtual.id;

    renovarLockGuiche(guicheId);
    const heartbeat = setInterval(() => renovarLockGuiche(guicheId), 2000);
    const handleUnload = () => liberarGuiche(guicheId);

    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      liberarGuiche(guicheId);
    };
  }, [guicheAtual]);

  useEffect(() => {
    if (senhaAtual?.status !== 'EM_ATENDIMENTO') {
      setSegundos(0);
      return;
    }
    const timer = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [senhaAtual?.status]);

  function handleSelecionarGuiche(guiche: Guiche) {
    setAviso('');
    const sucesso = tentarOcuparGuiche(guiche.id);
    if (!sucesso) {
      atualizarOcupados();
      setAviso(`O ${guiche.nome} já está selecionado em outra aba. Escolha outro guichê.`);
      return;
    }
    setGuicheAtual(guiche);
  }

  function handleTrocarGuiche() {
    if (senhaAtual) {
      setAviso('Finalize ou marque como ausente a senha atual antes de trocar de guichê.');
      return;
    }
    if (guicheAtual) {
      liberarGuiche(guicheAtual.id);
    }
    setGuicheAtual(null);
    setAviso('');
    atualizarOcupados();
  }

  async function handleChamar() {
    if (!guicheAtual) return;
    setAviso('');
    try {
      const chamada = await api.chamarProximo(guicheAtual.id);
      setSenhaAtual(chamada);
    } catch (err: any) {
      setAviso(err.message || 'Fila vazia (FE-1).');
    }
  }

  async function handleIniciar() {
    const res = await api.iniciarAtendimento(senhaAtual.id);
    setSenhaAtual((prev: any) => ({ ...prev, status: res.status }));
  }

  async function handleFinalizar() {
    await api.finalizarAtendimento(senhaAtual.id);
    setSenhaAtual(null);
    atualizarFila();
  }

  async function handleAusente() {
    await api.marcarAusente(senhaAtual.id);
    setSenhaAtual(null);
    atualizarFila();
  }

  async function handleTransferir(novoServicoId: string) {
    await api.transferirSenha(senhaAtual.id, novoServicoId);
    setSenhaAtual(null);
    atualizarFila();
  }

  if (!guicheAtual) {
    return (
      <div style={{ minHeight: '100vh', background: '#f1f5f9', padding: '24px' }}>
        <div style={{ maxWidth: '780px', margin: '32px auto', background: 'white', borderRadius: '16px', padding: '32px', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
          <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h1 style={{ fontSize: '1.5rem', color: '#1e3a8a', marginBottom: '4px' }}>
                🧑‍💼 Selecionar Guichê de Operação
              </h1>
              <p style={{ color: '#64748b', margin: 0 }}>
                Escolha o guichê em que você irá atender. Guichês abertos em outras abas ficam bloqueados.
              </p>
            </div>
            <Link to="/" style={{ color: '#64748b', textDecoration: 'none', fontWeight: 600 }}>
              ← Início
            </Link>
          </header>

          {aviso && (
            <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', fontWeight: 600 }}>
              ⚠️ {aviso}
            </div>
          )}

          {carregando ? (
            <p style={{ color: '#64748b' }}>Carregando guichês...</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              {guiches.map((g) => {
                const ocupado = guichesOcupados.has(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={ocupado}
                    onClick={() => handleSelecionarGuiche(g)}
                    style={{
                      padding: '24px 16px',
                      borderRadius: '12px',
                      border: ocupado ? '2px solid #cbd5e1' : '2px solid #bfdbfe',
                      background: ocupado ? '#f8fafc' : '#eff6ff',
                      color: ocupado ? '#94a3b8' : '#1e3a8a',
                      cursor: ocupado ? 'not-allowed' : 'pointer',
                      textAlign: 'center',
                      transition: 'transform 0.1s ease',
                    }}
                  >
                    <span style={{ fontSize: '2.2rem', display: 'block', marginBottom: '8px' }}>
                      {ocupado ? '🔒' : '🖥️'}
                    </span>
                    <strong style={{ fontSize: '1.2rem', display: 'block', marginBottom: '6px' }}>
                      {g.nome}
                    </strong>
                    <small style={{ fontWeight: 600, color: ocupado ? '#b91c1c' : '#15803d' }}>
                      {ocupado ? 'Em uso em outra aba' : 'Disponível — Entrar'}
                    </small>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', padding: '24px' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        <header style={{ background: 'white', padding: '16px 24px', borderRadius: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <h1 style={{ fontSize: '1.3rem', color: '#1e3a8a' }}>
            👨‍💼 Painel do Guichê — {guicheAtual.nome}
          </h1>
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={handleTrocarGuiche}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#1e3a8a',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              🔄 Trocar Guichê
            </button>
            <Link to="/" style={{ color: '#64748b', textDecoration: 'none' }}>← Início</Link>
          </div>
        </header>

        <ResumoFilaBar totalAguardando={stats.totalAguardando} prioritarias={stats.prioritarias} gerais={stats.gerais} />

        {aviso && (
          <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', fontWeight: 600 }}>
            ⚠️ {aviso}
          </div>
        )}

        <div style={{ background: 'white', borderRadius: '16px', padding: '32px', textAlign: 'center' }}>
          {!senhaAtual ? (
            <>
              <h2 style={{ marginBottom: '16px' }}>Guichê Livre ({guicheAtual.nome})</h2>
              <button onClick={handleChamar} className="btn-touch btn-primary" style={{ background: '#15803d', fontSize: '1.3rem' }}>
                📢 CHAMAR PRÓXIMO DA FILA
              </button>
            </>
          ) : (
            <>
              <small style={{ fontWeight: 700, color: '#64748b' }}>Status: {senhaAtual.status}</small>
              <div style={{ fontSize: '4.5rem', fontWeight: 900, color: '#1e3a8a', fontFamily: 'monospace' }}>
                {senhaAtual.codigo}
              </div>
              <p style={{ fontSize: '1.2rem', marginBottom: '16px' }}>
                {senhaAtual.servico?.nome} ({senhaAtual.tipoPrioridade})
              </p>

              {senhaAtual.status === 'EM_ATENDIMENTO' && (
                <div style={{ fontSize: '1.6rem', fontFamily: 'monospace', fontWeight: 800, color: '#15803d', marginBottom: '20px' }}>
                  ⏱️ Tempo: {Math.floor(segundos / 60)}m {segundos % 60}s
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                {senhaAtual.status === 'CHAMANDO' ? (
                  <>
                    <button onClick={handleIniciar} className="btn-touch" style={{ background: '#15803d', color: 'white' }}>▶ Iniciar Atendimento</button>
                    <button onClick={() => guicheAtual && api.rechamar(senhaAtual.id, guicheAtual.numero)} className="btn-touch" style={{ background: '#2563eb', color: 'white' }}>🔁 Rechamar na TV</button>
                    <button onClick={handleAusente} className="btn-touch" style={{ background: '#b91c1c', color: 'white' }}>🚫 Marcar Ausente</button>
                  </>
                ) : (
                  <>
                    <button onClick={handleFinalizar} className="btn-touch" style={{ background: '#15803d', color: 'white' }}>✅ Concluir Atendimento</button>
                    <select
                      defaultValue=""
                      onChange={(e) => e.target.value && handleTransferir(e.target.value)}
                      style={{ padding: '12px', borderRadius: '10px', fontWeight: 600 }}
                    >
                      <option value="" disabled>🔀 Transferir para outro Serviço...</option>
                      {servicos.map((s) => (
                        <option key={s.id} value={s.id}>{s.nome} ({s.sigla})</option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
