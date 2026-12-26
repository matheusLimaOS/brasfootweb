# Sprint 1 — Núcleo de simulação (documentação técnica)

Este documento registra a análise pré-implementação, decisões de arquitetura e como executar o projeto.

---

## Atualização — conclusão da Sprint 1

A implementação foi revisada sem alterar o escopo de amistosos:

- Motor versão 2: atributos normalizados, seleção automática determinística em 4-3-3, onze titulares válidos e lambdas calibradas pela diferença entre ataque e defesa.
- Seed criptográfica escolhida apenas pelo servidor; o request não aceita seed externa.
- Novas partidas armazenam a versão do motor e os atributos/IDs/nomes dos titulares em JSON. O algoritmo da versão deve ser preservado para replays futuros. Partidas anteriores permanecem legíveis sem snapshot.
- Seed inicial determinístico e não destrutivo; cria clubes ausentes e preenche elencos vazios.
- Constraints de faixa de atributos, gols não negativos, clubes distintos e sigla única. Dados antigos inválidos precisam ser corrigidos antes da migração, sem exclusão automática.
- Histórico paginado por `limit` e `offset`, ordenado por data e ID, com total de registros. Detalhe disponível em `GET /api/matches/:id`.
- Testes unitários e de integração e CI com PostgreSQL. Builds e testes unitários validados localmente. Autenticação e modo carreira permanecem no backlog.

As seções seguintes registram a arquitetura original; os detalhes do motor, seed e API atualizados acima prevalecem.

## 1. Análise dos requisitos

**Escopo da sprint:** listar clubes, ver elenco, escolher dois clubes, selecionar titulares automaticamente, simular partida, exibir resultado e persistir histórico. **Fora de escopo:** campeonatos, tabela, mercado, evolução, finanças, notícias, temporadas, multiplayer.

**Implicações técnicas:**

- Precisamos de persistência relacional para clubes, jogadores e partidas.
- A simulação deve rodar **no servidor** (fonte de verdade e base para futuras regras anti-fraude em multiplayer).
- O frontend é apenas consumidor da API REST.

---

## 2. Estrutura técnica utilizada

| Camada | Escolha | Motivo |
|--------|---------|--------|
| API HTTP | Express 4 | Simples, amplamente conhecida, fácil onboarding |
| ORM / migrações | Prisma 6 | Schema declarativo, migrações, tipos gerados, seed oficial; modelos `Team` / `Player` / `Match` mapeados com `@@map` para tabelas pluralizadas (`teams`, `players`, `matches`) alinhadas ao SQL da migração |
| Runtime TS | `tsx` | Executar TypeScript sem build pesado em dev |
| Compilação prod (`npm run build`) | **CommonJS** (`tsc`) | Evita conflitos de resolução `import './x.js'` vs arquivos `.ts` no `tsc`; `npm start` usa `node dist/index.js` sem bundler |
| Validação de entrada | Zod | Contratos explícitos nos handlers |
| Frontend | Vite + React 19 + TS | Alinhado ao stack definido pelo produto |
| Estilo | Tailwind 4 (`@tailwindcss/vite`) | Configuração mínima com Vite |
| Roteamento | React Router 7 | Navegação entre listas, detalhe e simulação |
| Banco | PostgreSQL 16 (Docker) | Requisito do projeto |

**Monorepo:** não foi adotado workspace npm único; existem `backend/` e `frontend/` com `package.json` independentes para reduzir complexidade de tooling na Sprint 1.

---

## 3. Organização de pastas

```
brasfootweb/
├── docker-compose.yml          # PostgreSQL
├── README.md                   # Como rodar (raiz)
├── docs/
│   └── SPRINT1.md              # Este arquivo
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── prisma/
│   │   ├── schema.prisma       # Modelo + enums
│   │   └── seed.ts             # Clubes + jogadores fictícios
│   └── src/
│       ├── index.ts            # Bootstrap HTTP + CORS
│       ├── lib/
│       │   └── prisma.ts       # Cliente Prisma singleton
│       ├── modules/
│       │   ├── teams/          # Rotas + serviço clubes
│       │   ├── players/        # Rotas jogadores (aninhado ao clube)
│       │   └── matches/        # Rotas simulação + histórico
│       └── simulation/
│           ├── engine.ts       # Lógica pura (sem HTTP/Prisma)
│           └── rng.ts          # PRNG determinístico (seed salva na partida)
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.ts      # Tailwind v4 pode usar apenas @theme no CSS; mantemos stub se necessário
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── api/
        │   ├── config.ts         # Monta URL com VITE_API_BASE_URL (.env)
        │   └── client.ts         # fetch tipado
        ├── types/
        │   └── api.ts          # Tipos espelhando DTOs da API
        └── pages/
            ├── ClubsPage.tsx
            ├── ClubDetailPage.tsx
            ├── SimulatePage.tsx
            └── MatchHistoryPage.tsx
```

**Separação de responsabilidades:** `simulation/` contém apenas funções puras testáveis; módulos HTTP orquestram Prisma + engine.

---

## 4. Entidades necessárias

