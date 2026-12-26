import { createHash } from "node:crypto";
import type { Career, CareerPlayer, PlayerPosition, Prisma } from "@prisma/client";
import { book, MAX_ROSTER, playerEconomy, type Club } from "./economy";

export const renewalQuote=(p:Pick<CareerPlayer,"salary"|"age"|"retirementPlanned"|"contractUntil">,season:number)=>
  p.retirementPlanned||p.age>=36||p.contractUntil>season+1?null:
  {contractUntil:season+2,salary:Math.ceil(p.salary*1.1),fee:p.salary*3};

export async function rosterEvent(tx:Prisma.TransactionClient,careerId:string,p:Pick<CareerPlayer,"id"|"teamId"|"name">,season:number,type:string,description:string){
  await tx.careerRosterEvent.create({data:{careerId,teamId:p.teamId,playerId:p.id,playerName:p.name,season,type,description}});
}
export async function renewPlayer(tx:Prisma.TransactionClient,career:Career,p:CareerPlayer,quote:NonNullable<ReturnType<typeof renewalQuote>>){
  await tx.careerPlayer.update({where:{id:p.id},data:{contractUntil:quote.contractUntil,salary:quote.salary}});
  await book(tx,career,p.teamId,"CONTRACT",-quote.fee,"Renovação · "+p.name,Math.min(career.nextRound,career.totalRounds));
  await rosterEvent(tx,career.id,p,career.season,"RENEWED","Contrato até a temporada "+quote.contractUntil);
}
const minimum:Record<PlayerPosition,number>={GOALKEEPER:1,DEFENDER:4,MIDFIELDER:3,FORWARD:3};
const target:Record<PlayerPosition,number>={GOALKEEPER:2,DEFENDER:5,MIDFIELDER:5,FORWARD:4};
const positions=Object.keys(minimum) as PlayerPosition[];
const first=["Caio","Davi","Enzo","Iago","Luan","Nilo","Ravi","Téo","Breno","Raul","Ian","Noah"];
const last=["Amaral","Veiga","Moraes","Farias","Vilar","Matos","Reis","Tavares","Barros","Prado","Lopes","Nunes"];
export function prospect(clubId:string,season:number,index:number,position:PlayerPosition){
  const hash=createHash("sha256").update(clubId+":"+season+":"+index).digest();
  const stat=(i:number)=>48+hash[i]%21;
  const attrs={attack:stat(2),creativity:stat(3),defense:stat(4)};
  return {sourcePlayerId:"academy-"+season+"-"+clubId+"-"+index,name:first[hash[0]%first.length]+" "+last[hash[1]%last.length],position,...attrs,
    ...playerEconomy(attrs,season),age:18+hash[5]%3,potential:75+hash[6]%18,joinedSeason:season};
}
export function academyNeeds(roster:Pick<CareerPlayer,"position">[]):PlayerPosition[]{
  const counts=Object.fromEntries(positions.map(p=>[p,roster.filter(x=>x.position===p).length])) as Record<PlayerPosition,number>;
  const needs:PlayerPosition[]=[];
  for(const limits of [minimum,target])for(const p of positions)while(counts[p]<limits[p]&&roster.length+needs.length<MAX_ROSTER){needs.push(p);counts[p]++;}
  if(!needs.length&&roster.length<MAX_ROSTER)needs.push([...positions].sort((a,b)=>counts[a]-counts[b])[0]);
  return needs;
}
export async function offseason(tx:Prisma.TransactionClient,career:Career,club:Club){
  const next=career.season+1, survivors:CareerPlayer[]=[];
  let balance=club.balance;
  for(const p of club.players){
    const retiring=p.retirementPlanned||p.age>=36;
    if(!retiring&&p.contractUntil<next&&club.sourceTeamId!==career.managedSourceId){
      const quote=renewalQuote(p,career.season);
      if(quote&&balance>=quote.fee){await renewPlayer(tx,career,p,quote);balance-=quote.fee;p.contractUntil=quote.contractUntil;}
    }
    if(retiring||p.contractUntil<next){
      const type=retiring?"RETIRED":"EXPIRED";
      await tx.careerPlayer.update({where:{id:p.id},data:{departedSeason:next,departureReason:type,listed:false}});
      await rosterEvent(tx,career.id,p,next,type,retiring?"Aposentadoria":"Contrato encerrado");
    }else survivors.push(p);
  }
  await tx.careerPlayer.updateMany({where:{careerId:career.id,teamId:club.id,departedSeason:null},data:{fitness:100,injuryRounds:0,disciplineYellows:0,suspensionMatches:0,listed:false}});
  for(const [i,position] of academyNeeds(survivors).entries()){
    const p=await tx.careerPlayer.create({data:{careerId:career.id,teamId:club.id,...prospect(club.id,next,i,position)}});
    await rosterEvent(tx,career.id,p,next,"YOUTH","Promovido das categorias de base");
  }
}
