import { squadRatings, validateLineup, type Formation, type PlayingStyle } from "./engine";
import type { RosterPlayer } from "./lineup";
import { createMulberry32 } from "./rng";

export const LIVE_ENGINE_VERSION = "5";
export type Side = "home" | "away";
export type MatchPlayer = RosterPlayer & { fitness: number };
export type SideInput = { formation: Formation; style: PlayingStyle; players: MatchPlayer[]; lineup: string[] };
export type MatchInput = { home: SideInput; away: SideInput; seed: number };
export type EventKind = "KICKOFF"|"SHOT"|"SAVE"|"GOAL"|"FOUL"|"YELLOW"|"RED"|"SUB"|"STYLE"|"HALFTIME"|"END";
export type MatchEvent = { minute:number; kind:EventKind; side?:Side; player?:string; playerName?:string; other?:string; otherName?:string; style?:PlayingStyle };
export type PlayerStats = { id:string; name:string; position:MatchPlayer["position"]; minutes:number; goals:number; assists:number; shots:number; yellow:number; red:boolean };
export type SideState = { formation:Formation; style:PlayingStyle; players:MatchPlayer[]; active:string[]; used:string[]; substitutions:number; goals:number; shots:number; onTarget:number; fouls:number; possessionTicks:number; stats:PlayerStats[] };
export type MatchState = { minute:number; revision:number; seed:number; input:MatchInput; home:SideState; away:SideState; events:MatchEvent[]; decisions:DecisionRecord[] };
export type Decision = { style?:PlayingStyle; substitution?:{out:string;in:string} };
export type DecisionRecord = { minute:number; side:Side; decision:Decision };
export class MatchRuleError extends Error {}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const sides:Side[]=["home","away"];
const opposite=(side:Side):Side=>side==="home"?"away":"home";
const styleBias=(s:PlayingStyle)=>s==="attack"?0.07:s==="defense"?-0.07:0;

