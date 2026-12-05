# Arquitetura Mínima — Sistema de Filas para Cartório (LAN)

## 1. Visão Geral e Tecnologias Utilizadas

O sistema adota uma arquitetura **Cliente-Servidor em 3 camadas** projetada para operar integralmente em **rede local (LAN)** sem dependência de internet externa:

- **Camada de Apresentação (Frontend SPA):** React 19 + TypeScript + Vite 8, comunicando-se via REST (`fetch`) e eventos em tempo real (`socket.io-client`). Em desenvolvimento (`import.meta.env.DEV`), utiliza dinamicamente `http://${window.location.hostname}:3333` para permitir acesso de tablets e outros computadores na LAN; em produção/Docker, consome caminhos relativos (`/api`, `/socket.io`, `/health`) roteados pelo Nginx.
- **Camada de Aplicação (Backend API + WebSockets):** Node.js 20 + Fastify 5 + TypeScript, validação de entrada com Zod 4, regras de negócio isoladas em `services/` e broadcast em tempo real via Socket.IO acoplado ao servidor HTTP nativo.
- **Camada de Persistência (Banco de Dados):** PostgreSQL 16 gerenciado pelo Prisma ORM 6, com migrations versionadas em SQL, índices compostos de performance (`status, tipoPrioridade, createdAt` e `createdAt`) e travamento de linhas (`FOR UPDATE SKIP LOCKED`) para chamadas concorrentes.
- **Infraestrutura & Proxy LAN:** Docker Compose unificando PostgreSQL, Backend, Frontend (Nginx estático) e Proxy Reverso Nginx na porta `8080`.

---

## 2. Decisões Arquiteturais e Justificativas Técnicas

| Decisão | Justificativa Técnica |
| :--- | :--- |
| **Fastify 5 + Socket.IO no mesmo servidor HTTP** | Menor latência e menor consumo de memória para rodar em servidor local simples do cartório, mantendo REST e WebSockets na mesma porta (`3333`). |
| **PostgreSQL + `FOR UPDATE SKIP LOCKED`** | Garante consistência ACID e impede *race conditions* quando dois ou mais guichês chamam a próxima senha no mesmo milissegundo (`Promise.all` / operação simultânea). |
| **Intercalação Legal 2:1** | Cumpre a prioridade legal (Lei nº 10.048/2000) evitando *starvation* (inanição) da fila geral em horários de pico de senhas prioritárias. |
| **Lock de Guichê no Servidor (TTL + WebSocket)** | Impede que dois dispositivos distintos na LAN (ex.: tablet e notebook) operem o mesmo guichê físico simultaneamente, expirando automaticamente em 10s se um terminal cair. |
| **Proxy Reverso Nginx + Docker Compose** | Simplifica a implantação no cartório em um único comando, roteando HTTP e WebSockets na mesma origem sem problemas de CORS. |

---

## 3. Estrutura de Pastas

```text
filas-cartorio/
├── backend/
│   ├── prisma/
│   │   ├── migrations/        # DDL SQL versionado + índices de performance
│   │   ├── schema.prisma      # Entidades: Servico, Guiche, Senha, Atendimento, Usuario
│   │   └── seed.ts            # Dados iniciais (5 serviços, 4 guichês, 1 usuário)
│   └── src/
│       ├── lib/               # prisma.ts, socket.ts
│       ├── routes/            # servicos, guiches, senhas, atendimento, relatorios + *.spec.ts
│       ├── services/          # senha.service.ts, atendimento.service.ts, relatorio.service.ts
│       ├── utils/             # csvExporter.ts
│       └── server.ts            # buildApp() e inicialização Fastify + Socket.IO
├── frontend/
│   └── src/
│       ├── components/        # ButtonTouch, CardServico, HeaderCartorio, ResumoFilaBar, OfflineBanner, FooterLanStatus
│       ├── constants/         # cartorioInfo.ts
│       ├── pages/             # TotemPage, MonitorPage, AtendentePage, AdminPage
│       ├── services/          # api.ts (HTTP), socket.ts (WebSockets)
│       ├── types/             # Interfaces TypeScript
│       └── utils/             # somChamada.ts, guicheLock.ts
├── nginx/default.conf         # Roteamento /api/, /socket.io/, /health e /
└── docker-compose.yml         # Stack completa containerizada
```

