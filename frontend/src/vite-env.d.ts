/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origem do backend, ex.: http://localhost:4000 (sem barra final). Obrigatório no .env. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
