import assert from "node:assert/strict";
import { test } from "node:test";
import { availableLineup, developPlayer, developSquad, effectivePlayer, initialPotential } from "../src/modules/careers/development";
import { FORMATION, squadRatings, type SquadPlayer } from "../src/simulation/engine";

const athlete=(overrides:Partial<Parameters<typeof developPlayer>[0]>={})=>({
  id:"test",name:"Atleta",position:"MIDFIELDER" as const,age:20,fitness:80,potential:95,developmentXp:80,injuryRounds:0,retirementPlanned:false,
  attack:80,creativity:80,defense:80,...overrides,
});
test("condição física reduz atributos efetivos sem alterar base; atletas lesionados ficam fora",()=>{
  const p=athlete({fitness:50});assert.equal(effectivePlayer(p).attack,66);assert.equal(p.attack,80);
  const squad=Object.entries(FORMATION).flatMap(([position,count])=>Array.from({length:count},(_,i)=>athlete({id:position+i,position:position as SquadPlayer["position"]})));
  const full=availableLineup(squad);assert.equal(full?.length,11);
  const fit=squad.map(p=>({...p,fitness:100}));
  assert.ok(squadRatings(availableLineup(fit)!).offense>squadRatings(full!).offense);
  squad[0].injuryRounds=1;assert.equal(availableLineup(squad),null);
});
test("recuperação e treino especializado; potencial e regressão respeitam limites",()=>{
  const p=athlete();
  const rest=developPlayer(p,"REST",true,false,"key");
  const intense=developPlayer(p,"ATTACK",true,false,"key");
  assert.ok(rest.fitness>intense.fitness);assert.equal(intense.attack,81);assert.equal(intense.creativity,80);
  assert.equal(developPlayer(athlete({potential:80}),"ATTACK",true,false,"key").attack,80);
  const veteran=developPlayer(athlete({age:35}),"BALANCED",true,true,"key");
  assert.equal(veteran.age,36);assert.equal(veteran.retirementPlanned,true);
  assert.equal(veteran.attack+veteran.creativity+veteran.defense,239);
  assert.equal(initialPotential({age:18,attack:98,creativity:90,defense:80}),99);
  const recovering=developPlayer(athlete({injuryRounds:2,fitness:50}),"ATTACK",false,false,"key");
  assert.equal(recovering.injuryRounds,1);assert.equal(recovering.fitness,74);assert.equal(recovering.developmentXp,80);
});
test("risco de lesão determinístico e mínimo de atletas saudáveis protegido",()=>{
  let key="";
  for(let i=0;i<10000;i++)if(developPlayer(athlete({fitness:40}),"ATTACK",true,false,String(i)+":test").proposedInjury){key=String(i);break;}
  assert.ok(key);
  const core=Object.entries(FORMATION).flatMap(([position,count])=>Array.from({length:count},(_,i)=>athlete({id:position+i,position:position as SquadPlayer["position"],fitness:40})));
  core[5]=athlete({fitness:40,id:"test"}); // first midfielder
  const starters=new Set(core.map(p=>p.id));
  const protectedResult=developSquad(core,"ATTACK",starters,false,key);
  assert.ok(protectedResult.every(x=>x.next.injuryRounds===0));
  const extra=athlete({id:"reserve",fitness:100});
  const result=developSquad([...core,extra],"ATTACK",starters,false,key);
  assert.ok(result.find(x=>x.p.id==="test")!.next.injuryRounds>0);
  assert.deepEqual(result,developSquad([...core,extra],"ATTACK",starters,false,key));
});
