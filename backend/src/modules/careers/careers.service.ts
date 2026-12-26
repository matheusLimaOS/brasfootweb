import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Prisma, type Career, type TrainingPlan } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { validateLineup, type Formation, type PlayingStyle } from "../../simulation/engine";
import { selectLineup } from "../../simulation/lineup";
import { randomUint32, uint32ToSignedInt32 } from "../../simulation/rng";
import { offseason, renewalQuote, renewPlayer } from "./seasons";
import { calculateStandings, generateSchedule } from "./league";
import { applyDiscipline, blockedSuspensions, cupRounds, cupStage, cupResult, seasonRankings } from "./competitions";
import { applyDevelopment, availableLineup, effectivePlayer, initialPotential } from "./development";
import { book, canRelease, gateRevenue, generateOffer, initializeLedger, MAX_ROSTER, payroll, playerEconomy, type Club } from "./economy";

import { advanceMatch, applyDecision, startMatch, publicMatch, LIVE_ENGINE_VERSION, MatchRuleError, type MatchState, type Side, type SideInput, type Decision } from "../../simulation/live";

type Tactics = { formation: Formation; style: PlayingStyle; lineup: string[] };
type LiveSession = { fixtureId:string; round:number; managedSide:Side; state:MatchState };
const liveSession=(career:Career)=>career.liveMatch as unknown as LiveSession|null;
const publicSession=(session:LiveSession|null)=>session?{fixtureId:session.fixtureId,round:session.round,managedSide:session.managedSide,match:publicMatch(session.state)}:null;
const json=(value:unknown)=>value as Prisma.InputJsonValue;
function assertNotLive(career:Career){if(career.liveMatch)throw new CareerError(409,"Conclua a partida em andamento primeiro.");}

export class CareerError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function viewCareer(tx: Prisma.TransactionClient, career: Career) {
  const teams = await tx.careerTeam.findMany({ where:{careerId:career.id},orderBy:{shortName:"asc"},include:{players:{where:{departedSeason:null},orderBy:[{position:"asc"},{name:"asc"},{id:"asc"}]}} });
  const managed = teams.find(team => team.sourceTeamId === career.managedSourceId);
  if (!managed) throw new Error("Clube treinado ausente.");
  const playerView = ({id,teamId,name,position,attack,creativity,defense,age,marketValue,salary,contractUntil,listed,fitness,potential,developmentXp,injuryRounds,retirementPlanned,disciplineYellows,suspensionMatches,joinedSeason}: Club["players"][number]) => ({id,teamId,name,position,attack,creativity,defense,age,marketValue,salary,contractUntil,listed,fitness,potential,developmentXp,injuryRounds,retirementPlanned,disciplineYellows,suspensionMatches,joinedSeason});
  const viewRoster=(club:Club)=>{const blocked=blockedSuspensions(club.players);return club.players.map(p=>({...playerView(p),canRelease:canRelease(club,p.id),renewal:renewalQuote(p,career.season),suspended:blocked.has(p.id)}));};
  const roster=viewRoster(managed);
  const market=teams.filter(t=>t.id!==managed.id).flatMap(viewRoster);
  const [fixtures, ledger, offers, developmentReports, rankings, history, rosterEvents] = await Promise.all([
    tx.careerFixture.findMany({
      where: { careerId: career.id, season:career.season }, orderBy: [{ round: "asc" }, { id: "asc" }],
      select: { id: true, round: true, homeTeamId: true, awayTeamId: true, homeGoals: true, awayGoals: true, engineVersion:true,competition:true,winnerTeamId:true,homePenalties:true,awayPenalties:true },
    }),
    tx.financeEntry.findMany({where:{careerId:career.id,teamId:managed.id},orderBy:[{createdAt:"desc"},{id:"desc"}],select:{id:true,season:true,round:true,kind:true,amount:true,description:true,createdAt:true}}),
    tx.transferOffer.findMany({where:{careerId:career.id},orderBy:[{createdAt:"desc"},{id:"desc"}],select:{id:true,playerId:true,playerName:true,buyerTeamId:true,amount:true,season:true,round:true,status:true}}),
    tx.developmentReport.findMany({where:{careerId:career.id,teamId:managed.id,season:career.season},orderBy:[{season:"desc"},{round:"desc"},{playerName:"asc"}],take:180}),
    seasonRankings(tx,career.id,career.season),
    tx.careerSeason.findMany({where:{careerId:career.id},orderBy:{season:"desc"}}),
    tx.careerRosterEvent.findMany({where:{careerId:career.id,teamId:managed.id},orderBy:[{season:"desc"},{createdAt:"desc"},{id:"desc"}],take:200}),
  ]);
  const standings = calculateStandings(teams.map(({ id, name, shortName }) => ({ id, name, shortName })), fixtures.filter(f=>f.competition==="LEAGUE"));
  const finished = career.nextRound > career.totalRounds;
  const leagueFinished=career.nextRound>career.leagueRounds;
  const cupWinner=fixtures.find(f=>f.competition==="CUP"&&f.round===career.totalRounds)?.winnerTeamId;
  const cupChampion=teams.find(t=>t.id===cupWinner);
  return {
    id: career.id, name: career.name, managerName: career.managerName,
    season: career.season, nextRound: career.nextRound, totalRounds: career.totalRounds, leagueRounds:career.leagueRounds, cupEnabled:career.cupEnabled, leagueFinished, cupChampion:cupChampion?{id:cupChampion.id,name:cupChampion.name,shortName:cupChampion.shortName}:null, rankings,
    history, rosterEvents, finished, updatedAt: career.updatedAt, managedTeamId: managed.id,
    teams: teams.map(({ id, name, shortName }) => ({ id, name, shortName })),
    standings, roster, fixtures, market, offers, trainingPlan:managed.trainingPlan, developmentReports, liveMatch:publicSession(liveSession(career)),
    finance:{balance:managed.balance,payroll:payroll(managed),ledger,
      income:ledger.filter(e=>e.kind!=="OPENING"&&e.amount>0).reduce((n,e)=>n+e.amount,0),
      expenses:-ledger.filter(e=>e.amount<0).reduce((n,e)=>n+e.amount,0)},
    champion: leagueFinished ? standings[0] : null,
  };
}

