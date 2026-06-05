export type PlayerPosition =
  | "GOALKEEPER"
  | "DEFENDER"
  | "MIDFIELDER"
  | "FORWARD";

export type TeamSummary = {
  id: string;
  name: string;
  shortName: string;
  createdAt: string;
  updatedAt: string;
  _count: { players: number };
};

/** Resposta de GET /api/teams/:id — inclui contagem de jogadores. */
export type TeamDetailResponse = {
  id: string;
  name: string;
  shortName: string;
  createdAt: string;
  updatedAt: string;
  _count: { players: number };
};

export type PlayerRow = {
  id: string;
  teamId: string;
  name: string;
  position: PlayerPosition;
  attack: number;
  creativity: number;
  defense: number;
};

export type MatchRow = {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number;
  awayGoals: number;
  rngSeed: number;
  simulatedAt: string;
  homeTeam: { id: string; name: string; shortName: string };
  awayTeam: { id: string; name: string; shortName: string };
};

export type ApiList<T> = { data: T };
export type ApiError = { error: string; details?: unknown };