---

## 4. Fluxo Básico de Funcionamento

```mermaid
flowchart LR
    T["Totem (/totem)"] -->|"POST /api/senhas/emitir"| API["Backend Fastify + Socket.IO"]
    API -->|"Grava AGUARDANDO"| DB[("PostgreSQL 16")]
    API -->|"Emit: senha:emitida"| AT["Atendente (/atendente)"]
    AT -->|"POST /api/atendimento/chamar-proximo"| API
    API -->|"Intercalacao 2:1 + SKIP LOCKED"| DB
    API -->|"Emit: senha:chamada"| TV["Monitor TV (/monitor)"]
    AD["Admin (/admin)"] -->|"GET /api/relatorios/resumo & CSV"| API
```

### Fluxo Detalhado de Concorrência e Tempo Real

```mermaid
sequenceDiagram
    participant Totem as Totem (/totem)
    participant G1 as Atendente 1 (/atendente)
    participant G2 as Atendente 2 (/atendente)
    participant API as Backend Fastify + Socket.IO
    participant DB as PostgreSQL

    Totem->>API: POST /api/senhas/emitir
    API->>DB: INSERT Senha (AGUARDANDO)
    API-->>G1: WS senha:emitida (atualiza contadores)

    G1->>API: POST /api/guiches/:id/ocupar (sessaoId)
    API-->>G2: WS guiches:ocupados (bloqueia guichê em uso)

    par Chamada simultânea
        G1->>API: POST /api/atendimento/chamar-proximo
        G2->>API: POST /api/atendimento/chamar-proximo
    end
    API->>DB: BEGIN TX + SELECT FOR UPDATE SKIP LOCKED (2:1)
    DB-->>API: Senhas distintas para G1 e G2
    API-->>G1: Senha A (CHAMANDO)
    API-->>G2: Senha B (CHAMANDO)
    API-->>Totem: WS senha:chamada (Monitor TV toca gongo e voz)
```

---

## 5. Responsabilidades dos Principais Componentes

| Componente | Responsabilidade |
| :--- | :--- |
| `backend/src/server.ts` | Configura Fastify, CORS, `/health`, registra rotas REST e acopla o Socket.IO ao servidor HTTP. |
| `backend/src/services/senha.service.ts` | Gera numeração sequencial diária por serviço/prioridade e lista últimas chamadas/senhas do dia. |
| `backend/src/services/atendimento.service.ts` | Orquestra chamada concorrente (`SKIP LOCKED`), intercalação `2:1`, início, conclusão, ausência, transferência e estatísticas da fila. |
| `backend/src/services/relatorio.service.ts` | Calcula TME (`média(chamadaEm - createdAt)` em min), TMA (`média(fimEm - inicioEm)` em min) e gera linhas para CSV. |
| `backend/src/utils/csvExporter.ts` | Formata registros em CSV delimitado por `;` com cabeçalho e escape de aspas para Excel. |
| `backend/src/routes/guiches.ts` | Lista/cria guichês e gerencia locks exclusivos na LAN (`ocupados`, `ocupar`, `liberar`) com TTL de 10s e Socket.IO. |
| `frontend/src/pages/TotemPage.tsx` | Interface touch para retirada de senha em 2 cliques com retorno automático em 5s. |
| `frontend/src/pages/MonitorPage.tsx` | Painel TV fullscreen com WebSockets, histórico recente, gongo e locução por voz. |
| `frontend/src/pages/AtendentePage.tsx` | Seleção exclusiva de guichê na LAN, heartbeat a cada 3s, cronômetro e ações de guichê. |
| `frontend/src/pages/AdminPage.tsx` | Visualização de KPIs (últimos 7 dias) e download da planilha CSV. |
| `frontend/src/components/OfflineBanner.tsx` | Monitora `/health` e exibe alerta visual caso o servidor LAN caia. |

---

## 6. Modelagem do Banco de Dados (Diagrama ER)

