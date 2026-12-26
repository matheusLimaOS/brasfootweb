import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { simulateMatch } from "../src/simulation/engine";

const url = process.env.TEST_API_URL ?? "http://localhost:4000";
const prisma = new PrismaClient();

test("fluxo integrado: clubes, amistoso, replay, histórico paginado e seed seguro", async () => {
  try {
    const teams = await fetch(url + "/api/teams").then(r => r.json());
    assert.ok(teams.data.length >= 6);
    const homeTeamId = teams.data[0].id, awayTeamId = teams.data[1].id;
    const post = (body: object) => fetch(url + "/api/matches/simulate", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    assert.equal((await post({ homeTeamId, awayTeamId: homeTeamId })).status, 400);
    assert.equal((await post({ homeTeamId, awayTeamId, seed: 1 })).status, 400);
    assert.equal((await post({ homeTeamId, awayTeamId: "missing" })).status, 404);
    const response = await post({ homeTeamId, awayTeamId });
    assert.equal(response.status, 201);
    const { data: match } = await response.json();
    assert.equal(match.simulationInput.homePlayers.length, 11);
    assert.equal(match.simulationInput.awayPlayers.length, 11);
    const replay = simulateMatch({ ...match.simulationInput, seed: match.rngSeed });
    assert.equal(match.homeGoals, replay.homeGoals);
    assert.equal(match.awayGoals, replay.awayGoals);
    const history = await fetch(url + "/api/matches?limit=1&offset=0").then(r => r.json());
    assert.equal(history.data.length, 1);
    assert.equal(history.data[0].id, match.id);
    assert.ok(history.pagination.total >= 1);
    assert.equal((await fetch(url + "/api/matches/" + match.id)).status, 200);
    const counts = await Promise.all([prisma.team.count(), prisma.player.count(), prisma.match.count()]);
    execFileSync("npm", ["run", "db:seed"], { stdio: "inherit" });
    assert.deepEqual(await Promise.all([prisma.team.count(), prisma.player.count(), prisma.match.count()]), counts);
    assert.ok(await prisma.match.findUnique({ where: { id: match.id } }));
  } finally {
    await prisma.$disconnect();
  }
});
