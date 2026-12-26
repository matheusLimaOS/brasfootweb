import {test} from "node:test";
import assert from "node:assert/strict";
import {blockedSuspensions,cupRounds,cupStage,cupResult,nextDiscipline} from "../src/modules/careers/competitions";
import {FORMATION} from "../src/simulation/engine";
import type {PlayerPosition} from "@prisma/client";
test("copa elimina todos menos um, inclusive ligas com número não potência de dois",()=>{
 for(let n=2;n<=40;n++){
  const ids=Array.from({length:n},(_,i)=>String(i));let remaining=ids,played=0;
  for(let r=1;r<=cupRounds(n);r++){
   const stage=cupStage(remaining,r),participants=stage.fixtures.flatMap(f=>[f.homeTeamId,f.awayTeamId]);
   assert.equal(new Set([...participants,...stage.byes]).size,remaining.length);
   assert.equal(participants.length+stage.byes.length,remaining.length);
   const qualified=new Set([...stage.byes,...stage.fixtures.map(f=>f.homeTeamId)]);
   remaining=ids.filter(id=>qualified.has(id));played+=stage.fixtures.length;
  }
  assert.equal(remaining.length,1);assert.equal(played,n-1);
 }
});
test("pênaltis determinísticos, não alteram gols regulamentares e sempre definem vencedor",()=>{
 for(let seed=1;seed<200;seed++){
  const result=cupResult("h","a",1,1,seed);
  assert.notEqual(result.homePenalties,result.awayPenalties);
  assert.equal(result.winnerTeamId,result.homePenalties!>result.awayPenalties!?"h":"a");
  assert.deepEqual(result,cupResult("h","a",1,1,seed));
 }
 assert.deepEqual(cupResult("h","a",2,1,1),{winnerTeamId:"h",homePenalties:null,awayPenalties:null});
});
test("suspensão por cartões, cumpre um jogo e adia punição quando necessário",()=>{
 assert.deepEqual(nextDiscipline(2,0,false,{yellow:1,red:false}),{disciplineYellows:0,suspensionMatches:1});
 assert.deepEqual(nextDiscipline(0,0,false,{yellow:0,red:true}),{disciplineYellows:0,suspensionMatches:1});
 assert.deepEqual(nextDiscipline(2,1,true),{disciplineYellows:2,suspensionMatches:0});
 const roster=Object.entries(FORMATION).flatMap(([position,n])=>Array.from({length:n+1},(_,i)=>({id:position+i,position:position as PlayerPosition,injuryRounds:0,suspensionMatches:1})));
 const blocked=blockedSuspensions(roster);assert.equal(blocked.size,4);
 for(const [pos,n] of Object.entries(FORMATION))assert.equal(roster.filter(p=>p.position===pos&&!blocked.has(p.id)).length,n);
 roster[0].injuryRounds=1;assert.equal(blockedSuspensions(roster).size,4);
});
