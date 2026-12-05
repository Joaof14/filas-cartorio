# Sistema de Gerenciamento de Filas para Cartório (LAN)

> **Disciplina:** PEX0162 — Engenharia de Software (UFERSA — Campus Pau dos Ferros)  
> **Docente:** Profa. Huliane Medeiros da Silva  
> **Versão atual:** `v0.6.3`

---

## 1. Integrantes da Equipe

| Integrante | Papel Principal |
| :--- | :--- |
| **João Lucas Oliveira de Andrade** | Desenvolvedor Backend (Fastify, Prisma, PostgreSQL) |
| **João Pedro Fernandes de Aquino** | Scrum Master (SM) & Desenvolvedor Fullstack |
| **Ana Jackeline Alves da Silva** | Desenvolvedora Frontend (React, Vite, UI/UX) |
| **Paulo Henrique Medeiros da Silva** | Product Owner (PO) & Apoio ao Desenvolvimento |
| **Guilherme de França Vasconcelos** | Quality Assurance (QA) & Testes Automatizados (Vitest) |

---

## 2. Objetivo do Sistema

Desenvolver uma aplicação web **100% operacional em rede local (LAN)** para gerenciar o ciclo completo de atendimento presencial em cartórios — desde a emissão de senhas em totem touch pelo cidadão até a chamada com alerta sonoro e síntese de voz no painel de TV, operação simultânea de múltiplos guichês sem colisão de chamadas e painel gerencial com indicadores de produtividade (TME/TMA) e exportação em CSV.

---

## 3. Descrição do Problema

Cartórios frequentemente enfrentam quatro gargalos operacionais no atendimento presencial:
1. **Desorganização e conflito de chamadas:** dois guichês chamando ao mesmo tempo podem acabar chamando a mesma senha sem controle transacional.
2. **Cumprimento da prioridade legal (Lei nº 10.048/2000):** atender apenas prioritários indefinidamente gera *starvation* (espera excessiva) na fila geral, enquanto não priorizar viola a lei.
3. **Dependência de internet externa:** sistemas em nuvem param completamente quando a internet oscila.
4. **Falta de visibilidade gerencial:** ausência de métricas reais de tempo médio de espera (TME), tempo médio de atendimento (TMA) e histórico auditável.

Nossa solução resolve esses pontos operando integralmente na **rede local (LAN)** do cartório, com baixa latência, comunicação em tempo real via WebSockets e persistência transacional em PostgreSQL.

---

## 4. Principais Funcionalidades e Regras de Negócio

### 4.1. Totem de Autoatendimento (`/totem`)
- Interface *touch-first* em **2 cliques**: escolha do serviço e seleção da modalidade (`Geral` ou `Prioritária`).
- Geração automática de código sequencial diário no formato **`SIGLA-G001`** ou **`SIGLA-P001`** (reiniciado diariamente à 00h00).
- Exibição destacada da senha emitida e retorno automático à tela inicial após 5 segundos.

**Catálogo oficial carregado via Seed (`backend/prisma/seed.ts`):**

| Sigla | Serviço Cartorário | Tempo Médio Estimado |
| :---: | :--- | :---: |
| `FIR` | Reconhecimento de Firma | 3 min |
| `AUT` | Autenticação de Documentos | 4 min |
| `NOT` | Procurações e Escrituras | 20 min |
| `CIV` | Registro Civil (Nascimento/Óbito) | 15 min |
| `CAS` | Casamento e Habilitação | 25 min |

### 4.2. Monitor Público TV (`/monitor`)
- Painel *fullscreen* atualizado instantaneamente via **Socket.IO** (`senha:chamada`).
- Exibe em destaque a senha atual, o tipo de prioridade, o serviço e o número do guichê, além do histórico das **4 chamadas anteriores**.
- Dispara **alerta sonoro (gongo via Web Audio API)** e **locução por voz (`Web Speech API` em `pt-BR`)** anunciando senha e guichê.

