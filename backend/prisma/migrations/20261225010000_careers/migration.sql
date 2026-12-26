-- CreateTable
CREATE TABLE "careers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "managerName" TEXT NOT NULL,
    "managedSourceId" TEXT NOT NULL,
    "accessTokenHash" TEXT NOT NULL,
    "season" INTEGER NOT NULL DEFAULT 1,
    "nextRound" INTEGER NOT NULL DEFAULT 1,
    "totalRounds" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "careers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_teams" (
    "id" TEXT NOT NULL,
    "careerId" TEXT NOT NULL,
    "sourceTeamId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,

    CONSTRAINT "career_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_players" (
    "id" TEXT NOT NULL,
    "careerId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "sourcePlayerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" "PlayerPosition" NOT NULL,
    "attack" INTEGER NOT NULL,
    "creativity" INTEGER NOT NULL,
    "defense" INTEGER NOT NULL,

    CONSTRAINT "career_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_fixtures" (
    "id" TEXT NOT NULL,
    "careerId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "homeTeamId" TEXT NOT NULL,
    "awayTeamId" TEXT NOT NULL,
    "homeGoals" INTEGER,
    "awayGoals" INTEGER,
    "rngSeed" INTEGER,
    "engineVersion" TEXT,
    "simulationInput" JSONB,
    "playedAt" TIMESTAMP(3),

    CONSTRAINT "career_fixtures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "career_teams_careerId_id_key" ON "career_teams"("careerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "career_teams_careerId_sourceTeamId_key" ON "career_teams"("careerId", "sourceTeamId");

-- CreateIndex
CREATE UNIQUE INDEX "career_teams_careerId_shortName_key" ON "career_teams"("careerId", "shortName");

-- CreateIndex
CREATE INDEX "career_players_careerId_teamId_idx" ON "career_players"("careerId", "teamId");

-- CreateIndex
CREATE UNIQUE INDEX "career_players_careerId_sourcePlayerId_key" ON "career_players"("careerId", "sourcePlayerId");

-- CreateIndex
CREATE INDEX "career_fixtures_careerId_round_idx" ON "career_fixtures"("careerId", "round");

-- CreateIndex
CREATE INDEX "career_fixtures_careerId_awayTeamId_idx" ON "career_fixtures"("careerId", "awayTeamId");

-- CreateIndex
CREATE UNIQUE INDEX "career_fixtures_careerId_homeTeamId_awayTeamId_key" ON "career_fixtures"("careerId", "homeTeamId", "awayTeamId");

-- AddForeignKey
ALTER TABLE "career_teams" ADD CONSTRAINT "career_teams_careerId_fkey" FOREIGN KEY ("careerId") REFERENCES "careers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_players" ADD CONSTRAINT "career_players_careerId_teamId_fkey" FOREIGN KEY ("careerId", "teamId") REFERENCES "career_teams"("careerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixtures_careerId_fkey" FOREIGN KEY ("careerId") REFERENCES "careers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixtures_careerId_homeTeamId_fkey" FOREIGN KEY ("careerId", "homeTeamId") REFERENCES "career_teams"("careerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixtures_careerId_awayTeamId_fkey" FOREIGN KEY ("careerId", "awayTeamId") REFERENCES "career_teams"("careerId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce invariants in addition to service-level validation.
ALTER TABLE "careers" ADD CONSTRAINT "careers_round_range"
  CHECK ("season" >= 1 AND "totalRounds" >= 2 AND "nextRound" BETWEEN 1 AND "totalRounds" + 1);
ALTER TABLE "career_players" ADD CONSTRAINT "career_players_attributes_range"
  CHECK ("attack" BETWEEN 1 AND 99 AND "creativity" BETWEEN 1 AND 99 AND "defense" BETWEEN 1 AND 99);
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixtures_valid_round"
  CHECK ("round" >= 1 AND "homeTeamId" <> "awayTeamId");
ALTER TABLE "career_fixtures" ADD CONSTRAINT "career_fixtures_consistent_result"
  CHECK (
    ("homeGoals" IS NULL AND "awayGoals" IS NULL AND "playedAt" IS NULL AND "rngSeed" IS NULL AND "engineVersion" IS NULL AND "simulationInput" IS NULL)
    OR
    ("homeGoals" IS NOT NULL AND "awayGoals" IS NOT NULL AND "homeGoals" BETWEEN 0 AND 12 AND "awayGoals" BETWEEN 0 AND 12
      AND "playedAt" IS NOT NULL AND "rngSeed" IS NOT NULL AND "rngSeed" <> 0 AND "engineVersion" IS NOT NULL AND "simulationInput" IS NOT NULL)
  );
