import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { getIO } from '../lib/socket.js';

const LOCK_TTL_MS = 10_000;
const guicheLocks = new Map<string, { sessaoId: string; updatedAt: number }>();

function limparLocksExpirados(): Record<string, string> {
    const agora = Date.now();
    const ativos: Record<string, string> = {};
    for (const [guicheId, lock] of guicheLocks.entries()) {
        if (agora - lock.updatedAt > LOCK_TTL_MS) {
            guicheLocks.delete(guicheId);
        } else {
            ativos[guicheId] = lock.sessaoId;
        }
    }
    return ativos;
}

function broadcastGuichesOcupados() {
    const ocupados = limparLocksExpirados();
    try {
        getIO().emit('guiches:ocupados', ocupados);
    } catch {
        // Socket.IO nao inicializado em ambiente de teste
    }
}

export async function guichesRoutes(app: FastifyInstance) {
    // Listar guiches ativos
    app.get('/api/guiches', async (request, reply) => {
        const guiches = await prisma.guiche.findMany({
            where: { ativo: true },
            orderBy: { numero: 'asc' },
        });
        return reply.status(200).send(guiches);
    });

    // Listar guiches atualmente ocupados na LAN
    app.get('/api/guiches/ocupados', async (request, reply) => {
        return reply.status(200).send(limparLocksExpirados());
    });

    // Ocupar / renovar lock de um guiche para uma sessao/aba
    app.post('/api/guiches/:id/ocupar', async (request, reply) => {
        const paramsSchema = z.object({ id: z.string().uuid() });
        const bodySchema = z.object({ sessaoId: z.string().min(1) });
        const params = paramsSchema.safeParse(request.params);
        const body = bodySchema.safeParse(request.body);

        if (!params.success || !body.success) {
            return reply.status(400).send({ error: 'Dados inválidos para ocupar guichê.' });
        }

        const { id } = params.data;
        const { sessaoId } = body.data;
        const ativos = limparLocksExpirados();
        const donoAtual = ativos[id];

        if (donoAtual && donoAtual !== sessaoId) {
            return reply.status(409).send({
                error: 'Este guichê já está sendo operado por outro dispositivo ou aba.',
            });
        }

        const mudouDono = donoAtual !== sessaoId;
        guicheLocks.set(id, { sessaoId, updatedAt: Date.now() });
        if (mudouDono) broadcastGuichesOcupados();

        return reply.status(200).send({ ok: true });
    });

    // Liberar lock de um guiche
    app.post('/api/guiches/:id/liberar', async (request, reply) => {
        const paramsSchema = z.object({ id: z.string().uuid() });
        const bodySchema = z.object({ sessaoId: z.string().min(1) });
        const params = paramsSchema.safeParse(request.params);
        const body = bodySchema.safeParse(request.body);

        if (!params.success || !body.success) {
            return reply.status(400).send({ error: 'Dados inválidos para liberar guichê.' });
        }

        const { id } = params.data;
        const { sessaoId } = body.data;
        const lock = guicheLocks.get(id);

        if (lock && lock.sessaoId === sessaoId) {
            guicheLocks.delete(id);
            broadcastGuichesOcupados();
        }

        return reply.status(200).send({ ok: true });
    });

    // Criar guiche
    app.post('/api/guiches', async (request, reply) => {
        const createGuicheSchema = z.object({
            numero: z.number().int().positive(),
            nome: z.string().min(3),
        });

        const data = createGuicheSchema.parse(request.body);

        const existe = await prisma.guiche.findUnique({
            where: { numero: data.numero },
        });

        if (existe) {
            return reply.status(409).send({ error: 'Número de guichê já existente.' });
        }

        const novo = await prisma.guiche.create({ data });
        return reply.status(201).send(novo);
    });
}