export async function createCareer(input: { name: string; managerName: string; teamId: string; cupEnabled?:boolean; leagueSize?:number }) {
  const token = randomBytes(32).toString("base64url");
  return prisma.$transaction(async tx => {
    let templates = await tx.team.findMany({
      orderBy: { shortName: "asc" }, include: { players: { orderBy: { id: "asc" } } },
    });
    if (!templates.some(team => team.id === input.teamId)) {
      throw new CareerError(404, "Clube não encontrado.");
    }
    if(input.leagueSize){
      if(templates.length<input.leagueSize)throw new CareerError(422,"Não há clubes suficientes para esse formato.");
      const managed=templates.find(t=>t.id===input.teamId)!;
      // Compact league always contains the selected club. Expanded league includes all twelve seeded clubs.
      templates=[...templates.filter(t=>t.id!==managed.id).slice(0,input.leagueSize-1),managed].sort((a,b)=>a.shortName.localeCompare(b.shortName));
    }
    if (templates.length < 2 || templates.length > 40) {
      throw new CareerError(422, "A liga precisa de 2 a 40 clubes.");
    }
    const invalid = templates.find(team => !selectLineup(team.players));
    if (invalid) throw new CareerError(422, `Elenco incompleto em ${invalid.name}.`);
    const clubIds = templates.map(() => randomUUID());
    const fixtures = generateSchedule(clubIds);
    const leagueRounds = Math.max(...fixtures.map(f => f.round));
    const cupEnabled=input.cupEnabled??false;
    const totalRounds=leagueRounds+(cupEnabled?cupRounds(clubIds.length):0);
    const career = await tx.career.create({
      data: {
        name: input.name, managerName: input.managerName,
        managedSourceId: input.teamId, accessTokenHash: hashToken(token), totalRounds,leagueRounds,cupEnabled,
      },
    });
    await tx.careerTeam.createMany({
      data: templates.map((team, i) => ({
        id: clubIds[i], careerId: career.id, sourceTeamId: team.id,
        name: team.name, shortName: team.shortName,
      })),
    });
    await tx.careerPlayer.createMany({
      data: templates.flatMap((team, i) => team.players.map(player => ({
        careerId: career.id, teamId: clubIds[i], sourcePlayerId: player.id,
        name: player.name, position: player.position, attack: player.attack,
        creativity: player.creativity, defense: player.defense, ...playerEconomy(player,career.season), potential:initialPotential({...player,age:playerEconomy(player,career.season).age}),
      }))),
    });
    await initializeLedger(tx,career,clubIds);
    await tx.careerFixture.createMany({
      data: fixtures.map(f => ({ ...f, careerId: career.id, season:career.season })),
    });
    return { career: await viewCareer(tx, career), token };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
}

async function authorizedCareer(tx: Prisma.TransactionClient, id: string, token: string) {
  const career = await tx.career.findFirst({ where: { id, accessTokenHash: hashToken(token) } });
  if (!career) throw new CareerError(404, "Carreira não encontrada ou chave inválida.");
  return career;
}

export async function getCareer(id: string, token: string) {
  return prisma.$transaction(async tx => viewCareer(tx, await authorizedCareer(tx, id, token)),
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
}

async function lockCareer(tx:Prisma.TransactionClient,id:string,token:string){
  const locked=await tx.career.updateMany({where:{id,accessTokenHash:hashToken(token)},data:{updatedAt:new Date()}});
  if(locked.count!==1)throw new CareerError(404,"Carreira não encontrada ou chave inválida.");
  return authorizedCareer(tx,id,token);
}
function sideInput(club:Club,tactics?:Tactics):SideInput{
  const blocked=blockedSuspensions(club.players);
  const available=club.players.filter(p=>p.injuryRounds===0&&!blocked.has(p.id)).sort((a,b)=>a.id.localeCompare(b.id));
  const players=available.map(p=>({...effectivePlayer(p),fitness:p.fitness}));
  const lineup=tactics?.lineup??availableLineup(available)?.map(p=>p.id);
  if(!lineup||new Set(lineup).size!==11||lineup.some(id=>!players.some(p=>p.id===id)))throw new CareerError(422,"Escolha 11 jogadores distintos e disponíveis.");
  try{validateLineup(lineup.map(id=>players.find(p=>p.id===id)!),tactics?.formation);}catch{throw new CareerError(422,"Escalação incompatível com a formação.");}
  return {players,lineup,formation:tactics?.formation??"4-3-3",style:tactics?.style??"balanced"};
}
function checkSeason(career:Career,expectedSeason=1){if(career.season!==expectedSeason)throw new CareerError(409,"Temporada alterada. Atualize a carreira.");}
function checkRound(career:Career,expectedRound:number,expectedSeason?:number){
  checkSeason(career,expectedSeason);
  if(career.nextRound>career.totalRounds)throw new CareerError(409,"Temporada encerrada.");
  if(career.nextRound!==expectedRound)throw new CareerError(409,"Rodada já avançada. Atualize a carreira.");
}
export async function advanceCareer(id:string,token:string,expectedRound:number,tactics?:Tactics,expectedSeason?:number){
  return prisma.$transaction(async tx=>{
    const career=await lockCareer(tx,id,token);
    checkRound(career,expectedRound,expectedSeason);assertNotLive(career);
    return finishRound(tx,career,tactics);
  },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted,timeout:15000});
}
export async function startLiveMatch(id:string,token:string,expectedRound:number,tactics?:Tactics,expectedSeason?:number){
  return prisma.$transaction(async tx=>{
    const career=await lockCareer(tx,id,token);checkRound(career,expectedRound,expectedSeason);assertNotLive(career);
    const clubs=await tx.careerTeam.findMany({where:{careerId:id},include:{players:{where:{departedSeason:null}}}});
    const managed=clubs.find(c=>c.sourceTeamId===career.managedSourceId)!;
    const fixture=await tx.careerFixture.findFirst({where:{careerId:id,season:career.season,round:expectedRound,playedAt:null,OR:[{homeTeamId:managed.id},{awayTeamId:managed.id}]}});
    if(!fixture)throw new CareerError(422,"Seu clube folga nesta rodada. Use a simulação rápida.");
    const home=clubs.find(c=>c.id===fixture.homeTeamId)!,away=clubs.find(c=>c.id===fixture.awayTeamId)!;
    const managedSide=home.id===managed.id?"home":"away";
    const state=startMatch({home:sideInput(home,managedSide==="home"?tactics:undefined),away:sideInput(away,managedSide==="away"?tactics:undefined),seed:randomUint32()});
    const session:LiveSession={fixtureId:fixture.id,round:expectedRound,managedSide,state};
    const updated=await tx.career.update({where:{id},data:{liveMatch:json(session)}});
    return viewCareer(tx,updated);
  },{timeout:15000});
}
export async function stepLiveMatch(id:string,token:string,expectedRound:number,expectedRevision:number,minutes:number,decision?:Decision,expectedSeason?:number){
  return prisma.$transaction(async tx=>{
    const career=await lockCareer(tx,id,token);checkRound(career,expectedRound,expectedSeason);
    const session=liveSession(career);
    if(!session||session.round!==expectedRound||session.state.revision!==expectedRevision)throw new CareerError(409,"Partida alterada. Atualize a carreira.");
    const m=session.state;
    try{
      if(decision)applyDecision(m,session.managedSide,decision);
      if(minutes){const target=Math.min(90,m.minute+minutes,m.minute<45?45:90);advanceMatch(m,target,session.managedSide);}
    }catch(e){if(e instanceof MatchRuleError)throw new CareerError(422,e.message);throw e;}
    m.revision++;
    if(m.minute===90)return finishRound(tx,career,undefined,session);
    const updated=await tx.career.update({where:{id},data:{liveMatch:json(session)}});
    return viewCareer(tx,updated);
  },{timeout:15000});
}
export async function getMatchReport(id:string,token:string,fixtureId:string){
  return prisma.$transaction(async tx=>{
    await authorizedCareer(tx,id,token);
    const fixture=await tx.careerFixture.findFirst({where:{careerId:id,id:fixtureId,playedAt:{not:null}},select:{matchReport:true}});
    if(!fixture)throw new CareerError(404,"Partida não encontrada.");
    return fixture.matchReport;
  });
}

async function finishRound(tx:Prisma.TransactionClient,career:Career,tactics?:Tactics,completed?:LiveSession){
    const id=career.id,expectedRound=career.nextRound;
    await tx.career.update({where:{id},data:{nextRound:{increment:1},liveMatch:Prisma.DbNull}});
    const clubs = await tx.careerTeam.findMany({where:{careerId:id},include:{players:{where:{departedSeason:null}}}});
    const managed=clubs.find(c=>c.sourceTeamId===career.managedSourceId)!;
    const played=new Map<string,Map<string,number>>();
    const fixtures = await tx.careerFixture.findMany({
      where: { careerId: id, season:career.season, round: expectedRound }, orderBy: { id: "asc" },
    });
    const participants = fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]);
    if (!fixtures.length || (expectedRound<=career.leagueRounds&&fixtures.length !== Math.floor(clubs.length / 2)) ||
        new Set(participants).size !== participants.length ||
        fixtures.some(f => f.playedAt !== null)) {
      throw new Error("Calendário inconsistente.");
    }
    const lineups=new Map(clubs.filter(c=>participants.includes(c.id)).map(c=>[c.id,sideInput(c,c.id===managed.id?tactics:undefined)]));
    const winners:string[]=[];
    const playedAt = new Date();
    for (const fixture of fixtures) {
      const home=lineups.get(fixture.homeTeamId)!,away=lineups.get(fixture.awayTeamId)!;
      const isLive=completed?.fixtureId===fixture.id;
      const m=isLive?completed.state:advanceMatch(startMatch({home,away,seed:randomUint32()}),90);
      const result={homeGoals:m.home.goals,awayGoals:m.away.goals};
      played.set(fixture.homeTeamId,new Map(m.home.stats.map(p=>[p.id,p.minutes])));
      played.set(fixture.awayTeamId,new Map(m.away.stats.map(p=>[p.id,p.minutes])));
      const knockout=fixture.competition==="CUP"?cupResult(fixture.homeTeamId,fixture.awayTeamId,result.homeGoals,result.awayGoals,m.seed):null;
      if(knockout)winners.push(knockout.winnerTeamId);
      const init=m.input;
      const saved=await tx.careerFixture.updateMany({where:{id:fixture.id,careerId:id,playedAt:null},data:{
        ...result,...(knockout??{}),playedAt,rngSeed:uint32ToSignedInt32(m.seed),engineVersion:LIVE_ENGINE_VERSION,
        simulationInput:json({formation:fixture.homeTeamId===managed.id?init.home.formation:fixture.awayTeamId===managed.id?init.away.formation:"4-3-3",homeFormation:init.home.formation,awayFormation:init.away.formation,homeStyle:init.home.style,awayStyle:init.away.style,
          homePlayers:init.home.lineup.map(id=>init.home.players.find(p=>p.id===id)!),awayPlayers:init.away.lineup.map(id=>init.away.players.find(p=>p.id===id)!),liveInput:init,decisions:m.decisions,managedSide:isLive?completed.managedSide:null}),
        matchReport:json(publicMatch(m)),
      }});
      if (saved.count !== 1) throw new Error("Partida já processada.");
      await applyDiscipline(tx,clubs.find(c=>c.id===fixture.homeTeamId)!,m.home);
      await applyDiscipline(tx,clubs.find(c=>c.id===fixture.awayTeamId)!,m.away);
      await book(tx,career,fixture.homeTeamId,"GATE",gateRevenue(fixture.homeTeamId,expectedRound),"Bilheteria · rodada "+expectedRound,expectedRound);
      if(result.homeGoals===result.awayGoals) {
        for(const clubId of [fixture.homeTeamId,fixture.awayTeamId]) await book(tx,career,clubId,"PRIZE",30_000,"Bônus por empate",expectedRound);
      } else {
        await book(tx,career,result.homeGoals>result.awayGoals?fixture.homeTeamId:fixture.awayTeamId,"PRIZE",80_000,"Bônus por vitória",expectedRound);
      }
    }
    await applyDevelopment(tx,career,clubs,played,expectedRound);
    for(const club of clubs) await book(tx,career,club.id,"WAGES",-payroll(club),"Folha salarial · rodada "+expectedRound,expectedRound);
    const updated = await tx.career.findUniqueOrThrow({where:{id}});
    if(expectedRound===career.leagueRounds || expectedRound>career.leagueRounds){
      const leagueFixtures=await tx.careerFixture.findMany({where:{careerId:id,season:career.season,competition:"LEAGUE"}});
      const seeds=calculateStandings(clubs.map(({id,name,shortName})=>({id,name,shortName})),leagueFixtures).map(s=>s.id);
      if(expectedRound===career.leagueRounds){
        await book(tx,career,seeds[0],"PRIZE",1_000_000,"Prêmio · título da liga",expectedRound);
        if(career.cupEnabled)await tx.careerFixture.createMany({data:cupStage(seeds,expectedRound+1).fixtures.map(f=>({...f,careerId:id,season:career.season}))});
      }else if(expectedRound===career.totalRounds){
        if(winners.length!==1)throw new Error("Final da copa inconsistente.");
        await book(tx,career,winners[0],"PRIZE",750_000,"Prêmio · título da copa",expectedRound);
      }else{
        const byes=expectedRound===career.leagueRounds+1?cupStage(seeds,expectedRound).byes:[];
        const remaining=new Set([...winners,...byes]);
        await tx.careerFixture.createMany({data:cupStage(seeds.filter(id=>remaining.has(id)),expectedRound+1).fixtures.map(f=>({...f,careerId:id,season:career.season}))});
      }
    }
    if (expectedRound===career.totalRounds) {
      await tx.transferOffer.updateMany({where:{careerId:id,status:"PENDING"},data:{status:"CANCELLED"}});
    } else {
      const currentClubs=await tx.careerTeam.findMany({where:{careerId:id},include:{players:{where:{departedSeason:null}}}});
      const currentManaged=currentClubs.find(c=>c.id===managed.id)!;
      for(const p of currentManaged.players.filter(p=>p.listed)) await generateOffer(tx,updated,currentManaged,p,currentClubs);
    }
    // Progress and results commit together; any failure rolls back everything.
    return viewCareer(tx, await tx.career.findUniqueOrThrow({ where: { id } }));
}