### 4.3. Painel do Atendente (`/atendente`)
- **Seleção Exclusiva de Guichê na LAN:** tela pré-operacional listando os 4 guichês físicos (`Guichê 01` a `Guichê 04`). Ao entrar em um guichê, o backend registra um lock exclusivo por `sessaoId` (`POST /api/guiches/:id/ocupar`, TTL de 10s renovado por heartbeat a cada 3s) e notifica todas as telas via `guiches:ocupados`, impedindo que outro computador ou aba assuma o mesmo guichê.
- **Chamada Atômica + Intercalação Legal 2:1:**
  - Transação no PostgreSQL utilizando **`SELECT ... FOR UPDATE SKIP LOCKED`**, garantindo que chamadas simultâneas de guichês distintos nunca peguem a mesma senha.
  - Aplica a regra **2:1**: consulta as 2 últimas senhas chamadas no dia (`CHAMANDO`, `EM_ATENDIMENTO`, `FINALIZADA` ou `AUSENTE`); se ambas forem `PRIORITARIA` e houver `GERAL` aguardando, chama 1 `GERAL` para evitar *starvation*. Caso contrário, prioriza `PRIORITARIA` por ordem de chegada (`createdAt ASC`).
- **Ciclo Completo de Atendimento:** iniciar atendimento (com cronômetro ao vivo), rechamar na TV, marcar como ausente, concluir atendimento ou transferir para outro serviço preservando o `tipoPrioridade`.
- **Contadores em Tempo Real:** barra `ResumoFilaBar` exibindo total aguardando, prioritárias e gerais.

### 4.4. Painel Administrativo (`/admin`)
- KPIs dos últimos 7 dias: **Total Emitidas**, **Concluídas**, **Ausências**, **TME** (Tempo Médio de Espera em min) e **TMA** (Tempo Médio de Atendimento em min).
- **Exportação CSV** (`GET /api/relatorios/exportar-csv`): gera arquivo `.csv` delimitado por `;` com as últimas 1.000 senhas, pronto para abrir no Microsoft Excel.

### 4.5. Resiliência Offline / LAN
- `OfflineBanner` monitora `/health` e exibe alerta visual imediato caso a comunicação com o servidor LAN caia.
- `FooterLanStatus` identifica a operação local do terminal.

---

## 5. Tecnologias Utilizadas

| Camada | Tecnologias e Versões |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, React Router DOM 7, Socket.IO Client 4, Lucide React |
| **Backend** | Node.js 20+, Fastify 5, TypeScript, Prisma ORM 6, Zod 4, Socket.IO 4, tsup |
| **Banco de Dados** | PostgreSQL 16 (Docker) |
| **Testes** | Vitest 5 + Supertest 7 (integração real com PostgreSQL) |
| **Infraestrutura / LAN** | Docker, Docker Compose, Nginx 1.25 (proxy reverso HTTP + WebSocket) |

---

## 6. Estrutura do Projeto

```text
filas-cartorio/
├── backend/
│   ├── prisma/
│   │   ├── migrations/          # SQLs de criação das tabelas e índices de performance
│   │   ├── schema.prisma        # Modelagem (Servico, Guiche, Senha, Atendimento, Usuario)
│   │   └── seed.ts              # Carga inicial (5 serviços, 4 guichês e usuário padrão)
│   ├── src/
│   │   ├── lib/                 # Instâncias do Prisma Client e Socket.IO
│   │   ├── routes/              # Rotas REST (servicos, guiches, senhas, atendimento, relatorios) + *.spec.ts
│   │   ├── services/            # Regras de negócio (SenhaService, AtendimentoService, RelatorioService)
│   │   ├── utils/               # Exportador CSV (csvExporter.ts)
│   │   └── server.ts            # Bootstrap Fastify + CORS + /health + Socket.IO
│   ├── Dockerfile
│   ├── docker-compose.yml       # Postgres local para desenvolvimento
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/          # ButtonTouch, CardServico, HeaderCartorio, ResumoFilaBar, OfflineBanner, FooterLanStatus
│   │   ├── constants/           # Constantes institucionais do cartório
│   │   ├── pages/               # TotemPage, MonitorPage, AtendentePage, AdminPage
│   │   ├── services/            # Cliente HTTP (api.ts) e WebSocket (socket.ts)
│   │   ├── types/               # Tipagens TypeScript compartilhadas
│   │   └── utils/               # Áudio/voz (somChamada.ts) e ID de aba (guicheLock.ts)
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── nginx/
│   └── default.conf             # Proxy reverso unificado para LAN
├── docs/
│   ├── ARQUITETURA.md           # Arquitetura mínima, DER, sequência, decisões e endpoints
│   ├── BACKLOG.md               # Backlog atualizado com critérios de aceitação e status
│   └── TESTES.md                # Documentação detalhada das suítes e casos de teste
├── docker-compose.yml           # Orquestração completa (Postgres + Backend + Frontend + Nginx)
└── README.md
```

