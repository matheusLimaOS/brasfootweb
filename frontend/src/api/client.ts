import type {
  ApiList,
  MatchRow,
  PlayerRow,
  TeamDetailResponse,
  TeamSummary,
} from "../types/models";
import { apiUrl } from "./config";

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    throw new Error(text || res.statusText);
  }
  return text ? (JSON.parse(text) as T) : ({} as T);
}

export async function getTeams(): Promise<TeamSummary[]> {
  const res = await fetch(apiUrl("/api/teams"));
  const body = await parseJson<ApiList<TeamSummary[]>>(res);
  return body.data;
}

export async function getTeam(teamId: string): Promise<TeamDetailResponse> {
  const res = await fetch(apiUrl(`/api/teams/${teamId}`));
  const body = await parseJson<ApiList<TeamDetailResponse>>(res);
  return body.data;
}

export async function getPlayers(teamId: string): Promise<PlayerRow[]> {
  const res = await fetch(apiUrl(`/api/teams/${teamId}/players`));
  const body = await parseJson<ApiList<PlayerRow[]>>(res);
  return body.data;
}

export async function simulateMatch(
  homeTeamId: string,
  awayTeamId: string,
): Promise<MatchRow> {
  const res = await fetch(apiUrl("/api/matches/simulate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ homeTeamId, awayTeamId }),
  });
  const body = await parseJson<ApiList<MatchRow>>(res);
  return body.data;
}

export async function getMatches(): Promise<MatchRow[]> {
  const res = await fetch(apiUrl("/api/matches"));
  const body = await parseJson<ApiList<MatchRow[]>>(res);
  return body.data;
}