export type MarketAction = {type:"buy";playerId:string;teamId:string} | {type:"list"|"unlist";playerId:string} | {type:"accept"|"reject";offerId:string};

export async function marketAction(id:string,token:string,action:MarketAction,expectedSeason?:number) {
  return prisma.$transaction(async tx=>{
    // Serialize every economy action with other actions and the round claim.
    const locked=await tx.career.updateMany({where:{id,accessTokenHash:hashToken(token)},data:{updatedAt:new Date()}});
    if(locked.count!==1) throw new CareerError(404,"Carreira não encontrada ou chave inválida.");
    const career=await authorizedCareer(tx,id,token);
    checkSeason(career,expectedSeason);
    assertNotLive(career);
    if(career.nextRound>career.totalRounds) throw new CareerError(409,"Temporada encerrada.");
    const clubs=await tx.careerTeam.findMany({where:{careerId:id},include:{players:{where:{departedSeason:null}}}});
    const managed=clubs.find(c=>c.sourceTeamId===career.managedSourceId);
    if(!managed) throw new Error("Clube treinado ausente.");
    async function transfer(player:Club["players"][number],seller:Club,buyer:Club,amount:number) {
      if(!canRelease(seller,player.id)) throw new CareerError(422,"Transferência deixaria o clube sem escalação válida em 4-3-3.");
      if(buyer.players.length>=MAX_ROSTER) throw new CareerError(422,"O clube comprador atingiu 30 atletas.");
      if(buyer.balance<amount) throw new CareerError(422,"Saldo insuficiente para a transferência.");
      await tx.careerPlayer.update({where:{id:player.id},data:{teamId:buyer.id,listed:false,contractUntil:career.season+2}});
      await book(tx,career,buyer.id,"PURCHASE",-amount,"Compra · "+player.name,career.nextRound);
      await book(tx,career,seller.id,"SALE",amount,"Venda · "+player.name,career.nextRound);
    }
    if(action.type==="buy") {
      const seller=clubs.find(c=>c.id===action.teamId&&c.id!==managed.id);
      const player=seller?.players.find(p=>p.id===action.playerId);
      if(!seller||!player) throw new CareerError(404,"Jogador indisponível nesse clube.");
      await transfer(player,seller,managed,player.marketValue);
    } else if(action.type==="list"||action.type==="unlist") {
      const player=managed.players.find(p=>p.id===action.playerId);
      if(!player) throw new CareerError(404,"Jogador não pertence ao seu elenco.");
      if(action.type==="list") {
        if(player.listed) throw new CareerError(409,"Jogador já anunciado.");
        if(!canRelease(managed,player.id)) throw new CareerError(422,"Jogador indispensável para a escalação.");
        const listed=await tx.careerPlayer.update({where:{id:player.id},data:{listed:true}});
        await generateOffer(tx,career,managed,listed,clubs);
      } else {
        await tx.careerPlayer.update({where:{id:player.id},data:{listed:false}});
        await tx.transferOffer.updateMany({where:{careerId:id,playerId:player.id,status:"PENDING"},data:{status:"CANCELLED"}});
      }
    } else if(action.type==="accept"||action.type==="reject") {
      const offer=await tx.transferOffer.findFirst({where:{id:action.offerId,careerId:id,status:"PENDING"}});
      if(!offer) throw new CareerError(409,"Proposta não está mais disponível.");
      const player=managed.players.find(p=>p.id===offer.playerId&&p.listed);
      if(!player) throw new CareerError(409,"Jogador não está mais à venda.");
      if(action.type==="accept") {
        const buyer=clubs.find(c=>c.id===offer.buyerTeamId&&c.id!==managed.id);
        if(!buyer) throw new CareerError(409,"Clube comprador indisponível.");
        await transfer(player,managed,buyer,offer.amount);
      } else await tx.careerPlayer.update({where:{id:player.id},data:{listed:false}});
      await tx.transferOffer.update({where:{id:offer.id},data:{status:action.type==="accept"?"ACCEPTED":"REJECTED"}});
    }
    return viewCareer(tx,await tx.career.findUniqueOrThrow({where:{id}}));
  },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted,timeout:15000});
}