function createSide(input:SideInput):SideState{
  const selected=input.lineup.map(id=>input.players.find(p=>p.id===id)!);
  if(new Set(input.players.map(p=>p.id)).size!==input.players.length||new Set(input.lineup).size!==11||selected.some(p=>!p))throw new MatchRuleError("Escalação inválida.");
  validateLineup(selected,input.formation);
  return {formation:input.formation,style:input.style,players:structuredClone(input.players),active:[...input.lineup],used:[...input.lineup],substitutions:0,goals:0,shots:0,onTarget:0,fouls:0,possessionTicks:0,stats:input.players.map(p=>({id:p.id,name:p.name,position:p.position,minutes:0,goals:0,assists:0,shots:0,yellow:0,red:false}))};
}
export function startMatch(input:MatchInput):MatchState{
  return {minute:0,revision:0,seed:input.seed,input:structuredClone(input),home:createSide(input.home),away:createSide(input.away),events:[{minute:0,kind:"KICKOFF"}],decisions:[]};
}
const stats=(s:SideState,id:string)=>s.stats.find(p=>p.id===id)!;
const player=(s:SideState,id:string)=>s.players.find(p=>p.id===id)!;
const emit=(m:MatchState,kind:EventKind,side?:Side,id?:string,other?:string,style?:PlayingStyle)=>{
  m.events.push({minute:m.minute,kind,...(side?{side}:{}),...(side&&id?{player:id,playerName:player(m[side],id).name}:{}),...(side&&other?{other,otherName:player(m[side],other).name}:{}),...(style?{style}:{})});
};
export function applyDecision(m:MatchState,side:Side,decision:Decision,record=true){
  if(m.minute>=90)throw new MatchRuleError("Partida encerrada.");
  const s=m[side], sub=decision.substitution;
  if(sub){
    const incoming=s.players.find(p=>p.id===sub.in),outgoing=s.players.find(p=>p.id===sub.out);
    if(s.substitutions>=5)throw new MatchRuleError("Limite de cinco substituições atingido.");
    if(!incoming||!outgoing||!s.active.includes(sub.out)||s.used.includes(sub.in)||incoming.position!==outgoing.position)throw new MatchRuleError("Substituição inválida: escolha um reserva inédito da mesma posição.");
  }
  if(decision.style&&decision.style!==s.style){s.style=decision.style;emit(m,"STYLE",side,undefined,undefined,s.style);}
  if(sub){s.active=s.active.map(id=>id===sub.out?sub.in:id);s.used.push(sub.in);s.substitutions++;emit(m,"SUB",side,sub.out,sub.in);}
  if(record)m.decisions.push({minute:m.minute,side,decision:structuredClone(decision)});
}
function activeRatings(s:SideState){
  const players=s.active.map(id=>{
    const p=player(s,id);const wear=clamp(1-stats(s,id).minutes*.0017,.82,1);
    return {...p,attack:Math.max(1,Math.round(p.attack*wear)),creativity:Math.max(1,Math.round(p.creativity*wear)),defense:Math.max(1,Math.round(p.defense*wear))};
  });
  const r=squadRatings(players);
  const numerical=Math.pow(players.length/11,1.8);
  // An outfield player covers goal if the goalkeeper is sent off.
  return {offense:r.offense* numerical,defense:r.defense*numerical*(players.some(p=>p.position==="GOALKEEPER")?1:.72),creation:players.reduce((n,p)=>n+p.creativity,0)/11};
}
function select(s:SideState,random:()=>number,weight:(p:MatchPlayer)=>number,exclude?:string){
  const pool=s.active.filter(id=>id!==exclude).map(id=>player(s,id));if(!pool.length)return undefined;
  let n=random()*pool.reduce((sum,p)=>sum+weight(p),0);
  return pool.find(p=>(n-=weight(p))<=0)??pool[pool.length-1];
}
function autoSub(m:MatchState,side:Side){
  const s=m[side];
  const outgoing=s.active.map(id=>player(s,id)).filter(p=>p.position!=="GOALKEEPER").sort((a,b)=>(a.fitness-stats(s,a.id).minutes*.4)-(b.fitness-stats(s,b.id).minutes*.4));
  for(const p of outgoing){
    const incoming=s.players.filter(q=>q.position===p.position&&!s.used.includes(q.id)).sort((a,b)=>b.fitness-a.fitness)[0];
    if(incoming&&s.substitutions<5){applyDecision(m,side,{substitution:{out:p.id,in:incoming.id}},false);return;}
  }
}
export function advanceMatch(m:MatchState,to:number,managed?:Side){
  if(!Number.isInteger(to)||to<m.minute||to>90)throw new MatchRuleError("Minuto inválido.");
  while(m.minute<to){
    // Decisions at the current minute affect only subsequent play.
    if(m.minute===60||m.minute===75)for(const side of sides)if(side!==managed)autoSub(m,side);
    m.minute++;
    const rng=createMulberry32((m.seed^Math.imul(m.minute,0x9e3779b1))>>>0).unit;
    for(const side of sides)for(const id of m[side].active)stats(m[side],id).minutes++;
    const h=activeRatings(m.home),a=activeRatings(m.away);
    const possession=clamp(.5+(h.creation-a.creation)/160+(styleBias(m.home.style)-styleBias(m.away.style))*.65,.24,.76);
    const attacking:Side=rng()<possession?"home":"away"; m[attacking].possessionTicks++;
    const defending=opposite(attacking),s=m[attacking],d=m[defending],r=attacking==="home"?h:a,dr=attacking==="home"?a:h;
    if(rng()<clamp(.22+(r.creation-dr.creation)*.0015+styleBias(s.style),.09,.39)){
      const shooter=select(s,rng,p=>(p.attack+12)*(p.position==="FORWARD"?3:p.position==="MIDFIELDER"?1.5:p.position==="DEFENDER"?.55:.025))!;
      s.shots++;stats(s,shooter.id).shots++;
      if(rng()<clamp(.42+(shooter.attack-dr.defense)*.004,.22,.72)){
        s.onTarget++;
        const goalChance=clamp(.28+(r.offense-dr.defense)*.004+(shooter.attack-dr.defense)*.0025+styleBias(s.style)+styleBias(d.style)+(attacking==="home"?.025:0),.08,.62);
        if(s.goals<12&&rng()<goalChance){
          s.goals++;stats(s,shooter.id).goals++;
          const assist=rng()<.72?select(s,rng,p=>p.creativity+10,shooter.id):undefined;
          if(assist)stats(s,assist.id).assists++;emit(m,"GOAL",attacking,shooter.id,assist?.id);
        }else emit(m,"SAVE",attacking,shooter.id);
      }else emit(m,"SHOT",attacking,shooter.id);
    }
    if(rng()<.24){
      const offender=select(d,rng,p=>p.position==="GOALKEEPER"?.12:1)!;d.fouls++;
      emit(m,"FOUL",defending,offender.id);
      const p=stats(d,offender.id),draw=rng();
      if(draw<.012&&d.active.length>7){p.red=true;d.active=d.active.filter(id=>id!==offender.id);emit(m,"RED",defending,offender.id);}
      else if(draw<.19&&(!p.yellow||d.active.length>7)){p.yellow++;emit(m,"YELLOW",defending,offender.id);if(p.yellow===2){p.red=true;d.active=d.active.filter(id=>id!==offender.id);emit(m,"RED",defending,offender.id);}}
    }
    if(m.minute===45)emit(m,"HALFTIME");
    if(m.minute===90)emit(m,"END");
  }
  return m;
}
export function replayMatch(input:MatchInput,decisions:DecisionRecord[],managed?:Side){
  const state=startMatch(input);
  for(const record of decisions){advanceMatch(state,record.minute,managed);applyDecision(state,record.side,record.decision);}
  return advanceMatch(state,90,managed);
}
export function publicMatch(m:MatchState){
  const {seed,input,decisions,...view}=m;
  return view;
}
export type MatchReport = ReturnType<typeof publicMatch>;
