import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
import { buildApp } from '../server.js';
import { prisma } from '../lib/prisma.js';
import { FastifyInstance } from 'fastify';

describe('Suíte de Testes — Intercalação Legal 2:1 e Relatórios', () => {
  let app: FastifyInstance;
  let servicoId: string;
  let guicheId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    
    await prisma.$transaction([
      prisma.atendimento.deleteMany(),
      prisma.senha.deleteMany(),
    ]);

    const resS = await supertest(app.server).get('/api/servicos');
    servicoId = resS.body[0].id;

    const resG = await supertest(app.server).get('/api/guiches');
    guicheId = resG.body[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Deve intercalar 1 senha Geral após 2 chamadas Prioritárias consecutivas', async () => {
    await supertest(app.server).post('/api/senhas/emitir').send({ servicoId, tipoPrioridade: 'PRIORITARIA' });
    await supertest(app.server).post('/api/senhas/emitir').send({ servicoId, tipoPrioridade: 'PRIORITARIA' });
    await supertest(app.server).post('/api/senhas/emitir').send({ servicoId, tipoPrioridade: 'PRIORITARIA' });
    await supertest(app.server).post('/api/senhas/emitir').send({ servicoId, tipoPrioridade: 'PRIORITARIA' });
    await supertest(app.server).post('/api/senhas/emitir').send({ servicoId, tipoPrioridade: 'GERAL' });
    await supertest(app.server).post('/api/senhas/emitir').send({ servicoId, tipoPrioridade: 'GERAL' });

    const c1 = await supertest(app.server).post('/api/atendimento/chamar-proximo').send({ guicheId });
    expect(c1.body.tipoPrioridade).toBe('PRIORITARIA');

    const c2 = await supertest(app.server).post('/api/atendimento/chamar-proximo').send({ guicheId });
    expect(c2.body.tipoPrioridade).toBe('PRIORITARIA');

    const c3 = await supertest(app.server).post('/api/atendimento/chamar-proximo').send({ guicheId });
    expect(c3.body.tipoPrioridade).toBe('GERAL');

    const c4 = await supertest(app.server).post('/api/atendimento/chamar-proximo').send({ guicheId });
    expect(c4.body.tipoPrioridade).toBe('PRIORITARIA');

    const c5 = await supertest(app.server).post('/api/atendimento/chamar-proximo').send({ guicheId });
    expect(c5.body.tipoPrioridade).toBe('PRIORITARIA');

    const c6 = await supertest(app.server).post('/api/atendimento/chamar-proximo').send({ guicheId });
    expect(c6.body.tipoPrioridade).toBe('GERAL');
  });

  it('GET /api/relatorios/resumo — Deve retornar métricas de TME e TMA numéricas válidas', async () => {
    const response = await supertest(app.server).get('/api/relatorios/resumo');

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('tempoMedioEsperaMin');
    expect(response.body).toHaveProperty('tempoMedioAtendimentoMin');
    expect(typeof response.body.tempoMedioEsperaMin).toBe('number');
    expect(response.body.tempoMedioEsperaMin).toBeGreaterThanOrEqual(0);
  });
});
