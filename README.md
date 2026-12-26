# Brasfoot Web

Jogo de gestão de futebol (web), **Sprints 1 a 7**: clubes, elencos fictícios, amistosos, histórico e modo carreira persistente com liga de turno e returno e copa eliminatória.

## Pré-requisitos

- Node.js 22+ (recomendado)
- Docker e Docker Compose

## Subir o PostgreSQL

Na raiz do repositório:

```bash
docker compose up -d
```

Aguarde o healthcheck (`pg_isready`). A connection string padrão está em `backend/.env.example`.

## Backend (API)

```bash
cp backend/.env.example backend/.env
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

A API sobe em `http://localhost:4000` (variável `PORT`).

## Frontend (Vite)

```bash
cp frontend/.env.example frontend/.env
# Edite frontend/.env se a API não estiver em http://localhost:4000
cd frontend
npm ci
npm run dev
```

A interface fica em `http://localhost:5173`. A URL do backend é definida por **`VITE_API_BASE_URL`** no `.env` do frontend (origem sem barra final; o app chama `${VITE_API_BASE_URL}/api/...`).

> O `FRONTEND_ORIGIN` no `.env` do backend deve coincidir com a origem do SPA (ex.: `http://localhost:5173`) para o CORS permitir as requisições.

## Fluxo rápido de teste

1. Abra **Clubes** e entre em um elenco.
2. Em **Simular**, escolha mandante e visitante e clique em **Simular**.
3. Confira a escalação automática (4-3-3) e os 11 titulares de cada clube no resultado.
4. Em **Histórico**, confira as partidas gravadas e navegue entre páginas.

O seed é repetível e não apaga resultados, clubes ou elencos existentes. Cria os clubes ausentes e preenche somente elencos vazios. A migração mantém partidas legadas; apenas partidas novas têm snapshot e versão do motor.

## Testes

```bash
cd backend
npm test
npm run build
```

Para o teste integrado, use um PostgreSQL **de teste**, aplique migrações, execute o seed, inicie a API e execute `npm run test:integration` em outro terminal (cria partidas de teste e simula uma carreira completa). O workflow CI automatiza isso e o build do frontend.

## Modo carreira

Na aba **Carreira**, informe nome do save e treinador, escolha um clube, dispute rodadas e acompanhe tabela, calendário e elenco. A liga compacta tem seis clubes, dez rodadas e trinta jogos; a expandida tem doze clubes, 22 rodadas e 132 jogos. A Copa Nacional opcional ocorre após a liga. Cada save tem seus próprios clubes, atletas e resultados.

As carreiras são salvas no PostgreSQL e acessadas por uma chave aleatória armazenada no navegador. Guarde a chave de recuperação para abrir o save em outro dispositivo. O servidor guarda apenas o hash da chave. Não exponha a API em produção antes de integrar autenticação de conta, HTTPS e controles de acesso.

A carreira permite escalação manual, formações 4-3-3, 4-4-2 e 3-5-2 e estilos de jogo. Amistosos continuam automáticos. O mercado, o caixa, a folha salarial, a idade inicial e as propostas fazem parte da Sprint 4. A Sprint 5 acrescenta treinamento, condição física, lesões, evolução, envelhecimento e previsão de aposentadoria. A Sprint 8 permite iniciar novas temporadas na mesma carreira, renovar contratos e consultar históricos. Consulte [Sprint 3 — Interface e experiência de jogo](docs/SPRINT3.md).

Documentação: [Sprint 2 — Modo carreira](docs/SPRINT2.md).

## Mercado e finanças

Na carreira, abra **Mercado** para pesquisar, contratar ou anunciar jogadores e aceitar propostas; abra **Finanças** para consultar saldo e extrato. Os valores são fictícios. Após atualizar uma instalação antiga, faça backup e aplique a nova migração com `npx prisma migrate deploy`; não redefina o banco. Documentação: [Sprint 4 — Mercado de transferências e finanças](docs/SPRINT4.md).

## Treinamento e evolução

Na aba **Treino**, escolha um plano para a próxima rodada: equilibrado, recuperação, ataque, técnica ou defesa. A condição física altera o rendimento dos titulares; jogadores lesionados não podem ser escalados. Confira potencial, evolução e lesões no elenco, na prancheta, na ficha individual e no relatório de treinamento. Os efeitos são aplicados apenas ao avançar a rodada. Documentação: [Sprint 5 — Desenvolvimento de jogadores](docs/SPRINT5.md).

## Partidas acompanhadas

Na carreira, use **Acompanhar partida** para controlar o avanço do relógio, alterar postura tática, substituir jogadores e acompanhar narração e estatísticas. A partida é salva e pode ser retomada; somente no encerramento a rodada avança. **Disputar rodada** continua disponível para simulação rápida. Abra o placar no calendário para consultar os relatórios. Documentação: [Sprint 6 — Partidas acompanhadas](docs/SPRINT6.md).

## Competições e estatísticas

Escolha o formato da liga e se deseja disputar a Copa Nacional ao criar uma carreira. A aba **Competições** mostra os campeonatos, fases eliminatórias, pênaltis e histórico da temporada. Em **Estatísticas**, consulte artilharia, assistências, minutos, cartões e controle disciplinar. Suspensões são consideradas na escalação. Ao atualizar, execute o seed após aplicar as migrações para adicionar os seis novos clubes sem alterar saves existentes. Documentação: [Sprint 7 — Competições, rankings e disciplina](docs/SPRINT7.md).

## Carreira de longo prazo

Abra **Carreira** dentro do save para revisar contratos, consultar títulos e resultados de temporadas anteriores ou iniciar a próxima temporada após a conclusão das competições. Contratos vencidos e aposentadorias retiram atletas do elenco ativo; jovens da base recompõem plantéis. O saldo, clube, partidas e títulos são preservados. A liga continua com os mesmos clubes; promoção e rebaixamento ficam para uma etapa futura. Documentação: [Sprint 8 — Carreira contínua](docs/SPRINT8.md).

## Documentação da Sprint 1

Decisões de arquitetura, modelo de dados e motor de simulação: [`docs/SPRINT1.md`](docs/SPRINT1.md).

## Produção / build

```bash
cd backend && npm run build && npm start
cd frontend && npm run build && npm run preview
```

> Ajuste `DATABASE_URL`, `FRONTEND_ORIGIN` e CORS no backend; no frontend, defina `VITE_API_BASE_URL` no build/preview (variáveis `VITE_*` são embutidas no bundle).
