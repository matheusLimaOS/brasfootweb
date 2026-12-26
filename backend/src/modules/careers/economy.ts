import { type Career, type CareerPlayer, type CareerTeam, type FinanceKind, type Prisma } from "@prisma/client";
import { availableLineup } from "./development";
import { createHash } from "node:crypto";

export const INITIAL_BALANCE = 8_000_000;
export const MAX_ROSTER = 30;
export function playerEconomy(player: { attack: number; creativity: number; defense: number }, season = 1) {
  const sum = player.attack + player.creativity + player.defense;
  return { age: 18 + sum % 17, marketValue: 50_000 + sum * sum * 20, salary: 1500 + sum * 25, contractUntil: season + 2 };
}
export type Club = CareerTeam & { players: CareerPlayer[] };
export const canRelease = (club: Club, playerId: string) => !!availableLineup(club.players.filter(p => p.id !== playerId));
export const payroll = (club: Club) => club.players.reduce((sum,p)=>sum+p.salary,0);
export async function book(tx: Prisma.TransactionClient, career: Career, teamId: string, kind: FinanceKind, amount: number, description: string, round: number) {
  if (!amount) return;
  await tx.careerTeam.update({where:{id:teamId},data:{balance:{increment:amount}}});
  await tx.financeEntry.create({data:{careerId:career.id,teamId,season:career.season,round,kind,amount,description}});
}
// No cash debit for opening entries: balances start at INITIAL_BALANCE.
export async function initializeLedger(tx: Prisma.TransactionClient, career: Career, clubIds: string[]) {
  await tx.financeEntry.createMany({data:clubIds.map(teamId=>({careerId:career.id,teamId,season:career.season,round:0,kind:"OPENING" as const,amount:INITIAL_BALANCE,description:"Saldo inicial"}))});
}
export async function generateOffer(tx: Prisma.TransactionClient, career: Career, managed: Club, player: CareerPlayer, clubs: Club[]) {
  if (!player.listed || !canRelease(managed,player.id)) return false;
  if (await tx.transferOffer.findFirst({where:{careerId:career.id,playerId:player.id,status:"PENDING"}})) return false;
  const amount = Math.round(player.marketValue * 0.95);
  const candidates = clubs.filter(c=>c.id!==managed.id && c.balance>=amount && c.players.length<MAX_ROSTER)
    .sort((a,b)=>a.players.filter(p=>p.position===player.position).length-b.players.filter(p=>p.position===player.position).length || b.balance-a.balance || a.shortName.localeCompare(b.shortName));
  const buyer=candidates[0];
  if(!buyer) return false;
  await tx.transferOffer.create({data:{careerId:career.id,playerId:player.id,playerName:player.name,buyerTeamId:buyer.id,amount,season:career.season,round:career.nextRound}});
  return true;
}
// A deterministic attendance factor per club/round; no hidden changes to match RNG.
export function gateRevenue(teamId:string,round:number) {
  const n=createHash("sha256").update(teamId+":"+round).digest().readUInt32BE(0);
  return 180_000+(n%1001)*100;
}
