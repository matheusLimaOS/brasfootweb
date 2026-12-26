import type {
  ApiList, SeasonDetail,
  MatchReport, MatchDecision,
  Tactics,
  MarketAction,
  TrainingPlan,
  CareerView,
  MatchRow,
  PlayerRow,
  TeamDetailResponse,
  TeamSummary,
} from "../types/models";
import { apiUrl } from "./config";

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    let message = res.statusText || "Erro na requisição";
    try {
      const parsed = JSON.parse(text) as { error?: unknown };
      if (typeof parsed.error === "string") message = parsed.error;
    } catch {
      // Não exibe páginas HTML ou JSON bruto ao usuário.
    }
    throw new Error(message);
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

export async function getMatches(offset = 0, limit = 20): Promise<{
  data: MatchRow[];
  pagination: { limit: number; offset: number; total: number };
}> {
  const res = await fetch(apiUrl(`/api/matches?offset=${offset}&limit=${limit}`));
  return parseJson(res);
}

export async function createCareer(input: { name: string; managerName: string; teamId: string;cupEnabled?:boolean;leagueSize?:6|12 }): Promise<{ career: CareerView; token: string }> {
  const response = await fetch(apiUrl("/api/careers"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return (await parseJson<ApiList<{ career: CareerView; token: string }>>(response)).data;
}
export async function getCareer(id: string, token: string): Promise<CareerView> {
  const response = await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}`), {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  return (await parseJson<ApiList<CareerView>>(response)).data;
}
export async function advanceCareer(id: string, token: string, expectedRound: number, tactics?: Tactics, expectedSeason=1): Promise<CareerView> {
  const response = await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/advance`), {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ expectedRound, tactics, expectedSeason }),
  });
  return (await parseJson<ApiList<CareerView>>(response)).data;
}

export async function performMarketAction(id:string,token:string,action:MarketAction,expectedSeason=1):Promise<CareerView> {
  const response=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/market`),{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({...action,expectedSeason})
  });
  return (await parseJson<ApiList<CareerView>>(response)).data;
}

export async function saveTrainingPlan(id:string,token:string,expectedRound:number,plan:TrainingPlan,expectedSeason=1):Promise<CareerView> {
  const response=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/training`),{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({expectedRound,plan,expectedSeason})});
  return (await parseJson<ApiList<CareerView>>(response)).data;
}


export async function startLiveMatch(id:string,token:string,expectedRound:number,tactics:Tactics,expectedSeason=1):Promise<CareerView>{
  const res=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/live/start`),{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({expectedRound,tactics,expectedSeason})});
  return (await parseJson<ApiList<CareerView>>(res)).data;
}
export async function stepLiveMatch(id:string,token:string,expectedRound:number,expectedRevision:number,minutes:number,decision?:MatchDecision,expectedSeason=1):Promise<CareerView>{
  const res=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/live/step`),{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({expectedRound,expectedRevision,minutes,decision,expectedSeason})});
  return (await parseJson<ApiList<CareerView>>(res)).data;
}
export async function getMatchReport(id:string,token:string,fixtureId:string):Promise<MatchReport|null>{
  const res=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/fixtures/${encodeURIComponent(fixtureId)}/report`),{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
  return (await parseJson<ApiList<MatchReport|null>>(res)).data;
}

async function careerMutation(id:string,token:string,path:string,body:object):Promise<CareerView>{
  const res=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/${path}`),{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify(body)});
  return (await parseJson<ApiList<CareerView>>(res)).data;
}
export const nextSeason=(id:string,token:string,expectedSeason:number)=>careerMutation(id,token,"season/next",{expectedSeason});
export const renewContract=(id:string,token:string,expectedSeason:number,playerId:string)=>careerMutation(id,token,"contracts/renew",{expectedSeason,playerId});
export async function getSeasonHistory(id:string,token:string,season:number):Promise<SeasonDetail>{
  const res=await fetch(apiUrl(`/api/careers/${encodeURIComponent(id)}/seasons/${season}`),{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
  return (await parseJson<ApiList<SeasonDetail>>(res)).data;
}