---

## 7. Instruções de Execução e Variáveis de Ambiente

### Pré-requisitos
- **Node.js 20+** e **npm**
- **Docker** e **Docker Compose**

### Variáveis de Ambiente (`backend/.env`)
```env
DATABASE_URL="postgresql://postgres:cartorio123@localhost:5432/filas_cartorio?schema=public"
PORT=3333
HOST=0.0.0.0
```

### Opção A — Modo Desenvolvimento (Backend e Frontend separados, com hot-reload)

1. **Subir o Backend + PostgreSQL (Terminal 1):**
   ```bash
   cd backend
   cp .env.example .env   # caso ainda não exista .env
   npm install
   npm run dev
   ```
   > O `predev` sobe o PostgreSQL em Docker, aplica as migrations (`prisma migrate deploy`), executa o `seed` e inicia a API em `http://0.0.0.0:3333`.

2. **Subir o Frontend (Terminal 2):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   > Inicia o Vite em `http://0.0.0.0:3000`. Em outro dispositivo na mesma rede Wi-Fi (ex.: tablet), acesse `http://<IP-DO-SERVIDOR>:3000`.

### Opção B — Modo Produção / LAN Unificado com Docker Compose

Na raiz do projeto (ou via `npm --prefix frontend run dev:docker`):
```bash
docker compose up -d --build
```
> Disponibiliza a aplicação completa via Nginx em `http://<IP-DO-SERVIDOR>:8080`.

### Executar Testes Automatizados (Backend)
```bash
cd backend
npm test
```

---

## 8. Aplicação Navegável (MVP)

- **Rotas funcionais (acessíveis localmente ou via IP na LAN):**
  - **Totem de Autoatendimento (Tablet/Kiosk):** `/totem`
  - **Monitor Público TV (Televisor/Telão):** `/monitor`
  - **Painel do Atendente (Estações de Guichê):** `/atendente`
  - **Dashboard Administrativo (Gestão/Tabelião):** `/admin`

---

## 9. Status Atual e Evolução por Sprints

O projeto seguiu **Gitflow** (`main`, `develop`, `feature/*`, `test/*`, `chore/*`) com entregas incrementais versionadas por sprint:

| Release | Sprint | Escopo Entregue |
| :---: | :---: | :--- |
| `v0.0.0` | Sprint 0 | Setup inicial do monorepo, Vite, Fastify e constantes do cartório |
| `v0.1.0` | Sprint 1 | Modelagem Prisma, migrations PostgreSQL, seed oficial e componentes base |
| `v0.2.0` | Sprint 2 | Emissão de senhas no Totem Touch em 2 cliques e testes de emissão |
| `v0.3.0` | Sprint 3 | Monitor TV em tempo real com Socket.IO, gongo e locução por voz |
| `v0.4.0` | Sprint 4 | Painel do Atendente completo, cronômetro, transferência e testes de concorrência |
| `v0.5.0` | Sprint 5 | Intercalação legal `2:1`, KPIs (TME/TMA), exportação CSV e tela `/admin` |
| `v0.6.x` | Sprint 6 | Docker Compose + Nginx LAN, índices SQL, `SKIP LOCKED` e lock de guichê na LAN |

- **Status atual:** **MVP funcional e validado** (`v0.6.3`), com **5/5 suítes de testes automatizados passando (15/15 testes)**.
- **Documentação complementar:**
  - [Arquitetura Mínima e Modelagem](docs/ARQUITETURA.md)
  - [Backlog Atualizado](docs/BACKLOG.md)
  - [Documentação de Testes](docs/TESTES.md)
