import type { PlayerPosition } from "@prisma/client";
import { createMulberry32 } from "./rng";

export type SquadPlayer = {
  attack: number;
  creativity: number;
  defense: number;
  position: PlayerPosition;
};

export const FORMATIONS = {
  "4-3-3": { GOALKEEPER: 1, DEFENDER: 4, MIDFIELDER: 3, FORWARD: 3 },
  "4-4-2": { GOALKEEPER: 1, DEFENDER: 4, MIDFIELDER: 4, FORWARD: 2 },
  "3-5-2": { GOALKEEPER: 1, DEFENDER: 3, MIDFIELDER: 5, FORWARD: 2 },
} as const;
export type Formation = keyof typeof FORMATIONS;
export type PlayingStyle = "balanced" | "attack" | "defense";
export const FORMATION: Readonly<Record<PlayerPosition, number>> = {
  GOALKEEPER: 1,
  DEFENDER: 4,
  MIDFIELDER: 3,
  FORWARD: 3,
};

export function validPlayer(p: SquadPlayer): boolean {
  return Object.hasOwn(FORMATION, p.position) &&
    [p.attack, p.creativity, p.defense].every(n => Number.isInteger(n) && n >= 1 && n <= 99);
}

export function validateLineup(players: SquadPlayer[], formation: Formation = "4-3-3"): void {
  if (players.length !== 11 || !players.every(validPlayer) ||
    Object.entries(FORMATIONS[formation]).some(([position, count]) =>
      players.filter(p => p.position === position).length !== count)) {
    throw new Error("Escalação inválida: são necessários 11 titulares na formação escolhida.");
  }
}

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

export function squadRatings(players: SquadPlayer[]): {
  offense: number;
  defense: number;
} {
  if (players.length === 0) {
    throw new Error("Elenco vazio");
  }

  let offW = 0;
  let defW = 0;
  let wOff = 0;
  let wDef = 0;

  for (const p of players) {
    const w = POSITION_WEIGHTS[p.position];
    const rawOff = (p.attack + p.creativity * 0.55) / 1.55;
    const rawDef = (p.defense + p.creativity * 0.35) / 1.35;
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
  if (!Number.isFinite(lambda) || lambda < 0) throw new Error("Lambda inválido");
  if (lambda === 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  while (p > L && k < 80) {
    k += 1;
    p *= randomUnit();
  }
  return Math.max(0, k - 1);
}

export type SimulateMatchInput = {
  homePlayers: SquadPlayer[];
  awayPlayers: SquadPlayer[];
  /** Seed 32-bit não zero — definida pelo chamador para reprodutibilidade. */
  seed: number;
  homeFormation?: Formation;
  awayFormation?: Formation;
  homeStyle?: PlayingStyle;
  awayStyle?: PlayingStyle;
};

export type SimulateMatchResult = {
  homeGoals: number;
  awayGoals: number;
  rngSeed: number;
};

export const ENGINE_VERSION = "2";
const MAX_GOALS = 12;
const HOME_ADVANTAGE = 1.08;

/**
 * Calcula λ de gols para o mandante: ataque mandante vs defesa visitante,
 * com vantagem de casa e ruído leve para variar placares sem explodir variância.
 */
export function simulateMatch(input: SimulateMatchInput): SimulateMatchResult {
  validateLineup(input.homePlayers, input.homeFormation);
  validateLineup(input.awayPlayers, input.awayFormation);
  const rngSeed = input.seed >>> 0;
  const { unit } = createMulberry32(rngSeed === 0 ? 1 : rngSeed);

  const home = squadRatings(input.homePlayers);
  const away = squadRatings(input.awayPlayers);

  const bias = (style: PlayingStyle | undefined) => style === "attack" ? 0.06 : style === "defense" ? -0.06 : 0;
  const offH = home.offense / 100 + bias(input.homeStyle);
  const defA = away.defense / 100 - bias(input.awayStyle);
  const offA = away.offense / 100 + bias(input.awayStyle);
  const defH = home.defense / 100 - bias(input.homeStyle);

  const noiseH = 0.88 + unit() * 0.24;
  const noiseA = 0.88 + unit() * 0.24;

  const base = 1.25;
  const lambdaHome =
    base *
    HOME_ADVANTAGE *
    Math.exp(2.4 * (offH - defA)) *
    noiseH;
  const lambdaAway =
    base *
    Math.exp(2.4 * (offA - defH)) *
    noiseA;

  const homeGoals = Math.min(MAX_GOALS, samplePoisson(lambdaHome, unit));
  const awayGoals = Math.min(MAX_GOALS, samplePoisson(lambdaAway, unit));

  return { homeGoals, awayGoals, rngSeed: rngSeed === 0 ? 1 : rngSeed };
}
