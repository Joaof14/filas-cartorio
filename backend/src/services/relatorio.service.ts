import { prisma } from '../lib/prisma.js';
import { gerarConteudoCSV } from '../utils/csvExporter.js';

export class RelatorioService {
  /**
   * Resumo de metricas gerenciais e KPIs (TME e TMA)
   */
  async obterResumoMetricas(diasAtras: number = 7) {
    const dataCorte = new Date();
    dataCorte.setDate(dataCorte.getDate() - diasAtras);
    dataCorte.setHours(0, 0, 0, 0);

    const senhas = await prisma.senha.findMany({
      where: { createdAt: { gte: dataCorte } },
      include: {
        servico: true,
        atendimentos: { include: { guiche: true } },
      },
    });

    const totalEmitidas = senhas.length;
    const totalFinalizadas = senhas.filter((s) => s.status === 'FINALIZADA').length;
    const totalAusentes = senhas.filter((s) => s.status === 'AUSENTE').length;

    // Calculo do TME (Tempo Medio de Espera) em minutos: (chamadaEm - createdAt)
    const esperasValidas = senhas
      .filter((s) => s.chamadaEm)
      .map((s) => (s.chamadaEm!.getTime() - s.createdAt.getTime()) / 60000);

    const tmeMedio = esperasValidas.length > 0
      ? Number((esperasValidas.reduce((a, b) => a + b, 0) / esperasValidas.length).toFixed(1))
      : 0;

    // Calculo do TMA (Tempo Medio de Atendimento) em minutos: (fimEm - inicioEm)
    const duracoesAtendimento: number[] = [];
    senhas.forEach((s) => {
      s.atendimentos.forEach((at) => {
        if (at.fimEm) {
          duracoesAtendimento.push((at.fimEm.getTime() - at.inicioEm.getTime()) / 60000);
        }
      });
    });

    const tmaMedio = duracoesAtendimento.length > 0
      ? Number((duracoesAtendimento.reduce((a, b) => a + b, 0) / duracoesAtendimento.length).toFixed(1))
      : 0;

    return {
      periodoDias: diasAtras,
      totalEmitidas,
      totalFinalizadas,
      totalAusentes,
      tempoMedioEsperaMin: tmeMedio,
      tempoMedioAtendimentoMin: tmaMedio,
    };
  }

  /**
   * Exporta historico em formato CSV compativel com Excel
   */
  async exportarRelatorioCSV() {
    const senhas = await prisma.senha.findMany({
      include: {
        servico: true,
        atendimentos: { include: { guiche: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    const linhas = senhas.map((s) => {
      const data = s.createdAt.toISOString().slice(0, 10);
      const servicoNome = s.servico?.nome || '';
      const guicheNumero = s.atendimentos[0]?.guiche?.numero || '';
      const tempoEsperaMin = s.chamadaEm
        ? ((s.chamadaEm.getTime() - s.createdAt.getTime()) / 60000).toFixed(1)
        : '';
      const at = s.atendimentos[0];
      const tempoAtendimentoMin = at && at.fimEm
        ? ((at.fimEm.getTime() - at.inicioEm.getTime()) / 60000).toFixed(1)
        : '';

      return {
        data,
        codigo: s.codigo,
        servicoNome,
        tipoPrioridade: s.tipoPrioridade,
        guicheNumero,
        tempoEsperaMin,
        tempoAtendimentoMin,
        status: s.status,
      };
    });

    return gerarConteudoCSV(linhas);
  }
}
