import type { PlayerPosition } from "@prisma/client";
import { createMulberry32 } from "./rng";

export type SquadPlayer = {
  attack: number;
  creativity: number;
  defense: number;
  position: PlayerPosition;
};

const POSITION_WEIGHTS: Record<
  PlayerPosition,
  { offense: number; defense: number }
> = {
  GOALKEEPER: { offense: 0.1, defense: 2.4 },
  DEFENDER: { offense: 0.45, defense: 1.75 },
  MIDFIELDER: { offense: 1.0, defense: 1.0 },
  FORWARD: { offense: 2.0, defense: 0.35 },
};

function clampAttr(n: number): number {
  return Math.min(99, Math.max(1, Math.round(n)));
}

function squadRatings(players: SquadPlayer[]): {
  offense: number;
  defense: number;
} {
  if (players.length === 0) {
    return { offense: 50, defense: 50 };
  }

  let offW = 0;
  let defW = 0;
  let wOff = 0;
  let wDef = 0;

  for (const p of players) {
    const w = POSITION_WEIGHTS[p.position];
    const rawOff = p.attack + p.creativity * 0.55;
    const rawDef = p.defense + p.creativity * 0.35;
    offW += rawOff * w.offense;
    defW += rawDef * w.defense;
    wOff += w.offense;
    wDef += w.defense;
  }

  return {
    offense: clampAttr(offW / wOff),
    defense: clampAttr(defW / wDef),
  };
}

/** Knuth / classic algorithm for Poisson; lambda pode ser fracionário. */
export function samplePoisson(lambda: number, randomUnit: () => number): number {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  while (p > L && k < 80) {
    k += 1;
    p *= randomUnit();
  }
  return k - 1;
}

export type SimulateMatchInput = {
  homePlayers: SquadPlayer[];
  awayPlayers: SquadPlayer[];
  /** Seed 32-bit não zero — definida pelo chamador para reprodutibilidade. */
  seed: number;
};

export type SimulateMatchResult = {
  homeGoals: number;
  awayGoals: number;
  rngSeed: number;
};

const MAX_GOALS = 12;
const HOME_ADVANTAGE = 1.08;

/**
 * Calcula λ de gols para o mandante: ataque mandante vs defesa visitante,
 * com vantagem de casa e ruído leve para variar placares sem explodir variância.
 */
export function simulateMatch(input: SimulateMatchInput): SimulateMatchResult {
  const rngSeed = input.seed >>> 0;
  const { unit } = createMulberry32(rngSeed === 0 ? 1 : rngSeed);

  const home = squadRatings(input.homePlayers);
  const away = squadRatings(input.awayPlayers);

  const offH = home.offense / 100;
  const defA = away.defense / 100;
  const offA = away.offense / 100;
  const defH = home.defense / 100;

  const noiseH = 0.88 + unit() * 0.24;
  const noiseA = 0.88 + unit() * 0.24;

  const base = 1.25;
  const lambdaHome =
    base *
    HOME_ADVANTAGE *
    ((0.35 + offH * 2.2) / (0.55 + defA * 1.85)) *
    noiseH;
  const lambdaAway =
    base *
    ((0.35 + offA * 2.2) / (0.55 + defH * 1.85)) *
    noiseA;

  const homeGoals = Math.min(MAX_GOALS, samplePoisson(lambdaHome, unit));
  const awayGoals = Math.min(MAX_GOALS, samplePoisson(lambdaAway, unit));

  return { homeGoals, awayGoals, rngSeed: rngSeed === 0 ? 1 : rngSeed };
}
