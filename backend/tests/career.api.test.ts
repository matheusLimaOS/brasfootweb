import assert from "node:assert/strict";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { simulateMatch } from "../src/simulation/engine";
import { replayMatch, type MatchInput, type DecisionRecord, type Side } from "../src/simulation/live";

const url = process.env.TEST_API_URL ?? "http://localhost:4000";
const prisma = new PrismaClient();
const request = (path: string, token?: string, body?: object) => fetch(url + path, {
  method: body === undefined ? "GET" : "POST",
  headers: { ...(token ? { Authorization: "Bearer " + token } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

test("liga completa: save isolado, autorização, concorrência, replay e campeão", { timeout: 90000 }, async () => {
  const created: string[] = [];
  try {
    const team = await prisma.team.findFirstOrThrow({ orderBy: { name: "asc" } });
    async function create(name: string) {
      const res = await request("/api/careers", undefined, { name, managerName: "Treinador teste", teamId: team.id });
      assert.equal(res.status, 201);
      const { data } = await res.json();
      created.push(data.career.id);
      return data;
    }
    assert.equal((await request("/api/careers", undefined, { name: "", managerName: "Teste", teamId: team.id })).status, 400);
    const first = await create("Carreira A"), second = await create("Carreira B");
    const path = "/api/careers/" + first.career.id;
    const otherPath = "/api/careers/" + second.career.id;
    assert.equal(first.career.nextRound, 1);
    assert.equal(first.career.fixtures.length, first.career.teams.length * (first.career.teams.length - 1));
    assert.notEqual(first.career.managedTeamId, second.career.managedTeamId);
    assert.notEqual(first.career.roster[0].id, second.career.roster[0].id);
    assert.equal((await request(path)).status, 401);
    assert.equal((await request(path, second.token)).status, 404);
    assert.equal((await request(path + "/advance", second.token, { expectedRound: 1 })).status, 404);
    assert.ok(!JSON.stringify(first.career).includes(first.token));
    assert.ok(!("accessTokenHash" in first.career));
    const advance = (expectedRound: number) => request(path + "/advance", first.token, { expectedRound });
    const race = await Promise.all([advance(1), advance(1)]);
    assert.deepEqual(race.map(r => r.status).sort(), [200,409]);
    const state = (await (await request(path, first.token)).json()).data;
    assert.equal(state.nextRound, 2);
    assert.equal(state.fixtures.filter((f: { homeGoals: number | null }) => f.homeGoals !== null).length, Math.floor(state.teams.length / 2));
    assert.equal((await advance(1)).status, 409);
    const fixture = await prisma.careerFixture.findFirstOrThrow({ where: { careerId: first.career.id, playedAt: { not: null } } });
    const snapshot = fixture.simulationInput as unknown as {liveInput:MatchInput;decisions:DecisionRecord[];managedSide:Side|null};
    const replay = replayMatch(snapshot.liveInput,snapshot.decisions,snapshot.managedSide??undefined);
    assert.equal(replay.home.goals, fixture.homeGoals);
    assert.equal(replay.away.goals, fixture.awayGoals);
    for (let round = 2; round <= state.totalRounds; round++) {
      const response = await advance(round);
      assert.equal(response.status, 200);
    }
    const ended = (await (await request(path, first.token)).json()).data;
    assert.equal(ended.finished, true);
    assert.equal(ended.champion.id, ended.standings[0].id);
    assert.ok(ended.fixtures.every((f: { homeGoals: number | null }) => f.homeGoals !== null));
    assert.ok(ended.standings.every((s: { played: number }) => s.played === 2 * (ended.teams.length - 1)));
    assert.equal((await advance(ended.nextRound)).status, 409);
    const other = (await (await request(otherPath, second.token)).json()).data;
    assert.equal(other.nextRound, 1);
    assert.ok(other.fixtures.every((f: { homeGoals: number | null }) => f.homeGoals === null));
  } finally {
    await prisma.career.deleteMany({ where: { id: { in: created } } });
    await prisma.$disconnect();
  }
});

test("táticas validadas no servidor e gravadas no snapshot da partida", async () => {
  const team = await prisma.team.findFirstOrThrow({ orderBy: { name: "asc" } });
  const response = await request("/api/careers", undefined, { name: "Táticas", managerName: "Teste", teamId: team.id });
  assert.equal(response.status, 201);
  const { data: { career, token } } = await response.json();
  try {
    const path = "/api/careers/" + career.id + "/advance";
    const roster = career.roster as { id: string; position: string }[];
    const lineup = Object.entries({ GOALKEEPER: 1, DEFENDER: 4, MIDFIELDER: 4, FORWARD: 2 })
      .flatMap(([position, count]) => roster.filter(p => p.position === position).slice(0, count).map(p => p.id));
    const tactics = { formation: "4-4-2", style: "attack", lineup };
    const advance = (t: object) => request(path, token, { expectedRound: 1, tactics: t });
    assert.equal((await advance({...tactics, lineup: Array(11).fill(lineup[0])})).status, 422);
    assert.equal((await advance({...tactics, lineup: ["other-career-player", ...lineup.slice(1)]})).status, 422);
    assert.equal((await advance({...tactics, formation: "3-5-2"})).status, 422);
    assert.equal((await advance({...tactics, style:"invalid"})).status, 400);
    assert.equal((await prisma.career.findUniqueOrThrow({where:{id:career.id}})).nextRound,1);
    assert.equal((await advance(tactics)).status,200);
    const fixture = await prisma.careerFixture.findFirstOrThrow({where:{careerId:career.id,round:1,OR:[{homeTeamId:career.managedTeamId},{awayTeamId:career.managedTeamId}]}});
    assert.equal(fixture.engineVersion,"5");
    const snapshot = fixture.simulationInput as unknown as Parameters<typeof simulateMatch>[0] & {homePlayers:{id:string}[];awayPlayers:{id:string}[]};
    const isHome = fixture.homeTeamId===career.managedTeamId;
    assert.equal(isHome?snapshot.homeFormation:snapshot.awayFormation,"4-4-2");
    assert.equal(isHome?snapshot.homeStyle:snapshot.awayStyle,"attack");
    assert.deepEqual(isHome?snapshot.homePlayers.map(p=>p.id):snapshot.awayPlayers.map(p=>p.id),lineup);
    const live = fixture.simulationInput as unknown as {liveInput:MatchInput;decisions:DecisionRecord[];managedSide:Side|null};
    const replay = replayMatch(live.liveInput,live.decisions,live.managedSide??undefined);
    assert.equal(replay.home.goals,fixture.homeGoals);
    assert.equal(replay.away.goals,fixture.awayGoals);
  } finally {
    await prisma.career.delete({where:{id:career.id}});
    await prisma.$disconnect();
  }
});

test("economia: compra e venda atômicas, propostas, isolamento, folha e bilheteria", {timeout:90000},async()=>{
  const team=await prisma.team.findFirstOrThrow({orderBy:{name:"asc"}});
  const created:string[]=[];
  async function create(name:string){
    const response=await request("/api/careers",undefined,{name,managerName:"Teste economia",teamId:team.id});
    assert.equal(response.status,201);
    const {data}=await response.json();created.push(data.career.id);return data;
  }
  try {
    const first=await create("Economia A"),other=await create("Economia B");
    const path="/api/careers/"+first.career.id;
    const state=async()=>(await (await request(path,first.token)).json()).data;
    const act=(body:object,token=first.token)=>request(path+"/market",token,body);
    const initial=first.career;
    assert.equal(initial.finance.balance,8_000_000);
    assert.equal(initial.finance.ledger.length,1);
    assert.equal(initial.finance.payroll,initial.roster.reduce((n:number,p:{salary:number})=>n+p.salary,0));
    const candidate=initial.market.find((p:{canRelease:boolean})=>p.canRelease);
    const foreign=other.career.market[0];
    assert.equal((await act({type:"buy",playerId:foreign.id,teamId:foreign.teamId})).status,404);
    assert.equal((await act({type:"buy",playerId:candidate.id,teamId:candidate.teamId},other.token)).status,404);
    assert.equal((await act({type:"buy",playerId:candidate.id,teamId:candidate.teamId,amount:1})).status,400);
    const purchase={type:"buy",playerId:candidate.id,teamId:candidate.teamId};
    const race=await Promise.all([act(purchase),act(purchase)]);
    assert.deepEqual(race.map(r=>r.status).sort(),[200,404]);
    let current=await state();
    assert.equal(current.finance.balance,initial.finance.balance-candidate.marketValue);
    assert.equal(current.finance.payroll,initial.finance.payroll+candidate.salary);
    assert.ok(current.roster.some((p:{id:string})=>p.id===candidate.id));
    assert.equal(await prisma.careerPlayer.count({where:{careerId:first.career.id}}),initial.market.length+initial.roster.length);
    // Announce, reject, announce again, accept exactly once.
    assert.equal((await act({type:"list",playerId:candidate.id})).status,200);
    current=await state();let offer=current.offers.find((o:{status:string;playerId:string})=>o.status==="PENDING"&&o.playerId===candidate.id);
    assert.ok(offer);
    assert.equal((await act({type:"reject",offerId:offer.id})).status,200);
    assert.equal((await act({type:"accept",offerId:offer.id})).status,409);
    assert.equal((await act({type:"list",playerId:candidate.id})).status,200);
    current=await state();offer=current.offers.find((o:{status:string;playerId:string})=>o.status==="PENDING"&&o.playerId===candidate.id);
    const existingBalance=current.finance.balance;
    const sale=await Promise.all([act({type:"accept",offerId:offer.id}),act({type:"accept",offerId:offer.id})]);
    assert.deepEqual(sale.map(r=>r.status).sort(),[200,409]);
    current=await state();assert.equal(current.finance.balance,existingBalance+offer.amount);
    assert.ok(!current.roster.some((p:{id:string})=>p.id===candidate.id));
    // Sell one goalie and reject selling the last positional minimum.
    const goalie=current.roster.find((p:{position:string;canRelease:boolean})=>p.position==="GOALKEEPER"&&p.canRelease);
    assert.equal((await act({type:"list",playerId:goalie.id})).status,200);
    current=await state();offer=current.offers.find((o:{status:string;playerId:string})=>o.status==="PENDING"&&o.playerId===goalie.id);
    assert.equal((await act({type:"accept",offerId:offer.id})).status,200);
    current=await state();const lastGoalie=current.roster.find((p:{position:string})=>p.position==="GOALKEEPER");
    assert.equal(lastGoalie.canRelease,false);
    assert.equal((await act({type:"list",playerId:lastGoalie.id})).status,422);
    // Force a normal insufficient-balance scenario through legitimate purchases.
    for(let i=0;i<15;i++){
      current=await state();const available=current.market.filter((p:{canRelease:boolean})=>p.canRelease).sort((a:{marketValue:number},b:{marketValue:number})=>b.marketValue-a.marketValue);
      const expensive=available[0];
      if(current.finance.balance<expensive.marketValue){
        assert.equal((await act({type:"buy",playerId:expensive.id,teamId:expensive.teamId})).status,422);break;
      }
      assert.equal((await act({type:"buy",playerId:expensive.id,teamId:expensive.teamId})).status,200);
      assert.ok(i<14,"should exhaust budget");
    }
    current=await state();
    const before=current.finance.balance,wage=current.finance.payroll;
    const round=await request(path+"/advance",first.token,{expectedRound:1});
    assert.equal(round.status,200);
    current=await state();
    const roundEntries=current.finance.ledger.filter((e:{kind:string;round:number})=>e.round===1&&["WAGES","PRIZE","GATE"].includes(e.kind));
    assert.equal(roundEntries.filter((e:{kind:string})=>e.kind==="WAGES").length,1);
    assert.equal(roundEntries.find((e:{kind:string})=>e.kind==="WAGES").amount,-wage);
    assert.equal(current.finance.balance,before+roundEntries.reduce((n:number,e:{amount:number})=>n+e.amount,0));
    assert.equal((await request(path+"/advance",first.token,{expectedRound:1})).status,409);
    assert.equal((await state()).finance.balance,current.finance.balance);
    const all=await prisma.careerTeam.findMany({where:{careerId:first.career.id},include:{ledger:true}});
    for(const c of all)assert.equal(c.balance,c.ledger.reduce((n,e)=>n+e.amount,0));
    const entries=all.flatMap(c=>c.ledger);
    assert.equal(entries.filter(e=>["PURCHASE","SALE"].includes(e.kind)).reduce((n,e)=>n+e.amount,0),0);
    const isolated=(await (await request("/api/careers/"+other.career.id,other.token)).json()).data;
    assert.equal(isolated.finance.balance,8_000_000);
    assert.equal(isolated.finance.ledger.length,1);
    assert.equal(isolated.nextRound,1);
  } finally {
    await prisma.career.deleteMany({where:{id:{in:created}}});
    await prisma.$disconnect();
  }
});

test("treinamento persistente, condição, lesão, evolução uma vez por rodada e envelhecimento", {timeout:90000},async()=>{
  const team=await prisma.team.findFirstOrThrow({orderBy:{name:"asc"}});
  const response=await request("/api/careers",undefined,{name:"Desenvolvimento",managerName:"Teste",teamId:team.id});
  assert.equal(response.status,201);const {data:{career,token}}=await response.json();
  const path="/api/careers/"+career.id;
  const get=async()=>(await (await request(path,token)).json()).data;
  try{
    assert.equal(career.trainingPlan,"BALANCED");assert.equal(career.developmentReports.length,0);
    assert.ok(career.roster.every((p:{fitness:number;potential:number})=>p.fitness===100&&p.potential>=1));
    const plan={expectedRound:1,plan:"ATTACK"};
    assert.equal((await request(path+"/training","X".repeat(43),plan)).status,404);
    assert.equal((await request(path+"/training",token,{...plan,plan:"invalid"})).status,400);
    assert.equal((await request(path+"/training",token,plan)).status,200);
    assert.equal((await request(path+"/training",token,plan)).status,200);
    let view=await get();assert.equal(view.trainingPlan,"ATTACK");assert.equal(view.developmentReports.length,0);
    const injured=career.roster.find((p:{position:string})=>p.position==="GOALKEEPER");
    const young=career.roster.find((p:{position:string})=>p.position==="FORWARD");
    await prisma.careerPlayer.update({where:{id:injured.id},data:{injuryRounds:1,fitness:50}});
    await prisma.careerPlayer.update({where:{id:young.id},data:{age:20,developmentXp:90,potential:99,attack:70}});
    const invalidLineup=Object.entries({GOALKEEPER:1,DEFENDER:4,MIDFIELDER:3,FORWARD:3}).flatMap(([pos,count])=>career.roster.filter((p:{position:string})=>p.position===pos).slice(0,count).map((p:{id:string})=>p.id));
    assert.ok(invalidLineup.includes(injured.id));
    assert.equal((await request(path+"/advance",token,{expectedRound:1,tactics:{formation:"4-3-3",style:"balanced",lineup:invalidLineup}})).status,422);
    assert.equal((await get()).nextRound,1);
    const race=await Promise.all([request(path+"/advance",token,{expectedRound:1}),request(path+"/advance",token,{expectedRound:1})]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
    view=await get();assert.equal(view.nextRound,2);assert.equal(view.developmentReports.length,view.roster.length);
    const rec=view.developmentReports.find((r:{playerId:string})=>r.playerId===injured.id);
    assert.equal(rec.played,false);assert.equal(rec.injuryBefore,1);assert.equal(rec.injuryAfter,0);
    assert.equal(view.roster.find((p:{id:string})=>p.id===young.id).attack,71);
    assert.ok(view.roster.some((p:{fitness:number})=>p.fitness<100));
    assert.equal((await request(path+"/training",token,plan)).status,409);
    assert.equal((await request(path+"/training",token,{expectedRound:2,plan:"REST"})).status,200);
    const ages=new Map<string,number>(view.roster.map((p:{id:string;age:number})=>[p.id,p.age]));
    const veteran=view.roster[0];await prisma.careerPlayer.update({where:{id:veteran.id},data:{age:35}});ages.set(veteran.id,35);
    for(let r=2;r<=career.totalRounds;r++)assert.equal((await request(path+"/advance",token,{expectedRound:r})).status,200);
    view=await get();assert.equal(view.finished,true);assert.equal(view.trainingPlan,"REST");
    assert.ok(view.roster.every((p:{id:string;age:number})=>p.age===ages.get(p.id)!+1));
    assert.equal(view.roster.find((p:{id:string})=>p.id===veteran.id).retirementPlanned,true);
    assert.equal(await prisma.developmentReport.count({where:{careerId:career.id}}),(career.roster.length+career.market.length)*career.totalRounds);
    assert.equal((await request(path+"/training",token,{expectedRound:career.totalRounds+1,plan:"REST"})).status,409);
  }finally{await prisma.career.delete({where:{id:career.id}});await prisma.$disconnect();}
});


test("partida acompanhada: persistência, autorização, decisões, concorrência e fechamento atômico", {timeout:90000},async()=>{
  const team=await prisma.team.findFirstOrThrow({orderBy:{name:"asc"}});
  const response=await request("/api/careers",undefined,{name:"Partida ao vivo",managerName:"Teste",teamId:team.id});
  assert.equal(response.status,201);const {data:{career,token}}=await response.json();
  const path="/api/careers/"+career.id;
  const get=async()=>(await (await request(path,token)).json()).data;
  const start=()=>request(path+"/live/start",token,{expectedRound:1});
  const step=(rev:number,minutes:number,decision?:object)=>request(path+"/live/step",token,{expectedRound:1,expectedRevision:rev,minutes,decision});
  try{
    assert.equal((await request(path+"/live/start","X".repeat(43),{expectedRound:1})).status,404);
    const races=await Promise.all([start(),start()]);assert.deepEqual(races.map(r=>r.status).sort(),[200,409]);
    let view=await get(),live=view.liveMatch;
    assert.equal(live.match.minute,0);assert.equal(view.nextRound,1);assert.equal(view.finance.ledger.length,1);
    assert.ok(!("seed" in live.match));assert.ok(!("input" in live.match));
    assert.equal((await request(path+"/advance",token,{expectedRound:1})).status,409);
    assert.equal((await request(path+"/training",token,{expectedRound:1,plan:"REST"})).status,409);
    assert.equal((await request(path+"/market",token,{type:"list",playerId:career.roster[0].id})).status,409);
    assert.equal((await step(0,0,{substitution:{out:"foreign",in:"invalid"}})).status,422);
    const race=await Promise.all([step(0,15),step(0,15)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
    view=await get();live=view.liveMatch;assert.equal(live.match.minute,15);assert.equal(live.match.revision,1);
    const side=live.match[live.managedSide];
    const outgoing=side.players.find((p:any)=>side.active.includes(p.id)&&!side.stats.find((q:any)=>q.id===p.id).red&&side.players.some((q:any)=>q.position===p.position&&!side.used.includes(q.id)));
    const incoming=side.players.find((p:any)=>p.position===outgoing.position&&!side.used.includes(p.id));
    assert.equal((await step(1,0,{style:"attack",substitution:{out:outgoing.id,in:incoming.id}})).status,200);
    view=await get();live=view.liveMatch;const changed=live.match[live.managedSide];
    assert.equal(changed.style,"attack");assert.equal(changed.substitutions,1);assert.ok(changed.active.includes(incoming.id));assert.ok(!changed.active.includes(outgoing.id));
    assert.equal((await step(2,0,{substitution:{out:incoming.id,in:outgoing.id}})).status,422);
    assert.equal((await step(2,45)).status,200);view=await get();assert.equal(view.liveMatch.match.minute,45);
    const finish=await Promise.all([step(3,45),step(3,45)]);assert.deepEqual(finish.map(r=>r.status).sort(),[200,409]);
    view=await get();assert.equal(view.nextRound,2);assert.equal(view.liveMatch,null);
    const fixture=await prisma.careerFixture.findUniqueOrThrow({where:{id:live.fixtureId}});
    assert.equal(fixture.engineVersion,"5");const snap=fixture.simulationInput as unknown as {liveInput:MatchInput;decisions:DecisionRecord[];managedSide:Side};
    const replay=replayMatch(snap.liveInput,snap.decisions,snap.managedSide);
    const report=(await (await request(path+"/fixtures/"+fixture.id+"/report",token)).json()).data;
    assert.equal(report.minute,90);assert.deepEqual(report.events,replay.events);
    assert.equal(report.home.goals,fixture.homeGoals);assert.equal(report.away.goals,fixture.awayGoals);
    assert.equal(report[live.managedSide].stats.find((p:any)=>p.id===outgoing.id).minutes,15);
    assert.ok(report[live.managedSide].stats.find((p:any)=>p.id===incoming.id).minutes>0);
    assert.equal((await request(path+"/fixtures/"+fixture.id+"/report","X".repeat(43))).status,404);
    assert.equal(view.finance.ledger.filter((e:any)=>e.kind==="WAGES"&&e.round===1).length,1);
    assert.equal(view.developmentReports.filter((p:any)=>p.playerId===incoming.id&&p.played).length,1);
    assert.equal(await prisma.careerFixture.count({where:{careerId:career.id,round:1,playedAt:{not:null}}}),Math.floor(view.teams.length/2));
  }finally{await prisma.career.delete({where:{id:career.id}});await prisma.$disconnect();}
});


test("liga e copa independentes, ranking real, punições, byes e campeão", {timeout:90000},async()=>{
 const team=await prisma.team.findFirstOrThrow({orderBy:{name:"asc"}});
 const res=await request("/api/careers",undefined,{name:"Copa",managerName:"Teste",teamId:team.id,cupEnabled:true,leagueSize:6});
 assert.equal(res.status,201);const {data:{career,token}}=await res.json();
 const path="/api/careers/"+career.id,advance=(round:number,tactics?:object)=>request(path+"/advance",token,{expectedRound:round,tactics});
 const get=async()=>(await (await request(path,token)).json()).data;
 try{
  assert.equal(career.teams.length,6);assert.equal(career.leagueRounds,10);assert.equal(career.totalRounds,13);
  const goalie=career.roster.find((p:any)=>p.position==="GOALKEEPER");
  await prisma.careerPlayer.update({where:{id:goalie.id},data:{suspensionMatches:1}});
  let view=await get();assert.equal(view.roster.find((p:any)=>p.id===goalie.id).suspended,true);
  const bannedLineup=Object.entries({GOALKEEPER:1,DEFENDER:4,MIDFIELDER:3,FORWARD:3}).flatMap(([p,n])=>career.roster.filter((x:any)=>x.position===p).slice(0,n).map((x:any)=>x.id));
  assert.equal((await advance(1,{formation:"4-3-3",style:"balanced",lineup:bannedLineup})).status,422);
  assert.equal((await advance(1)).status,200);
  view=await get();assert.equal(view.roster.find((p:any)=>p.id===goalie.id).suspensionMatches,0);
  assert.ok(!view.rankings.some((p:any)=>p.playerId===goalie.id));
  for(let r=2;r<=10;r++)assert.equal((await advance(r)).status,200);
  view=await get();assert.equal(view.leagueFinished,true);assert.equal(view.finished,false);assert.ok(view.champion);
  const table=JSON.stringify(view.standings);
  assert.equal(view.fixtures.filter((f:any)=>f.competition==="CUP").length,2);
  const leagueGoals=view.fixtures.filter((f:any)=>f.competition==="LEAGUE").reduce((n:number,f:any)=>n+f.homeGoals+f.awayGoals,0);
  assert.equal(view.rankings.reduce((n:number,p:any)=>n+p.goals,0),leagueGoals);
  // A ban stays queued on a bye, even if the club's players train and receive salaries.
  const byes=view.standings.slice(0,2).map((p:any)=>p.id);
  const byePlayer=await prisma.careerPlayer.findFirstOrThrow({where:{careerId:career.id,teamId:byes[0],position:"GOALKEEPER"}});
  await prisma.careerPlayer.update({where:{id:byePlayer.id},data:{suspensionMatches:1}});
  async function cupRound(round:number){
    const state=await get(),mine=state.fixtures.find((f:any)=>f.round===round&&(f.homeTeamId===state.managedTeamId||f.awayTeamId===state.managedTeamId));
    if(!mine){assert.equal((await advance(round)).status,200);return;}
    assert.equal((await request(path+"/live/start",token,{expectedRound:round})).status,200);
    assert.equal((await request(path+"/live/step",token,{expectedRound:round,expectedRevision:0,minutes:45})).status,200);
    assert.equal((await request(path+"/live/step",token,{expectedRound:round,expectedRevision:1,minutes:45})).status,200);
    const after=await get();assert.ok(after.fixtures.find((f:any)=>f.id===mine.id).winnerTeamId);
  }
  await cupRound(11);
  assert.equal((await prisma.careerPlayer.findUniqueOrThrow({where:{id:byePlayer.id}})).suspensionMatches,1);
  view=await get();assert.equal(view.fixtures.filter((f:any)=>f.competition==="CUP"&&f.round===12).length,2);
  await cupRound(12);
  const race=await Promise.all([advance(13),advance(13)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  view=await get();assert.equal(view.finished,true);assert.ok(view.cupChampion);assert.equal(JSON.stringify(view.standings),table);
  const fixtures=view.fixtures.filter((f:any)=>f.competition==="CUP");assert.equal(fixtures.length,5);assert.ok(fixtures.every((f:any)=>f.winnerTeamId));
  for(const f of fixtures.filter((f:any)=>f.homeGoals===f.awayGoals))assert.notEqual(f.homePenalties,f.awayPenalties);
  const goals=view.fixtures.reduce((n:number,f:any)=>n+f.homeGoals+f.awayGoals,0);assert.equal(view.rankings.reduce((n:number,p:any)=>n+p.goals,0),goals);
  assert.equal(await prisma.financeEntry.count({where:{careerId:career.id,description:"Prêmio · título da liga"}}),1);
  assert.equal(await prisma.financeEntry.count({where:{careerId:career.id,description:"Prêmio · título da copa"}}),1);
 }finally{await prisma.career.delete({where:{id:career.id}});await prisma.$disconnect();}
});

test("carreira contínua: transição atômica, renovação, aposentadoria, base e histórico", {timeout:90000},async()=>{
  const team=await prisma.team.findFirstOrThrow();
  const created=(await (await request("/api/careers",undefined,{name:"Sprint 8",managerName:"Teste",teamId:team.id,leagueSize:6,cupEnabled:true})).json()).data;
  const {token}=created, id=created.career.id,path="/api/careers/"+id;
  const post=(suffix:string,body:object)=>request(path+suffix,token,body);
  try{
    assert.equal((await post("/season/next",{expectedSeason:1})).status,409);
    const [renew,expired,retire]=created.career.roster.filter((p:any)=>p.age<33).slice(0,3);
    await prisma.careerPlayer.updateMany({where:{id:{in:[renew.id,expired.id]}},data:{contractUntil:1}});
    await prisma.careerPlayer.update({where:{id:retire.id},data:{age:35}});
    for(let r=1;r<=created.career.totalRounds;r++)assert.equal((await post("/advance",{expectedSeason:1,expectedRound:r})).status,200);
    const finished=(await (await request(path,token)).json()).data;
    assert.equal(finished.finished,true);
    const before=finished.roster.find((p:any)=>p.id===renew.id);
    const quote=before.renewal;
    assert.ok(quote);
    const renewed=await post("/contracts/renew",{expectedSeason:1,playerId:renew.id});
    assert.equal(renewed.status,200);
    assert.equal((await post("/contracts/renew",{expectedSeason:1,playerId:renew.id})).status,422);
    const race=await Promise.all([post("/season/next",{expectedSeason:1}),post("/season/next",{expectedSeason:1})]);
    assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
    const state=(await race.find(r=>r.ok)!.json()).data;
    assert.equal(state.season,2);assert.equal(state.nextRound,1);
    assert.equal(state.history.length,1);assert.equal(state.history[0].summary.champion.id,finished.champion.id);
    assert.equal(state.history[0].summary.cupChampion.id,finished.cupChampion.id);
    assert.equal(state.finance.balance,finished.finance.balance-quote.fee);
    assert.ok(state.fixtures.every((f:any)=>f.homeGoals===null));
    assert.ok(state.standings.every((s:any)=>s.played===0));
    assert.ok(state.roster.some((p:any)=>p.joinedSeason===2));
    assert.ok(!state.roster.some((p:any)=>p.id===expired.id||p.id===retire.id));
    assert.equal(state.roster.find((p:any)=>p.id===renew.id).age,before.age);
    assert.equal(state.roster.find((p:any)=>p.id===renew.id).contractUntil,quote.contractUntil);
    assert.equal((await prisma.careerPlayer.findUniqueOrThrow({where:{id:expired.id}})).departureReason,"EXPIRED");
    assert.equal((await prisma.careerPlayer.findUniqueOrThrow({where:{id:retire.id}})).departureReason,"RETIRED");
    const archive=(await (await request(path+"/seasons/1",token)).json()).data;
    assert.equal(archive.fixtures.length,finished.fixtures.length);
    assert.equal((await request(path+"/fixtures/"+archive.fixtures[0].id+"/report",token)).status,200);
    assert.equal((await post("/advance",{expectedRound:1})).status,409);
    assert.equal((await post("/training",{expectedSeason:1,expectedRound:1,plan:"REST"})).status,409);
    assert.equal((await post("/market",{expectedSeason:1,type:"list",playerId:renew.id})).status,409);
    assert.equal((await post("/advance",{expectedSeason:2,expectedRound:1})).status,200);
    for(let r=2;r<=state.totalRounds;r++)assert.equal((await post("/advance",{expectedSeason:2,expectedRound:r})).status,200);
    assert.equal((await post("/season/next",{expectedSeason:2})).status,200);
    const third=(await (await request(path,token)).json()).data;
    assert.equal(third.season,3);assert.equal(third.history.length,2);
  }finally{await prisma.career.deleteMany({where:{id}});await prisma.$disconnect();}
});
