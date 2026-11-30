export interface LinhaRelatorioCSV {
  data: string;
  codigo: string;
  servicoNome: string;
  tipoPrioridade: string;
  guicheNumero: string | number;
  tempoEsperaMin: string;
  tempoAtendimentoMin: string;
  status: string;
}

export function gerarConteudoCSV(linhas: LinhaRelatorioCSV[]): string {
  const cabecalho = 'Data,Codigo,Servico,TipoPrioridade,Guiche,TempoEsperaMin,TempoAtendimentoMin,Status';

  const linhasFormatadas = linhas.map((item) => {
    const servicoLimpo = item.servicoNome.replace(/,/g, ' ');
    return [
      item.data,
      item.codigo,
      servicoLimpo,
      item.tipoPrioridade,
      item.guicheNumero,
      item.tempoEsperaMin,
      item.tempoAtendimentoMin,
      item.status,
    ].join(',');
  });

  return [cabecalho, ...linhasFormatadas].join('\n');
}
