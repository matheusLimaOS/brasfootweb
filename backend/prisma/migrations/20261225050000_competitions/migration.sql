ALTER TABLE "careers" ADD COLUMN "leagueRounds" INTEGER;
UPDATE "careers" SET "leagueRounds" = "totalRounds";
ALTER TABLE "careers" ALTER COLUMN "leagueRounds" SET NOT NULL;
ALTER TABLE "careers" ADD COLUMN "cupEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "career_players" ADD COLUMN "disciplineYellows" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "career_players" ADD COLUMN "suspensionMatches" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "career_fixtures" ADD COLUMN "season" INTEGER NOT NULL DEFAULT 1;
UPDATE "career_fixtures" f SET "season" = c."season" FROM "careers" c WHERE c.id = f."careerId";
ALTER TABLE "career_fixtures" ADD COLUMN "competition" TEXT NOT NULL DEFAULT 'LEAGUE';
ALTER TABLE "career_fixtures" ADD COLUMN "winnerTeamId" TEXT;
ALTER TABLE "career_fixtures" ADD COLUMN "homePenalties" INTEGER;
ALTER TABLE "career_fixtures" ADD COLUMN "awayPenalties" INTEGER;
DROP INDEX "career_fixtures_careerId_homeTeamId_awayTeamId_key";
CREATE UNIQUE INDEX "career_fixtures_season_competition_pair_key" ON "career_fixtures"("careerId","season","competition","homeTeamId","awayTeamId");
CREATE INDEX "career_fixtures_season_round_idx" ON "career_fixtures"("careerId","season","round");
ALTER TABLE "careers" ADD CONSTRAINT "careers_league_rounds" CHECK ("leagueRounds" BETWEEN 2 AND "totalRounds");
ALTER TABLE "career_players" ADD CONSTRAINT "career_players_discipline_valid" CHECK ("disciplineYellows" BETWEEN 0 AND 2 AND "suspensionMatches" >= 0);
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixture_competition_valid" CHECK ("competition" IN ('LEAGUE','CUP'));
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixture_cup_result" CHECK (
  ("competition" = 'LEAGUE' AND "winnerTeamId" IS NULL AND "homePenalties" IS NULL AND "awayPenalties" IS NULL)
  OR ("competition" = 'CUP' AND "winnerTeamId" IS NULL AND "playedAt" IS NULL AND "homePenalties" IS NULL AND "awayPenalties" IS NULL)
  OR ("competition" = 'CUP' AND "playedAt" IS NOT NULL AND "winnerTeamId" IS NOT NULL AND "winnerTeamId" IN ("homeTeamId","awayTeamId") AND (
    ("homeGoals" <> "awayGoals" AND "homePenalties" IS NULL AND "awayPenalties" IS NULL AND "winnerTeamId" = CASE WHEN "homeGoals" > "awayGoals" THEN "homeTeamId" ELSE "awayTeamId" END)
    OR ("homeGoals" = "awayGoals" AND "homePenalties" IS NOT NULL AND "awayPenalties" IS NOT NULL AND "homePenalties" >= 0 AND "awayPenalties" >= 0 AND "homePenalties" <> "awayPenalties" AND "winnerTeamId" = CASE WHEN "homePenalties" > "awayPenalties" THEN "homeTeamId" ELSE "awayTeamId" END)
  ))
);
