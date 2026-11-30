import { FastifyInstance } from 'fastify';
import { RelatorioService } from '../services/relatorio.service.js';

export async function relatoriosRoutes(app: FastifyInstance) {
  const relatorioService = new RelatorioService();

  // GET /api/relatorios/resumo
  app.get('/api/relatorios/resumo', async (request, reply) => {
    const dados = await relatorioService.obterResumoMetricas(7);
    return reply.status(200).send(dados);
  });

  // GET /api/relatorios/exportar-csv
  app.get('/api/relatorios/exportar-csv', async (request, reply) => {
    const csvContent = await relatorioService.exportarRelatorioCSV();
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="relatorio-filas-cartorio.csv"')
      .status(200)
      .send(csvContent);
  });
}