| Entidade | Tabela | Objetivo | Campos principais |
|----------|--------|----------|-------------------|
| **Team** (Clube) | `teams` | Identidade do clube | `id`, `name`, `shortName`, timestamps |
| **Player** (Jogador) | `players` | Elenco e insumo da simulação | `teamId`, `name`, `position` (enum), `attack`, `creativity`, `defense` (1–99), timestamps |
| **Match** (Partida) | `matches` | Histórico + resultado | `homeTeamId`, `awayTeamId`, `homeGoals`, `awayGoals`, `rngSeed` (`Int` / INT4 assinado — mesmos 32 bits que uma seed unsigned), `simulatedAt` |

**Justificativas:**

- **Três atributos numéricos** por jogador (em vez de um único `overall`) permite evoluir para mecanismos híbridos (linhas de meio/ataque) sem redesenhar o schema na Sprint 2.
- **`rngSeed` na partida:** reprodutibilidade e depuração; a mesma seed + mesmos elencos produz o mesmo placar. No Postgres a coluna é **INT4 assinado**; seeds unsigned grandes são gravadas com o mesmo padrão de bits; a API devolve sempre o valor **unsigned** (`seed >>> 0`).
- **Sem entidade `Club` separada de `Team`:** sinônimos nesta sprint; renomeação conceitual pode vir com i18n.

**Índices:** `players.teamId`, `matches.homeTeamId`, `matches.awayTeamId`, `matches.simulatedAt` (histórico ordenado).

---

## 5. Fluxo de dados (frontend ↔ backend)

```mermaid
sequenceDiagram
  participant UI as Frontend
  participant API as Express API
  participant DB as PostgreSQL
  participant SIM as Simulation Engine

  UI->>API: GET /api/teams
  API->>DB: prisma.team.findMany
  DB-->>API: rows
  API-->>UI: JSON teams[]

  UI->>API: GET /api/teams/:id/players
  API->>DB: prisma.player.findMany({ teamId })
  DB-->>API: rows
  API-->>UI: JSON players[]

  UI->>API: POST /api/matches/simulate { homeTeamId, awayTeamId }
  API->>DB: load teams + players
  DB-->>API: squads
  API->>SIM: simulateMatch(squads, seed?)
  SIM-->>API: { homeGoals, awayGoals, rngSeed }
  API->>DB: prisma.match.create
  DB-->>API: match row
  API-->>UI: JSON match

  UI->>API: GET /api/matches
  API->>DB: prisma.match.findMany order simulatedAt desc
  API-->>UI: JSON matches[] + nested team names
```

**CORS:** o backend usa `FRONTEND_ORIGIN` (padrão `http://localhost:5173`) — deve ser a **origem exata** de onde o SPA é aberto (dev, preview ou produção).

**URL da API no navegador:** variável `VITE_API_BASE_URL` no `.env` da pasta `frontend` (veja `frontend/.env.example`), ex.: `http://localhost:4000`. O cliente HTTP monta URLs absolutas (`${VITE_API_BASE_URL}/api/...`); **não** há proxy de `/api` no Vite.

---

## 6. Estratégia de simulação (MVP)

**Abordagem:** **híbrida enxuta.**

1. **Força do clube** derivada do elenco: médias dos atributos dos jogadores, com pesos por posição (goleiro pesa mais na “defesa esperada”; atacantes pesam mais no “ataque esperado”).
2. **Modelo de gols:** duas taxas (λ_casa, λ_visitante) calculadas a partir das forças ofensivas/defensivas relativas, **vantagem mandante** (~8% nos λ), e **ruído** via amostragem uniforme em faixa estreita para diversão sem loteria extrema.
3. **Gols discretos:** distribuição de **Poisson** por lado (independente condicionada aos λ), com teto suave (clamp alto, ex.: 12) só para evitar outliers absurdos em bugs.
4. **Aleatoriedade controlada:** PRNG **Mulberry32** com seed 32-bit gravada em `matches.rngSeed`; o servidor gera a seed aleatória; o cliente não pode informá-la.

**Por quê não só “overall” do clube?** Mantém elenco relevante na simulação e prepara evolução de jogador e táticas sem mudar o contrato da API de partida.

**Por quê Poisson?** Padrão em modelos de gols, um parâmetro por time por partida, fácil de calibrar nas próximas sprints.

---

## 7. Problemas futuros e mitigação

| Risco futuro | Mitigação já adotada |
|--------------|----------------------|
| Motor acoplado ao HTTP | Engine em `src/simulation/` puro |
| Partidas não reproduzíveis | `rngSeed` persistido |
| N+1 queries no histórico | `include` de times em uma query |
| Campeonato na Sprint 2 | `Match` não assume rodada; adicionar `roundId` depois |
| Multiplayer | Simulação só no servidor; seed audível |
| Schema inchado | Enums e nomes estáveis; migrações Prisma |

**Backlog:** OpenAPI publicada, autenticação e autorização, carreira isolada e escalação manual.

---

## 8. API REST (contrato resumido)

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/api/health` | Saúde + DB |
| `GET` | `/api/teams` | Lista clubes |
| `GET` | `/api/teams/:id` | Detalhe do clube |
| `GET` | `/api/teams/:id/players` | Jogadores do clube |
| `POST` | `/api/matches/simulate` | Corpo: `{ homeTeamId, awayTeamId }` |
| `GET` | `/api/matches` | Histórico paginado (até 100 por página) |

---

## 9. Como executar

Ver [README.md](../README.md) na raiz do repositório.