```mermaid
erDiagram
    SERVICOS ||--o{ SENHAS : "classifica"
    SENHAS ||--o{ ATENDIMENTOS : "gera"
    GUICHES ||--o{ ATENDIMENTOS : "realiza"
    USUARIOS ||--o{ ATENDIMENTOS : "opera (opcional)"

    SERVICOS {
        uuid id PK
        string nome
        string sigla UK
        int tempoMedio
        boolean ativo
    }

    GUICHES {
        uuid id PK
        int numero UK
        string nome
        boolean ativo
    }

    SENHAS {
        uuid id PK
        string codigo
        int numeroSequencial
        enum tipoPrioridade "GERAL | PRIORITARIA"
        enum status "AGUARDANDO | CHAMANDO | EM_ATENDIMENTO | FINALIZADA | AUSENTE"
        uuid servicoId FK
        datetime createdAt
        datetime chamadaEm
    }

    ATENDIMENTOS {
        uuid id PK
        datetime inicioEm
        datetime fimEm
        uuid senhaId FK
        uuid guicheId FK
        uuid usuarioId FK
    }

    USUARIOS {
        uuid id PK
        string nome
        string login UK
        enum role "ATENDENTE | GESTOR"
        boolean ativo
    }
```

### Evolução da Modelagem (Unidade II → Implementação Final)

Em relação ao diagrama conceitual inicial (`DIagramaER.pdf` da Unidade II), a modelagem final implementada no Prisma (`schema.prisma`) passou por três evoluções técnicas justificadas:

1. **Separação de `Senha` e `Atendimento` (Normalização):** no modelo inicial, uma única tabela `Atendimento` concentrava dados da senha emitida e da execução no guichê. No sistema final, `Senha` guarda o ciclo da fila (`codigo`, `tipoPrioridade`, `status`, `createdAt`, `chamadaEm`), enquanto `Atendimento` registra a alocação ao guichê e a duração real (`inicioEm`, `fimEm`), permitindo transferências entre serviços e cálculo preciso de TME e TMA.
2. **Chaves Primárias `UUID`:** substituição de `id int` por `uuid` para evitar previsibilidade de identificadores na API REST e facilitar futuras integrações distribuídas.
3. **Generalização de `Atendente` para `Usuario` com `Role`:** permite suportar tanto o perfil `ATENDENTE` quanto o perfil `GESTOR` em uma única entidade autenticável (já preparada para a tela de login pós-MVP), enquanto o controle de qual terminal opera cada guichê no MVP é feito em tempo real via lock na LAN (`/api/guiches/:id/ocupar`).

---

## 7. Endpoints REST e Eventos WebSocket

### Rotas HTTP (`REST`)

| Domínio | Método & Rota | Descrição |
| :--- | :--- | :--- |
| **Saúde** | `GET /health` | Verifica status da API e conexão com PostgreSQL |
| **Serviços** | `GET /api/servicos` · `POST /api/servicos` | Lista serviços ativos e cadastra novos |
| **Guichês** | `GET /api/guiches` · `POST /api/guiches` | Lista guichês ativos e cadastra novos |
| **Lock LAN** | `GET /api/guiches/ocupados` · `POST /api/guiches/:id/ocupar` · `liberar` | Reserva exclusiva de guichê por dispositivo/aba |
| **Senhas** | `POST /api/senhas/emitir` · `GET /api/senhas/hoje` · `ultimas-chamadas` | Emissão no Totem e consulta de senhas/chamadas |
| **Atendimento** | `POST /api/atendimento/chamar-proximo` · `rechamar` · `iniciar` · `finalizar` · `ausente` · `transferir` | Fluxo completo do guichê com `2:1` + `SKIP LOCKED` |
| **Fila** | `GET /api/atendimento/estatisticas-fila` | Contadores em tempo real (`total`, `prioritarias`, `gerais`) |
| **Relatórios** | `GET /api/relatorios/resumo` · `GET /api/relatorios/exportar-csv` | KPIs (TME/TMA) e exportação CSV |

### Eventos em Tempo Real (`Socket.IO`)

- `senha:emitida` — disparado ao emitir nova senha no Totem (atualiza contadores do guichê).
- `senha:chamada` — disparado ao chamar ou rechamar senha (atualiza Monitor TV, gongo e voz).
- `guiches:ocupados` — disparado ao reservar/liberar um guichê (bloqueia em tempo real na tela de seleção).
