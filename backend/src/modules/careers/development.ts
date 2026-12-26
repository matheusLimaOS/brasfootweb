import { Prisma, type Career, type CareerPlayer, type TrainingPlan } from "@prisma/client";
import { createHash } from "node:crypto";
import { FORMATION } from "../../simulation/engine";
import { selectLineup, type RosterPlayer } from "../../simulation/lineup";
import type { Club } from "./economy";

export const CAREER_ENGINE_VERSION = "4";
export const clamp = (n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
type Attributes = Pick<CareerPlayer,"attack"|"creativity"|"defense">;
type Athlete = Pick<CareerPlayer,"id"|"name"|"position"|"age"|"fitness"|"potential"|"developmentXp"|"injuryRounds"|"retirementPlanned"> & Attributes;
export function initialPotential(p:Attributes & {age:number}) {
  return Math.min(99,Math.max(p.attack,p.creativity,p.defense)+Math.max(2,(30-p.age)*2));
}
export function effectivePlayer(p:Athlete):RosterPlayer {
  const factor=.65+.35*p.fitness/100;
  const stat=(v:number)=>clamp(Math.round(v*factor),1,99);
  return {id:p.id,name:p.name,position:p.position,attack:stat(p.attack),creativity:stat(p.creativity),defense:stat(p.defense)};
}
export function availableLineup(roster:Athlete[]) {
  return selectLineup(roster.filter(p=>p.injuryRounds===0).map(effectivePlayer));
}
const focus = {ATTACK:"attack",TECHNIQUE:"creativity",DEFENSE:"defense"} as const;
const attributes = ["attack","creativity","defense"] as const;
function draw(key:string) {return createHash("sha256").update(key).digest().readUInt32BE(0)/4294967296;}
export function developPlayer(p:Athlete,plan:TrainingPlan,participation:boolean|number,finalRound:boolean,key:string) {
  const minutes=typeof participation==="number"?participation:participation?90:0;
  const played=minutes>0;
  const injured=p.injuryRounds>0;
  const focused=plan!=="REST"&&plan!=="BALANCED";
  const recovery=injured?24:plan==="REST"?(played?24:34):focused?(played?7:12):(played?12:20);
  const wear=Math.round((p.position==="GOALKEEPER"?12:22)*minutes/90);
  const fitness=clamp(p.fitness-wear+recovery,0,100);
  const injuryAfter=Math.max(0,p.injuryRounds-1);
  const risk=clamp(.025+(100-p.fitness)*.0018+(p.age>=32?.015:0)+(focused?.02:0),0,.2);
  const proposedInjury=played&&!injured&&draw(key+":injury")<risk*minutes/90?1+Math.floor(draw(key+":length")*3):0;
  let xp=p.developmentXp;
  const next:Attributes={attack:p.attack,creativity:p.creativity,defense:p.defense};
  if(!injured){
    const veteran=p.age>=32;
    xp+=veteran?(plan==="REST"?14:24)+(p.age>=35?12:0):p.age<=23?(focused?40:plan==="REST"?12:26):(focused?29:plan==="REST"?8:18);
    if(xp>=100){
      xp-=100;
      const target=veteran?attributes[Math.floor(draw(key+":decline")*3)]:focused?focus[plan]:attributes[Math.floor(draw(key+":gain")*3)];
      next[target]=veteran?Math.max(1,next[target]-1):Math.min(p.potential,next[target]+1);
    }
  }
  const age=finalRound?Math.min(50,p.age+1):p.age;
  return {...next,fitness,injuryRounds:injuryAfter,developmentXp:xp,age,retirementPlanned:p.retirementPlanned||age>=36,proposedInjury};
}
// Injuries cannot remove the last healthy player needed for a legal default XI.
// This also protects small squads and prevents the entire league being blocked.
export function developSquad<T extends Athlete>(roster:T[],plan:TrainingPlan,starters:Set<string>|Map<string,number>,finalRound:boolean,key:string) {
  const updates=roster.map(p=>({p,next:developPlayer(p,plan,starters instanceof Map?starters.get(p.id)??0:starters.has(p.id),finalRound,key+":"+p.id)}));
  const counts=new Map(Object.keys(FORMATION).map(pos=>[pos,updates.filter(x=>x.p.position===pos&&x.next.injuryRounds===0).length]));
  for(const {p,next} of updates.sort((a,b)=>a.p.id.localeCompare(b.p.id))){
    if(next.proposedInjury>0&&(counts.get(p.position)??0)>FORMATION[p.position]){
      next.injuryRounds=next.proposedInjury;
      counts.set(p.position,(counts.get(p.position)??0)-1);
    }
  }
  return updates;
}
export async function applyDevelopment(tx:Prisma.TransactionClient,career:Career,clubs:Club[],played:Map<string,Map<string,number>>,round:number) {
  for(const club of clubs){
    const starters=played.get(club.id)??new Map<string,number>();
    const updates=developSquad(club.players,club.trainingPlan,starters,round===career.totalRounds,career.id+":"+career.season+":"+round);
    const records=updates.map(({p,next})=>({
      careerId:career.id,teamId:club.id,playerId:p.id,playerName:p.name,season:career.season,round,plan:club.trainingPlan,played:(starters.get(p.id)??0)>0,
      fitnessBefore:p.fitness,fitnessAfter:next.fitness,injuryBefore:p.injuryRounds,injuryAfter:next.injuryRounds,
      attackDelta:next.attack-p.attack,creativityDelta:next.creativity-p.creativity,defenseDelta:next.defense-p.defense,ageDelta:next.age-p.age,
    }));
    // One bulk update per club, with bound SQL parameters rather than interpolated text.
    const values=updates.map(({p,next:n})=>{
      const sum=n.attack+n.creativity+n.defense;
      const changed=n.attack!==p.attack||n.creativity!==p.creativity||n.defense!==p.defense;
      const marketValue=changed?50000+sum*sum*20:p.marketValue;
      return PrismaValue(p.id,n,marketValue);
    });
    if(values.length){
      await tx.$executeRaw(Prisma.sql`UPDATE "career_players" p SET
        "attack"=v.a::int,"creativity"=v.c::int,"defense"=v.d::int,"fitness"=v.f::int,"injuryRounds"=v.i::int,
        "developmentXp"=v.x::int,"age"=v.age::int,"retirementPlanned"=v.retire::boolean,"marketValue"=v.mv::int
        FROM (VALUES ${Prisma.join(values)}) AS v(id,a,c,d,f,i,x,age,retire,mv)
        WHERE p."id"=v.id AND p."careerId"=${career.id} AND p."teamId"=${club.id}`);
      await tx.developmentReport.createMany({data:records});
    }
  }
}
function PrismaValue(id:string,n:ReturnType<typeof developPlayer>,marketValue:number){
  return Prisma.sql`(${id},${n.attack},${n.creativity},${n.defense},${n.fitness},${n.injuryRounds},${n.developmentXp},${n.age},${n.retirementPlanned},${marketValue})`;
}
