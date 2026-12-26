-- Additive: previous rounds, finances, tactics and players remain intact.
CREATE TYPE "TrainingPlan" AS ENUM ('BALANCED','REST','ATTACK','TECHNIQUE','DEFENSE');
ALTER TABLE "career_teams" ADD COLUMN "trainingPlan" "TrainingPlan" NOT NULL DEFAULT 'BALANCED';
ALTER TABLE "career_players" ADD COLUMN "fitness" INTEGER NOT NULL DEFAULT 100,
 ADD COLUMN "potential" INTEGER,
 ADD COLUMN "developmentXp" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "injuryRounds" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "retirementPlanned" BOOLEAN NOT NULL DEFAULT false;
UPDATE "career_players" SET
 "potential" = LEAST(99,GREATEST("attack","creativity","defense") + GREATEST(2,(30-"age")*2)),
 "retirementPlanned" = "age" >= 36;
ALTER TABLE "career_players" ALTER COLUMN "potential" SET NOT NULL;
ALTER TABLE "career_players" ADD CONSTRAINT "career_players_development_valid" CHECK (
 "fitness" BETWEEN 0 AND 100 AND "potential" BETWEEN 1 AND 99 AND "developmentXp" BETWEEN 0 AND 99
 AND "injuryRounds" BETWEEN 0 AND 3);
CREATE TABLE "development_reports" (
 "id" TEXT PRIMARY KEY, "careerId" TEXT NOT NULL, "teamId" TEXT NOT NULL, "playerId" TEXT NOT NULL,
 "playerName" TEXT NOT NULL, "season" INTEGER NOT NULL, "round" INTEGER NOT NULL, "plan" "TrainingPlan" NOT NULL,
 "played" BOOLEAN NOT NULL, "fitnessBefore" INTEGER NOT NULL, "fitnessAfter" INTEGER NOT NULL,
 "injuryBefore" INTEGER NOT NULL, "injuryAfter" INTEGER NOT NULL, "attackDelta" INTEGER NOT NULL,
 "creativityDelta" INTEGER NOT NULL, "defenseDelta" INTEGER NOT NULL, "ageDelta" INTEGER NOT NULL,
 CONSTRAINT "development_reports_careerId_teamId_fkey" FOREIGN KEY ("careerId","teamId") REFERENCES "career_teams" ("careerId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "development_reports_valid" CHECK ("round" >= 1 AND "fitnessBefore" BETWEEN 0 AND 100 AND "fitnessAfter" BETWEEN 0 AND 100 AND "injuryBefore" BETWEEN 0 AND 3 AND "injuryAfter" BETWEEN 0 AND 3)
);
CREATE UNIQUE INDEX "development_reports_careerId_season_round_playerId_key" ON "development_reports" ("careerId","season","round","playerId");
CREATE INDEX "development_reports_careerId_teamId_season_round_idx" ON "development_reports" ("careerId","teamId","season","round");
