import { FORMATION, validPlayer, type SquadPlayer } from "./engine";
import type { PlayerPosition } from "@prisma/client";

export type RosterPlayer = SquadPlayer & { id: string; name: string };

function skill(p: RosterPlayer): number {
  switch (p.position) {
    case "GOALKEEPER": return p.defense * 0.9 + p.creativity * 0.1;
    case "DEFENDER": return p.defense * 0.75 + p.creativity * 0.15 + p.attack * 0.1;
    case "MIDFIELDER": return p.creativity * 0.6 + p.attack * 0.2 + p.defense * 0.2;
    case "FORWARD": return p.attack * 0.8 + p.creativity * 0.15 + p.defense * 0.05;
  }
}

/** Seleção automática, estável e sem modificar o elenco recebido. */
export function selectLineup(roster: RosterPlayer[]): RosterPlayer[] | null {
  const unique = new Set(roster.map(p => p.id));
  if (unique.size !== roster.length || !roster.every(validPlayer)) return null;
  const lineup: RosterPlayer[] = [];
  for (const position of Object.keys(FORMATION) as PlayerPosition[]) {
    const available = roster.filter(p => p.position === position)
      .sort((a, b) => skill(b) - skill(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    if (available.length < FORMATION[position]) return null;
    lineup.push(...available.slice(0, FORMATION[position]).map(p => ({
      id: p.id, name: p.name, position: p.position,
      attack: p.attack, creativity: p.creativity, defense: p.defense,
    })));
  }
  return lineup;
}
