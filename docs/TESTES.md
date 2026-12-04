# Documentação de Testes e Garantia de Qualidade (QA)

**Projeto:** Sistema de Gestão de Filas para Cartório (`filas-cartorio`)  
**Responsável:** Guilherme de França Vasconcelos  
**Papel:** QA / Testes Automatizados e Infraestrutura LAN  

---

## 1. Visão Geral e Estratégia de Testes

A estratégia de qualidade do projeto foi construída de forma incremental ao longo das **Sprints 0 a 6**, acompanhando cada entrega de funcionalidade do MVP. Em vez de depender apenas de testes manuais ou mocks isolados, adotou-se uma abordagem focada em:

1. **Testes Automatizados de Integração (Backend):** execução de requisições HTTP reais contra a instância do servidor Fastify conectada ao banco PostgreSQL via Prisma ORM, validando contratos REST, códigos de status, transações atômicas, regras de prioridade e integridade relacional.
2. **Testes de Concorrência:** simulação de chamadas simultâneas de múltiplos guichês (`Promise.all`) para garantir que o banco e as transações impeçam a duplicidade de atendimento.
3. **Testes de Fumaça (Smoke Tests) e Homologação LAN:** validação ponta a ponta da aplicação empacotada em contêineres Docker e unificada na porta `80` via proxy reverso Nginx, garantindo o funcionamento transparente de SPA, REST e WebSockets (Socket.IO).

---

## 2. Ferramentas e Tecnologias de QA

| Ferramenta | Finalidade no Projeto |
| :--- | :--- |
| **Vitest** | Runner de testes TypeScript configurado em `backend/vitest.config.ts` (`environment: 'node'`, `globals: true`, `testTimeout: 10000`). |
| **Supertest** | Biblioteca para disparo de requisições HTTP (`GET`/`POST`) diretamente contra o servidor Fastify (`app.server`) sem necessidade de subir uma porta externa durante os testes. |
| **Prisma ORM + PostgreSQL 16** | Persistência real utilizada nos testes de integração, permitindo validar chaves estrangeiras, índices, transações atômicas e limpeza controlada de estado entre suítes. |
| **Docker Compose + Nginx** | Ambiente de homologação e deploy LAN (porta `80`), utilizado para validar a integração completa entre Frontend, Backend, WebSockets e Banco de Dados. |

---

## 3. Evolução e Cobertura dos Testes por Sprint

### Sprint 0 — Setup de QA e Smoke Test Inicial
* **Artefato:** `backend/vitest.config.ts`
* **Objetivo:** Estruturar a base de testes automatizados no backend e validar o funcionamento inicial da stack (PostgreSQL no Docker, `/health` do Fastify e carregamento do Frontend).

### Sprint 1 — Saúde da API, Serviços e Guichês
* **Arquivo:** `backend/src/routes/servicos.spec.ts` (3 testes)
* **Cenários validados:**
  1. `GET /health`: retorna status `200` com `status: "UP"` e `database: "CONNECTED"`.
  2. `GET /api/servicos`: retorna lista (`Array`) de serviços ativos do cartório contendo `id`, `nome`, `sigla` e `tempoMedio`.
  3. `GET /api/guiches`: retorna lista (`Array`) de guichês físicos cadastrados.

### Sprint 2 — Emissão de Senhas (Totem)
* **Arquivo:** `backend/src/routes/senhas.spec.ts` (4 testes)
* **Cenários validados:**
  1. `POST /api/senhas/emitir` (Geral): retorna status `201`, status inicial `AGUARDANDO` e código no padrão `^[A-Z]{3}-G\d{3}$` (ex.: `FIR-G001`).
  2. `POST /api/senhas/emitir` (Prioritária): retorna status `201` e código no padrão `^[A-Z]{3}-P\d{3}$` (ex.: `FIR-P001`).
  3. `POST /api/senhas/emitir` (Validação): rejeita requisição sem `servicoId` retornando status `400` e mensagem de erro.
  4. `GET /api/senhas/hoje`: retorna status `200` listando as senhas emitidas na data atual.
* **Validação manual complementar:** emissão de senhas Gerais e Prioritárias pela interface `/totem`.

### Sprint 3 — Chamadas de Senha e Monitor TV
* **Arquivo:** `backend/src/routes/chamadas.spec.ts` (3 testes)
* **Cenários validados:**
  1. `POST /api/senhas/chamar`: chama a próxima senha, altera o status para `CHAMANDO`, preenche `chamadaEm` e vincula os dados do guichê.
  2. `POST /api/senhas/chamar` (Prioridade): garante que uma senha `PRIORITARIA` emitida após uma `GERAL` seja chamada primeiro.
  3. `GET /api/senhas/ultimas-chamadas`: retorna histórico recente com `codigo`, `servico` e `guiche` para exibição no Monitor TV.
* **Validação manual complementar:** atualização em tempo real e alerta sonoro no Monitor TV (`/monitor`).

### Sprint 4 — Operação de Guichês e Testes de Concorrência
* **Arquivo:** `backend/src/routes/atendimento.spec.ts` (3 testes)
* **Cenários validados:**
  1. **Concorrência:** dispara duas chamadas simultâneas (`Promise.all`) em `POST /api/atendimento/chamar-proximo` por dois guichês distintos e garante que as senhas retornadas possuem `id` diferentes.
  2. **Ciclo completo:** valida a transição de estados `CHAMANDO` ➔ `EM_ATENDIMENTO` (`/api/atendimento/iniciar`) ➔ `FINALIZADA` (`/api/atendimento/finalizar`).
  3. **Transferência:** valida que `POST /api/atendimento/transferir` move a senha para o novo serviço, retorna o status para `AGUARDANDO` e preserva a `tipoPrioridade` original.
