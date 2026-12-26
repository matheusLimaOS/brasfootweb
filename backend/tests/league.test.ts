import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateStandings, generateSchedule } from "../src/modules/careers/league";

for (const count of [2, 3, 6, 7, 20, 40]) {
  test(`calendário de turno e returno: ${count} clubes`, () => {
    const ids = Array.from({ length: count }, (_, i) => `team-${i}`);
    const input = [...ids];
    const fixtures = generateSchedule(ids);
    const rounds = (count % 2 ? count : count - 1) * 2;
    assert.deepEqual(ids, input);
    assert.deepEqual(fixtures, generateSchedule(ids));
    assert.equal(fixtures.length, count * (count - 1));
    assert.equal(Math.max(...fixtures.map(f => f.round)), rounds);
    const pairings = new Set(fixtures.map(f => `${f.homeTeamId}/${f.awayTeamId}`));
    assert.equal(pairings.size, fixtures.length);
    for (const id of ids) {
      assert.equal(fixtures.filter(f => f.homeTeamId === id).length, count - 1);
      assert.equal(fixtures.filter(f => f.awayTeamId === id).length, count - 1);
      assert.ok(!fixtures.some(f => f.homeTeamId === id && f.awayTeamId === id));
    }
    for (let round = 1; round <= rounds; round++) {
      const matches = fixtures.filter(f => f.round === round);
      assert.equal(matches.length, Math.floor(count / 2));
      const participants = matches.flatMap(f => [f.homeTeamId, f.awayTeamId]);
      assert.equal(new Set(participants).size, participants.length);
    }
    for (const f of fixtures.filter(f => f.round <= rounds / 2)) {
      assert.ok(fixtures.some(r => r.round === f.round + rounds / 2 &&
        r.homeTeamId === f.awayTeamId && r.awayTeamId === f.homeTeamId));
    }
  });
}

test("calendário rejeita clubes repetidos e insuficientes", () => {
  assert.throws(() => generateSchedule(["a"]));
  assert.throws(() => generateSchedule(["a", "a"]));
});

test("classificação aplica pontos, vitórias, saldo e pró; ignora jogos futuros", () => {
  const teams = ["A","B","C","D"].map(id => ({ id, name: id, shortName: id }));
  const table = calculateStandings(teams, [
    { round: 1, homeTeamId: "A", awayTeamId: "B", homeGoals: 2, awayGoals: 0 },
    { round: 1, homeTeamId: "C", awayTeamId: "D", homeGoals: 3, awayGoals: 1 },
    { round: 2, homeTeamId: "A", awayTeamId: "C", homeGoals: 1, awayGoals: 1 },
    { round: 2, homeTeamId: "B", awayTeamId: "D", homeGoals: null, awayGoals: null },
  ]);
  assert.deepEqual(table.map(s => s.id), ["C", "A", "D", "B"]);
  assert.deepEqual(table.map(s => s.points), [4,4,0,0]);
  assert.equal(table[0].goalsFor, 4);
  assert.equal(table[0].goalDifference, 2);
  assert.equal(table[2].played, 1);
  assert.equal(table.reduce((sum, s) => sum + s.goalsFor, 0), table.reduce((sum, s) => sum + s.goalsAgainst, 0));
  assert.equal(table.reduce((sum, s) => sum + s.played, 0), 6);
});
test("vitórias precedem saldo e posição inicial tem desempate estável", () => {
  const teams = ["B","A","C","D"].map(id => ({ id, name: id, shortName: id }));
  assert.deepEqual(calculateStandings(teams, []).map(s => s.id), ["A","B","C","D"]);
  const table = calculateStandings(teams, [
    { round: 1, homeTeamId: "A", awayTeamId: "B", homeGoals: 1, awayGoals: 0 },
    { round: 2, homeTeamId: "B", awayTeamId: "C", homeGoals: 0, awayGoals: 0 },
    { round: 3, homeTeamId: "B", awayTeamId: "D", homeGoals: 0, awayGoals: 0 },
    { round: 4, homeTeamId: "C", awayTeamId: "B", homeGoals: 0, awayGoals: 0 },
  ]);
  assert.equal(table[0].id, "A");
  assert.equal(table[0].points, 3);
  assert.equal(table[1].id, "B");
  assert.equal(table[1].points, 3);
});
test("classificação rejeita resultado parcialmente gravado ou clube externo", () => {
  const teams = ["A","B"].map(id => ({ id, name: id, shortName: id }));
  assert.throws(() => calculateStandings(teams, [{ round: 1, homeTeamId: "A", awayTeamId: "B", homeGoals: 1, awayGoals: null }]));
  assert.throws(() => calculateStandings(teams, [{ round: 1, homeTeamId: "A", awayTeamId: "C", homeGoals: 1, awayGoals: 0 }]));
});
