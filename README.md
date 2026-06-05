# Brasfoot Web

Jogo de gestão de futebol (web), **Sprint 1**: clubes, elencos fictícios, simulação de partidas amistosas e histórico persistido em PostgreSQL.

## Pré-requisitos

- Node.js 20+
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
npm install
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
npm install
npm run dev
```

A interface fica em `http://localhost:5173`. A URL do backend é definida por **`VITE_API_BASE_URL`** no `.env` do frontend (origem sem barra final; o app chama `${VITE_API_BASE_URL}/api/...`).

> O `FRONTEND_ORIGIN` no `.env` do backend deve coincidir com a origem do SPA (ex.: `http://localhost:5173`) para o CORS permitir as requisições.

## Fluxo rápido de teste

1. Abra **Clubes** e entre em um elenco.
2. Em **Simular**, escolha mandante e visitante e clique em **Simular**.
3. Em **Histórico**, confira as partidas gravadas.

## Documentação da Sprint 1

Decisões de arquitetura, modelo de dados e motor de simulação: [`docs/SPRINT1.md`](docs/SPRINT1.md).

## Produção / build

```bash
cd backend && npm run build && npm start
cd frontend && npm run build && npm run preview
```

> Ajuste `DATABASE_URL`, `FRONTEND_ORIGIN` e CORS no backend; no frontend, defina `VITE_API_BASE_URL` no build/preview (variáveis `VITE_*` são embutidas no bundle).