* **Validação manual complementar:** fluxo completo no Painel do Atendente (`/atendente`).

### Sprint 5 — Intercalação Legal 2:1 (Lei 10.048/2000) e Relatórios
* **Arquivo:** `backend/src/routes/intercalacao.spec.ts` (2 testes)
* **Cenários validados:**
  1. **Regra de Intercalação 2:1:** emite 3 senhas `PRIORITARIA` e 1 `GERAL`, realiza 3 chamadas consecutivas em `POST /api/atendimento/chamar-proximo` e valida a sequência obrigatória `PRIORITARIA` ➔ `PRIORITARIA` ➔ `GERAL` (evitando *starvation* da fila geral).
  2. **Relatórios Gerenciais:** valida que `GET /api/relatorios/resumo` retorna status `200` com métricas numéricas válidas (`>= 0`) para `tempoMedioEsperaMin` (TME) e `tempoMedioAtendimentoMin` (TMA).
* **Validação manual complementar:** exportação de relatório em formato CSV e abertura em leitor de planilhas.

### Sprint 6 — Infraestrutura LAN, Proxy Reverso Nginx e Bateria Final
* **Artefatos:** `nginx/default.conf` e `docker-compose.yml`
* **Objetivo:** Unificar os 4 contêineres (`cartorio_postgres`, `cartorio_backend`, `cartorio_frontend`, `cartorio_nginx`) atrás da **porta 80**, roteando `/` (SPA), `/api/` (REST), `/socket.io/` (WebSocket upgrade) e `/health` (healthcheck).
* **Smoke Test de Homologação (Porta 80):**
  * Totem: `http://localhost/totem`
  * Monitor TV: `http://localhost/monitor`
  * Painel do Atendente: `http://localhost/atendente`
  * Painel Gestor: `http://localhost/admin`
  * Healthcheck da API: `http://localhost/health`

---

## 4. Resumo Quantitativo da Suíte Automatizada

| Sprint | Arquivo de Teste | Qtd. de Testes | Escopo Principal |
| :---: | :--- | :---: | :--- |
| Sprint 1 | `backend/src/routes/servicos.spec.ts` | 3 | Healthcheck, serviços e guichês |
| Sprint 2 | `backend/src/routes/senhas.spec.ts` | 4 | Emissão, formatos de código e validação |
| Sprint 3 | `backend/src/routes/chamadas.spec.ts` | 3 | Chamada, prioridade e últimas chamadas |
| Sprint 4 | `backend/src/routes/atendimento.spec.ts` | 3 | Concorrência, ciclo de atendimento e transferência |
| Sprint 5 | `backend/src/routes/intercalacao.spec.ts` | 2 | Intercalação legal 2:1 e métricas TME/TMA |
| **Total** | **5 suítes** | **15 testes** | **Cobertura ponta a ponta das regras de negócio** |

---

## 5. Como Executar os Testes

### Pré-requisitos
* Node.js v20+
* Docker e Docker Compose
* Banco de dados PostgreSQL ativo com migrations aplicadas e seed executado

### 5.1. Executar a Suíte Automatizada (Vitest)
```bash
# 1. Garantir que o banco PostgreSQL esteja rodando
docker compose up -d postgres

# 2. Acessar a pasta do backend e executar os testes
cd backend
npm test
```

> **Nota sobre isolamento:** como os testes de integração compartilham o banco PostgreSQL, as suítes executam sequencialmente (`fileParallelism: false`) e realizam a limpeza respeitando a ordem de chave estrangeira (`atendimento` antes de `senha`).

### 5.2. Executar a Homologação Completa via Docker (Porta 80)
```bash
# Subir os 4 contêineres (Postgres, Backend, Frontend e Nginx)
docker compose up --build -d

# Verificar se todos os serviços estão ativos (Up / healthy)
docker compose ps

# Caso seja um banco recém-criado, popular serviços e guichês iniciais
docker compose exec backend npx --no-install prisma db seed
```

---

## 6. Principais Defeitos Identificados e Corrigidos pelo QA

Durante a execução contínua dos testes e a preparação do ambiente de produção (Sprint 6), o processo de QA identificou e contribuiu para a correção dos seguintes problemas reais:

1. **Violação de Chave Estrangeira na limpeza de testes (`atendimentos_senhaId_fkey`):** ao transferir uma senha, seu status retorna para `AGUARDANDO` mantendo o registro vinculado na tabela `atendimentos`. A limpeza nos testes foi ajustada para remover registros filhos (`atendimento`) antes dos registros pais (`senha`) dentro de uma transação (`prisma.$transaction`).
2. **Desvio e vazamento de estado na Intercalação 2:1:** a execução integrada detectou ausência/desalinhamento da regra 2:1 no método `AtendimentoService.chamarProximo` e contaminação de histórico entre suítes. A regra foi implementada consultando as últimas chamadas do dia em transação e garantindo limpeza prévia do banco na suíte `intercalacao.spec.ts`.
3. **Erros de tipagem no build de produção do Frontend:** a compilação estrita (`tsc -b`) dentro do Docker bloqueou o build por variáveis/imports não utilizados (`TS6133`), que foram removidos para garantir build limpo.
4. **URLs fixas na porta `3333` em ambiente LAN:** o frontend compilado tentava acessar `localhost:3333` diretamente em `api.ts` e `socket.ts`. As URLs de produção foram migradas para rotas relativas (`/api`, `/health` e `window.location.origin`), permitindo comunicação transparente pela porta `80` do Nginx.
5. **Falha de inicialização do Backend no Docker:** foram corrigidos um erro de codificação UTF-16 LE BOM em arquivo de migration do Prisma (`P3018`/`P3009`), a referência ao bundle compilado (`dist/server.cjs`) e a execução do seed inicial para exibição dos serviços no Totem.