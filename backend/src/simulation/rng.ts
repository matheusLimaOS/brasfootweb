import { randomBytes } from "node:crypto";

/**
 * Mulberry32 — PRNG determinístico a partir de uma seed 32-bit.
 * Retorna funções `uint32` e `unit` em [0, 1).
 */
export function createMulberry32(seed: number) {
  let state = seed >>> 0;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };

  const unit = (): number => nextUint32() / 0x1_0000_0000;

  return { nextUint32, unit };
}

/** Converte uint32 para INT4 assinado (coluna `Int` do Postgres / Prisma). */
export function uint32ToSignedInt32(n: number): number {
  return (n >>> 0) | 0;
}

/** Reconstrói uint32 a partir do valor lido do banco (INT4 assinado). */
export function signedInt32ToUint32(n: number): number {
  return n >>> 0;
}

/** Seed criptograficamente aleatória em 32 bits (nunca 0). */
export function randomUint32(): number {
  const n = randomBytes(4).readUInt32LE(0);
  return n === 0 ? 1 : n;
}
