import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMATION, samplePoisson, simulateMatch, squadRatings, type SquadPlayer } from "../src/simulation/engine";
import { selectLineup, type RosterPlayer } from "../src/simulation/lineup";
import { randomUint32, signedInt32ToUint32, uint32ToSignedInt32 } from "../src/simulation/rng";
import type { PlayerPosition } from "@prisma/client";

function lineup(rating: number): SquadPlayer[] {
  return Object.entries(FORMATION).flatMap(([position, count]) =>
    Array.from({ length: count }, () => ({
      position: position as PlayerPosition, attack: rating, creativity: rating, defense: rating,
    })),
  );
}
test("normalização diferencia as categorias e mantém o intervalo", () => {
  for (const rating of [1, 50, 71, 79, 86, 99]) {
    assert.deepEqual(squadRatings(lineup(rating)), { offense: rating, defense: rating });
  }
});
test("seed reproduz exatamente o resultado e preserva bits no PostgreSQL", () => {
  for (const seed of [1, 1234, 0x80000000, 0xffffffff]) {
    const input = { homePlayers: lineup(86), awayPlayers: lineup(71), seed };
    assert.deepEqual(simulateMatch(input), simulateMatch(input));
    assert.equal(signedInt32ToUint32(uint32ToSignedInt32(seed)), seed);
  }
  assert.ok(randomUint32() > 0);
});
test("elenco inválido ou atributos fora da faixa são rejeitados", () => {
  const homePlayers = lineup(80);
  const awayPlayers = lineup(70);
  assert.throws(() => simulateMatch({ homePlayers: homePlayers.slice(0, 10), awayPlayers, seed: 1 }));
  homePlayers[0].attack = 100;
  assert.throws(() => simulateMatch({ homePlayers, awayPlayers, seed: 1 }));
  assert.equal(samplePoisson(0, () => 0.5), 0);
});
test("escalação automática usa 11 jogadores, bons na posição, e é determinística", () => {
  const roster: RosterPlayer[] = lineup(80).map((p, i) => ({ ...p, id: String(i), name: String(i) }));
  const weakReserve = { ...roster[0], id: "reserva", defense: 10 };
  const input = [...roster, weakReserve];
  const selected = selectLineup(input);
  assert.equal(selected?.length, 11);
  assert.equal(selected?.some(p => p.id === "reserva"), false);
  assert.deepEqual(selected, selectLineup([...input].reverse()));
  assert.equal(selectLineup(roster.slice(1)), null);
  assert.equal(selectLineup([...input, roster[0]]), null);
});
test("times fortes têm vantagem significativa, mas zebras continuam possíveis", () => {
  const strong = lineup(86), weak = lineup(71);
  let wins = 0, losses = 0, totalGoals = 0;
  const games = 10000;
  for (let seed = 1; seed <= games; seed++) {
    const { homeGoals, awayGoals } = simulateMatch({ homePlayers: strong, awayPlayers: weak, seed });
    assert.ok(homeGoals >= 0 && homeGoals <= 12 && awayGoals >= 0 && awayGoals <= 12);
    wins += Number(homeGoals > awayGoals);
    losses += Number(homeGoals < awayGoals);
    totalGoals += homeGoals + awayGoals;
  }
  assert.ok(wins / games > 0.48, `Vitórias: ${wins / games}`);
  assert.ok(losses / games > 0.1 && losses / games < 0.35);
  assert.ok(totalGoals / games > 2 && totalGoals / games < 4);
  console.log(`Forte x inferior: ${(wins/games*100).toFixed(1)}% vitórias, ${(losses/games*100).toFixed(1)}% derrotas; média ${(totalGoals/games).toFixed(2)} gols`);
});

test("estilos ofensivo e defensivo alteram o risco e mantêm replay determinístico", () => {
  let attackFor=0, attackAgainst=0, defenseFor=0, defenseAgainst=0;
  for(let seed=1;seed<=2000;seed++){
    const input={homePlayers:lineup(80),awayPlayers:lineup(80),seed};
    const attack=simulateMatch({...input,homeStyle:"attack"});
    const defense=simulateMatch({...input,homeStyle:"defense"});
    attackFor+=attack.homeGoals;attackAgainst+=attack.awayGoals;
    defenseFor+=defense.homeGoals;defenseAgainst+=defense.awayGoals;
    assert.deepEqual(attack,simulateMatch({...input,homeStyle:"attack"}));
    assert.deepEqual(simulateMatch(input),simulateMatch({...input,homeStyle:"balanced",awayStyle:"balanced"}));
  }
  assert.ok(attackFor>defenseFor);
  assert.ok(attackAgainst>defenseAgainst);
});
