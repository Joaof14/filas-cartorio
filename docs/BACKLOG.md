# Backlog Atualizado — Sistema de Filas para Cartório (LAN)

## Resumo de Status do MVP

| Status | Quantidade |
| :--- | :---: |
| **Implementado** | 10 histórias |
| **Parcialmente implementado** | 1 história |
| **Não implementado** | 1 história |
| **Total** | **12 histórias** |

---

## Histórias de Usuário, Priorização e Critérios de Aceitação

| ID | Sprint | História de Usuário | Priorização | Status | Critérios de Aceitação & Evidência Técnica |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **US01** | S1–S2 | Como cidadão, quero retirar uma senha no Totem Touch escolhendo o serviço e se sou Geral ou Prioritário, para aguardar atendimento. | Alta | **Implementado** | Exibe os 5 serviços ativos; gera código `SIGLA-G001`/`SIGLA-P001` sequencial diário; volta à tela inicial em 5s (`TotemPage.tsx`, `POST /api/senhas/emitir`, `SenhaService`). |
| **US02** | S3 | Como cidadão, quero visualizar no Monitor TV a senha chamada, o guichê e ouvir aviso sonoro/voz, para não perder minha vez. | Alta | **Implementado** | Atualiza em tempo real via Socket.IO (`senha:chamada`), exibe as últimas 4 chamadas, toca gongo e anuncia senha e guichê em voz alta (`MonitorPage.tsx`, `somChamada.ts`). |
| **US03** | S6 | Como atendente, quero selecionar meu guichê antes de operar, sem permitir que outro dispositivo ou aba na LAN assuma o mesmo guichê em uso. | Alta | **Implementado** | Tela pré-operacional de seleção; bloqueia guichês ocupados em outros dispositivos/abas (`409`), renova via heartbeat (3s) e expira em 10s (`AtendentePage.tsx`, `routes/guiches.ts`). |
| **US04** | S4–S6 | Como atendente, quero chamar a próxima senha da fila sem risco de dois guichês receberem a mesma senha simultaneamente. | Alta | **Implementado** | Transação no PostgreSQL com `SELECT ... FOR UPDATE SKIP LOCKED` validada por teste concorrente `Promise.all` (`AtendimentoService.chamarProximo`, `atendimento.spec.ts`). |
| **US05** | S5 | Como sistema/gestor, quero aplicar a intercalação legal 2:1 (2 prioritários para 1 geral) para cumprir a Lei nº 10.048/2000 sem travar a fila geral. | Alta | **Implementado** | Verifica as 2 últimas chamadas do dia (`CHAMANDO`, `EM_ATENDIMENTO`, `FINALIZADA`, `AUSENTE`); se ambas prioritárias e houver geral aguardando, chama geral (`intercalacao.spec.ts`). |
| **US06** | S4 | Como atendente, quero iniciar (com cronômetro), rechamar na TV, concluir, marcar ausente ou transferir uma senha para outro serviço mantendo a prioridade. | Alta | **Implementado** | Todas as transições de status (`CHAMANDO` → `EM_ATENDIMENTO` → `FINALIZADA`/`AUSENTE` ou `AGUARDANDO` na transferência) gravam timestamps (`routes/atendimento.ts`). |
| **US07** | S4 | Como atendente, quero visualizar em tempo real quantas senhas aguardam na fila (total, prioritárias e gerais). | Média | **Implementado** | Contadores atualizados na carga inicial e via eventos Socket.IO `senha:emitida` e `senha:chamada` (`ResumoFilaBar.tsx`, `GET /api/atendimento/estatisticas-fila`). |
| **US08** | S5 | Como gestor/tabelião, quero visualizar KPIs de atendimento (TME, TMA, emitidas, finalizadas e ausências) em um painel gerencial. | Média | **Implementado** | Calcula métricas dos últimos 7 dias diretamente dos timestamps gravados no banco (`AdminPage.tsx`, `RelatorioService.obterResumoMetricas`). |
| **US09** | S5 | Como gestor/tabelião, quero exportar o histórico de atendimentos em CSV compatível com Excel. | Média | **Implementado** | Gera arquivo `.csv` delimitado por `;` com data, código, serviço, prioridade, guichê, TME, TMA e status (`csvExporter.ts`, `GET /api/relatorios/exportar-csv`). |
| **US10** | S6 | Como equipe de TI do cartório, quero rodar toda a solução em LAN com Docker Compose e aviso visual caso o servidor fique offline. | Média | **Implementado** | Stack completa em `docker-compose.yml` com proxy Nginx (`nginx/default.conf`), `OfflineBanner.tsx` e `FooterLanStatus.tsx`. |
| **US11** | S1 | Como administrador, quero autenticação com login/senha para atendentes e gestores (perfis `ATENDENTE` e `GESTOR`). | Baixa | **Parcialmente implementado** | Tabela `usuarios`, enum `Role` e usuário padrão (`atendente1`) já criados em `schema.prisma` e `seed.ts`; tela de login e JWT planejados para pós-MVP. |
| **US12** | — | Como cidadão, quero imprimir comprovante físico térmico da senha via impressora ESC/POS integrada ao Totem. | Baixa | **Não implementado** | Escopo futuro pós-MVP (no MVP a senha é exibida em tela ampliada no Totem). |
