import { useEffect, useState } from 'react';
import { api, type EstatisticasFila } from '../services/api.ts';
import { type Guiche, type Servico } from '../types/index.ts';
import { socket } from '../services/socket.ts';
import { ResumoFilaBar } from '../components/ResumoFilaBar.tsx';
import { getCurrentTabId } from '../utils/guicheLock.ts';

function extrairOcupadosPorOutros(mapa: Record<string, string>, meuSessaoId: string): Set<string> {
  const ocupados = new Set<string>();
  for (const [guicheId, dono] of Object.entries(mapa)) {
    if (dono !== meuSessaoId) {
      ocupados.add(guicheId);
    }
  }
  return ocupados;
}

export function AtendentePage() {
  const [sessaoId] = useState(() => getCurrentTabId());
  const [guiches, setGuiches] = useState<Guiche[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [guicheAtual, setGuicheAtual] = useState<Guiche | null>(null);
  const [guichesOcupados, setGuichesOcupados] = useState<Set<string>>(() => new Set());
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
  const atualizarOcupados = () =>
    api.getGuichesOcupados().then((mapa) => setGuichesOcupados(extrairOcupadosPorOutros(mapa, sessaoId)));

  useEffect(() => {
    Promise.all([
      api.getGuiches(),
      api.getServicos(),
      api.getEstatisticasFila(),
      api.getGuichesOcupados(),
    ])
      .then(([g, s, st, mapaOcupados]) => {
        setGuiches(g);
        setServicos(s);
        setStats(st);
        setGuichesOcupados(extrairOcupadosPorOutros(mapaOcupados, sessaoId));
      })
      .finally(() => setCarregando(false));

    const onOcupados = (mapa: Record<string, string>) => {
      setGuichesOcupados(extrairOcupadosPorOutros(mapa, sessaoId));
    };

    socket.on('senha:emitida', atualizarFila);
    socket.on('senha:chamada', atualizarFila);
    socket.on('guiches:ocupados', onOcupados);
    return () => {
      socket.off('senha:emitida', atualizarFila);
      socket.off('senha:chamada', atualizarFila);
      socket.off('guiches:ocupados', onOcupados);
    };
  }, [sessaoId]);

  // Atualiza periodicamente para expirar locks de dispositivos que cairam sem avisar
  useEffect(() => {
    const interval = setInterval(atualizarOcupados, 4000);
    return () => clearInterval(interval);
  }, [sessaoId]);

  // Mantem heartbeat no servidor para o guiche selecionado e libera ao sair/fechar
  useEffect(() => {
    if (!guicheAtual) return;
    const guicheId = guicheAtual.id;

    const heartbeat = setInterval(() => {
      api.ocuparGuiche(guicheId, sessaoId).catch(() => {});
    }, 3000);
    const handleUnload = () => api.liberarGuicheServidor(guicheId, sessaoId);

    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      api.liberarGuicheServidor(guicheId, sessaoId);
    };
  }, [guicheAtual, sessaoId]);

  useEffect(() => {
    if (senhaAtual?.status !== 'EM_ATENDIMENTO') {
      setSegundos(0);
      return;
    }
    const timer = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [senhaAtual?.status]);

  async function handleSelecionarGuiche(guiche: Guiche) {
    setAviso('');
    try {
      const res = await api.ocuparGuiche(guiche.id, sessaoId);
      if (!res.ok) {
        atualizarOcupados();
        setAviso(res.error || `O ${guiche.nome} já está selecionado em outro dispositivo ou aba.`);
        return;
      }
      setGuicheAtual(guiche);
    } catch {
      setAviso('Não foi possível conectar ao servidor para reservar o guichê.');
    }
  }

  function handleTrocarGuiche() {
    if (senhaAtual) {
      setAviso('Finalize ou marque como ausente a senha atual antes de trocar de guichê.');
      return;
    }
    if (guicheAtual) {
      api.liberarGuicheServidor(guicheAtual.id, sessaoId);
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
                Escolha o guichê em que você irá atender. Guichês abertos em outros dispositivos ou abas ficam bloqueados.
              </p>
            </div>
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
                      {ocupado ? 'Em uso na rede' : 'Disponível — Entrar'}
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
