ALTER TYPE "FinanceKind" ADD VALUE 'CONTRACT';
ALTER TABLE "career_players" ADD COLUMN "joinedSeason" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "departedSeason" INTEGER, ADD COLUMN "departureReason" TEXT;
CREATE INDEX "career_players_careerId_teamId_departedSeason_idx" ON "career_players"("careerId","teamId","departedSeason");
CREATE TABLE "career_seasons" (
 "careerId" TEXT NOT NULL REFERENCES "careers"("id") ON DELETE CASCADE,
 "season" INTEGER NOT NULL, "summary" JSONB NOT NULL, "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("careerId","season")
);
CREATE TABLE "career_roster_events" (
 "id" TEXT PRIMARY KEY, "careerId" TEXT NOT NULL REFERENCES "careers"("id") ON DELETE CASCADE,
 "teamId" TEXT NOT NULL, "playerId" TEXT NOT NULL, "playerName" TEXT NOT NULL, "season" INTEGER NOT NULL,
 "type" TEXT NOT NULL, "description" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "career_roster_events_careerId_season_teamId_idx" ON "career_roster_events"("careerId","season","teamId");
