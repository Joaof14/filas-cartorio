export function gerarConteudoCSV(linhas: Record<string, any>[]): string {
  if (linhas.length === 0) {
    return 'data;codigo;servicoNome;tipoPrioridade;guicheNumero;tempoEsperaMin;tempoAtendimentoMin;status\r\n';
  }

  const cabecalhos = Object.keys(linhas[0]);
  const linhasFormatadas = [
    cabecalhos.join(';'),
    ...linhas.map((linha) =>
      cabecalhos
        .map((campo) => {
          const valor = linha[campo] ?? '';
          const valorString = String(valor).replace(/"/g, '""');
          return `"${valorString}"`;
        })
        .join(';')
    ),
  ];

  return linhasFormatadas.join('\r\n');
}
