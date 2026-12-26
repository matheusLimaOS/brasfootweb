import assert from "node:assert/strict";
import {test} from "node:test";
import {startMatch,advanceMatch,applyDecision,replayMatch,type SideInput,type MatchInput,MatchRuleError} from "../src/simulation/live";
import type {PlayerPosition} from "@prisma/client";
const roster=(prefix:string):SideInput=>{
  const players=Object.entries({GOALKEEPER:2,DEFENDER:6,MIDFIELDER:6,FORWARD:4}).flatMap(([position,count])=>Array.from({length:count},(_,i)=>({id:prefix+position+i,name:prefix+position+i,position:position as PlayerPosition,attack:70,creativity:70,defense:70,fitness:100-i*4})));
  const lineup=Object.entries({GOALKEEPER:1,DEFENDER:4,MIDFIELDER:3,FORWARD:3}).flatMap(([pos,count])=>players.filter(p=>p.position===pos).slice(0,count).map(p=>p.id));
  return {players,lineup,formation:"4-3-3",style:"balanced"};
};
const input=(seed:number):MatchInput=>({home:roster("H"),away:roster("A"),seed});
test("motor por minuto: avanço contínuo e segmentado produzem os mesmos eventos",()=>{
  const a=advanceMatch(startMatch(input(115)),90);
  const b=startMatch(input(115));for(let t=1;t<=90;t++)advanceMatch(b,t);
  assert.deepEqual(a,b);assert.equal(a.home.possessionTicks+a.away.possessionTicks,90);
  assert.equal(a.events.filter(e=>e.kind==="HALFTIME").length,1);
  assert.equal(a.events.at(-1)?.kind,"END");
});
test("substituição e postura persistem e reprodução de decisões é determinística",()=>{
  const a=startMatch(input(483));advanceMatch(a,15,"home");
  const outgoing=a.home.active.find(id=>id.includes("DEFENDER"))!;
  const incoming=a.home.players.find(p=>p.position==="DEFENDER"&&!a.home.used.includes(p.id))!.id;
  applyDecision(a,"home",{style:"attack",substitution:{out:outgoing,in:incoming}});
  assert.throws(()=>applyDecision(a,"home",{substitution:{out:incoming,in:outgoing}}),MatchRuleError);
  advanceMatch(a,90,"home");
  assert.deepEqual(a,replayMatch(a.input,a.decisions,"home"));
  assert.equal(a.home.stats.find(p=>p.id===outgoing)?.minutes,15);
  assert.ok(a.home.stats.find(p=>p.id===incoming)!.minutes>0);
});
test("estatísticas, gols, autores, cartões e expulsões batem em múltiplos jogos",()=>{
  let reds=0,yellows=0,goals=0;
  for(let seed=1;seed<=120;seed++){
    const m=advanceMatch(startMatch(input(seed)),90);
    for(const side of ["home","away"] as const){
      const t=m[side];const events=m.events.filter(e=>e.side===side);
      assert.equal(t.goals,events.filter(e=>e.kind==="GOAL").length);
      assert.equal(t.goals,t.stats.reduce((n,p)=>n+p.goals,0));
      assert.ok(t.goals<=t.onTarget&&t.onTarget<=t.shots);
      assert.equal(t.shots,t.stats.reduce((n,p)=>n+p.shots,0));
      for(const p of t.stats.filter(p=>p.red))assert.ok(!t.active.includes(p.id));
      assert.ok(t.active.length>=7&&t.substitutions<=5);
      assert.ok(t.stats.every(p=>p.minutes>=0&&p.minutes<=90));
      reds+=events.filter(e=>e.kind==="RED").length;yellows+=events.filter(e=>e.kind==="YELLOW").length;goals+=t.goals;
    }
  }
  assert.ok(reds>0&&yellows>0&&goals>0);
});