export async function setTrainingPlan(id:string,token:string,expectedRound:number,plan:TrainingPlan,expectedSeason?:number) {
  return prisma.$transaction(async tx=>{
    const locked=await tx.career.updateMany({where:{id,accessTokenHash:hashToken(token),nextRound:expectedRound},data:{updatedAt:new Date()}});
    if(locked.count!==1){
      await authorizedCareer(tx,id,token);
      throw new CareerError(409,"Rodada alterada. Atualize a carreira.");
    }
    const career=await authorizedCareer(tx,id,token);
    checkSeason(career,expectedSeason);
    assertNotLive(career);
    if(career.nextRound>career.totalRounds)throw new CareerError(409,"Temporada encerrada.");
    const managed=await tx.careerTeam.findFirstOrThrow({where:{careerId:id,sourceTeamId:career.managedSourceId}});
    await tx.careerTeam.update({where:{id:managed.id},data:{trainingPlan:plan}});
    return viewCareer(tx,career);
  },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted,timeout:15000});
}

export async function renewContract(id:string,token:string,expectedSeason:number,playerId:string){
  return prisma.$transaction(async tx=>{
    const career=await lockCareer(tx,id,token);checkSeason(career,expectedSeason);assertNotLive(career);
    const club=await tx.careerTeam.findFirstOrThrow({where:{careerId:id,sourceTeamId:career.managedSourceId}});
    const p=await tx.careerPlayer.findFirst({where:{id:playerId,careerId:id,teamId:club.id,departedSeason:null}});
    if(!p)throw new CareerError(404,"Jogador não pertence ao elenco ativo.");
    const quote=renewalQuote(p,career.season);
    if(!quote)throw new CareerError(422,"Jogador não elegível para renovação.");
    if(club.balance<quote.fee)throw new CareerError(422,"Saldo insuficiente para renovar.");
    await renewPlayer(tx,career,p,quote);
    return viewCareer(tx,career);
  },{timeout:15000});
}
export async function nextSeason(id:string,token:string,expectedSeason:number){
  return prisma.$transaction(async tx=>{
    const career=await lockCareer(tx,id,token);checkSeason(career,expectedSeason);assertNotLive(career);
    if(career.nextRound<=career.totalRounds)throw new CareerError(409,"Conclua a temporada antes de avançar.");
    const view=await viewCareer(tx,career);
    if(!view.champion||view.fixtures.some(f=>f.homeGoals===null)|| (career.cupEnabled&&!view.cupChampion))throw new CareerError(409,"Resultados da temporada incompletos.");
    await tx.careerSeason.create({data:{careerId:id,season:career.season,summary:json({managerName:career.managerName,managedTeamId:view.managedTeamId,standings:view.standings,champion:view.champion,cupChampion:view.cupChampion,rankings:view.rankings,balance:view.finance.balance})}});
    const clubs=await tx.careerTeam.findMany({where:{careerId:id},include:{players:{where:{departedSeason:null}}}});
    for(const club of clubs)await offseason(tx,career,club);
    await tx.transferOffer.updateMany({where:{careerId:id,status:"PENDING"},data:{status:"CANCELLED"}});
    const season=career.season+1, fixtures=generateSchedule(view.standings.map(s=>s.id));
    const leagueRounds=Math.max(...fixtures.map(f=>f.round));
    await tx.careerFixture.createMany({data:fixtures.map(f=>({...f,careerId:id,season}))});
    const updated=await tx.career.update({where:{id},data:{season,nextRound:1,leagueRounds,totalRounds:leagueRounds+(career.cupEnabled?cupRounds(clubs.length):0)}});
    return viewCareer(tx,updated);
  },{timeout:30000});
}
export async function getSeasonHistory(id:string,token:string,season:number){
  return prisma.$transaction(async tx=>{
    await authorizedCareer(tx,id,token);
    const archive=await tx.careerSeason.findUnique({where:{careerId_season:{careerId:id,season}}});
    if(!archive)throw new CareerError(404,"Temporada não arquivada.");
    const fixtures=await tx.careerFixture.findMany({where:{careerId:id,season},orderBy:[{round:"asc"},{id:"asc"}],select:{id:true,round:true,homeTeamId:true,awayTeamId:true,homeGoals:true,awayGoals:true,engineVersion:true,competition:true,winnerTeamId:true,homePenalties:true,awayPenalties:true}});
    return {...archive,fixtures};
  });
}
