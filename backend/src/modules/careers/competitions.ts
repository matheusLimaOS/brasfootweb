import { createMulberry32 } from "../../simulation/rng";
import { FORMATION } from "../../simulation/engine";
import type { PlayerPosition, Prisma } from "@prisma/client";
import type { MatchState } from "../../simulation/live";
import type { Club } from "./economy";

export function cupRounds(clubs:number){return Math.ceil(Math.log2(clubs));}
// Winners are reseeded using the final league ranking. For non-powers of two, top seeds receive byes.
export function cupStage(ranked:string[],round:number){
  if(ranked.length<2||new Set(ranked).size!==ranked.length)throw new Error("Participantes da copa inválidos.");
  const power=2**Math.floor(Math.log2(ranked.length));
  const byeCount=ranked.length===power?0:2*power-ranked.length;
  const playing=ranked.slice(byeCount);
  return {byes:ranked.slice(0,byeCount),fixtures:Array.from({length:playing.length/2},(_,i)=>({round,homeTeamId:playing[i],awayTeamId:playing[playing.length-1-i],competition:"CUP"}))};
}
export function cupResult(homeTeamId:string,awayTeamId:string,homeGoals:number,awayGoals:number,seed:number){
  if(homeGoals!==awayGoals)return {winnerTeamId:homeGoals>awayGoals?homeTeamId:awayTeamId,homePenalties:null,awayPenalties:null};
  const random=createMulberry32((seed^0x62726173)>>>0).unit;
  let h=0,a=0;
  for(let i=0;i<5;i++){
    h+=random()<.76?1:0;a+=random()<.76?1:0;
    const remaining=4-i;if(Math.abs(h-a)>remaining)break;
  }
  for(let i=0;h===a&&i<30;i++){h+=random()<.76?1:0;a+=random()<.76?1:0;}
  if(h===a){if(random()<.5)h++;else a++;}
  return {winnerTeamId:h>a?homeTeamId:awayTeamId,homePenalties:h,awayPenalties:a};
}
type DisciplinePlayer={id:string;position:PlayerPosition;injuryRounds:number;suspensionMatches?:number};
// A pending ban is deferred only when serving it would leave less than a legal 4-3-3.
// Injured players may serve their ban when their club plays.
export function blockedSuspensions(roster:DisciplinePlayer[]){
  const blocked=new Set<string>();
  for(const [pos,min] of Object.entries(FORMATION)){
    const group=roster.filter(p=>p.position===pos);
    let slots=Math.max(0,group.filter(p=>p.injuryRounds===0).length-min);
    const pending=group.filter(p=>(p.suspensionMatches??0)>0).sort((a,b)=>(b.suspensionMatches??0)-(a.suspensionMatches??0)||a.id.localeCompare(b.id));
    for(const p of pending){if(p.injuryRounds>0)blocked.add(p.id);else if(slots>0){slots--;blocked.add(p.id);}}
  }
  return blocked;
}
export function nextDiscipline(yellows:number,bans:number,served:boolean,match?:{yellow:number;red:boolean}){
  const count=yellows+(match?.yellow??0);
  return {disciplineYellows:count%3,suspensionMatches:Math.max(0,bans-(served?1:0))+Math.floor(count/3)+(match?.red?1:0)};
}
export async function applyDiscipline(tx:Prisma.TransactionClient,club:Club,side:MatchState["home"]){
  const banned=blockedSuspensions(club.players);
  const stats=new Map(side.stats.map(p=>[p.id,p]));
  for(const p of club.players){
    const next=nextDiscipline(p.disciplineYellows,p.suspensionMatches,banned.has(p.id),stats.get(p.id));
    if(next.disciplineYellows!==p.disciplineYellows||next.suspensionMatches!==p.suspensionMatches)await tx.careerPlayer.update({where:{id:p.id},data:next});
  }
}

export type RankingRow={playerId:string;playerName:string;teamId:string;competition:string;matches:number;minutes:number;goals:number;assists:number;shots:number;yellow:number;red:number};
// Read actual stored reports, including Sprint 6 games; legacy scores without reports remain uncredited.
export async function seasonRankings(tx:Prisma.TransactionClient,careerId:string,season:number){
  return tx.$queryRaw<RankingRow[]>`
    SELECT p->>'id' AS "playerId", MAX(p->>'name') AS "playerName",
      s.team AS "teamId", f.competition, COUNT(*)::int AS matches,
      SUM((p->>'minutes')::int)::int AS minutes, SUM((p->>'goals')::int)::int AS goals,
      SUM((p->>'assists')::int)::int AS assists, SUM((p->>'shots')::int)::int AS shots,
      SUM((p->>'yellow')::int)::int AS yellow, COUNT(*) FILTER (WHERE (p->>'red')::boolean)::int AS red
    FROM career_fixtures f CROSS JOIN LATERAL (VALUES (f."homeTeamId",f."matchReport"->'home'->'stats'),(f."awayTeamId",f."matchReport"->'away'->'stats')) s(team,players)
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(s.players,'[]'::jsonb)) p
    WHERE f."careerId"=${careerId} AND f.season=${season} AND f."playedAt" IS NOT NULL AND (p->>'minutes')::int > 0
    GROUP BY p->>'id', s.team, f.competition ORDER BY goals DESC, assists DESC, minutes ASC, "playerId", "teamId", f.competition
  `;
}
