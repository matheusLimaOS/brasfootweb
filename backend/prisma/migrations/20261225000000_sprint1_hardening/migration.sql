-- Existing results are preserved; old matches have no replay snapshot.
ALTER TABLE "matches" ADD COLUMN "engineVersion" TEXT,
  ADD COLUMN "simulationInput" JSONB;
CREATE UNIQUE INDEX "teams_shortName_key" ON "teams"("shortName");
CREATE INDEX "matches_simulatedAt_id_idx" ON "matches"("simulatedAt", "id");

ALTER TABLE "players" ADD CONSTRAINT "players_attributes_range"
  CHECK ("attack" BETWEEN 1 AND 99 AND "creativity" BETWEEN 1 AND 99 AND "defense" BETWEEN 1 AND 99);
ALTER TABLE "matches" ADD CONSTRAINT "matches_distinct_teams" CHECK ("homeTeamId" <> "awayTeamId"),
  ADD CONSTRAINT "matches_goals_nonnegative" CHECK ("homeGoals" >= 0 AND "awayGoals" >= 0);
