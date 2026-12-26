-- Additive upgrade: existing careers retain players, fixtures, scores, tokens.
ALTER TABLE "career_teams" ADD COLUMN "balance" INTEGER NOT NULL DEFAULT 8000000;
ALTER TABLE "career_players" ADD COLUMN "age" INTEGER,
 ADD COLUMN "marketValue" INTEGER, ADD COLUMN "salary" INTEGER,
 ADD COLUMN "contractUntil" INTEGER, ADD COLUMN "listed" BOOLEAN NOT NULL DEFAULT false;
UPDATE "career_players" p SET
 "age" = 18 + (p."attack" + p."creativity" + p."defense") % 17,
 "marketValue" = 50000 + (p."attack" + p."creativity" + p."defense") * (p."attack" + p."creativity" + p."defense") * 20,
 "salary" = 1500 + (p."attack" + p."creativity" + p."defense") * 25,
 "contractUntil" = c."season" + 2
FROM "careers" c WHERE p."careerId" = c."id";
ALTER TABLE "career_players" ALTER COLUMN "age" SET NOT NULL,
 ALTER COLUMN "marketValue" SET NOT NULL, ALTER COLUMN "salary" SET NOT NULL,
 ALTER COLUMN "contractUntil" SET NOT NULL;
ALTER TABLE "career_players" ADD CONSTRAINT "career_players_economy_valid" CHECK (
 "age" BETWEEN 16 AND 50 AND "marketValue" > 0 AND "salary" > 0 AND "contractUntil" >= 1);
CREATE TYPE "FinanceKind" AS ENUM ('OPENING','PURCHASE','SALE','WAGES','GATE','PRIZE');
CREATE TABLE "finance_entries" (
 "id" TEXT PRIMARY KEY, "careerId" TEXT NOT NULL, "teamId" TEXT NOT NULL,
 "season" INTEGER NOT NULL, "round" INTEGER NOT NULL, "kind" "FinanceKind" NOT NULL,
 "amount" INTEGER NOT NULL, "description" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "finance_entries_careerId_teamId_fkey" FOREIGN KEY ("careerId","teamId") REFERENCES "career_teams" ("careerId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "finance_entries_amount_valid" CHECK ("amount" <> 0 AND "round" >= 0)
);
CREATE INDEX "finance_entries_careerId_teamId_createdAt_idx" ON "finance_entries" ("careerId","teamId","createdAt");
INSERT INTO "finance_entries" ("id","careerId","teamId","season","round","kind","amount","description")
 SELECT 'opening-' || t."id",t."careerId",t."id",c."season",c."nextRound"-1,'OPENING',8000000,'Saldo inicial da economia (Sprint 4)'
 FROM "career_teams" t JOIN "careers" c ON t."careerId"=c."id";
CREATE TYPE "OfferStatus" AS ENUM ('PENDING','ACCEPTED','REJECTED','CANCELLED');
CREATE TABLE "transfer_offers" (
 "id" TEXT PRIMARY KEY, "careerId" TEXT NOT NULL, "playerId" TEXT NOT NULL, "playerName" TEXT NOT NULL,
 "buyerTeamId" TEXT NOT NULL, "amount" INTEGER NOT NULL, "season" INTEGER NOT NULL, "round" INTEGER NOT NULL,
 "status" "OfferStatus" NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "transfer_offers_careerId_fkey" FOREIGN KEY ("careerId") REFERENCES "careers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "transfer_offers_amount_valid" CHECK ("amount" > 0 AND "round" >= 1)
);
CREATE INDEX "transfer_offers_careerId_status_idx" ON "transfer_offers" ("careerId","status");
CREATE UNIQUE INDEX "transfer_offers_one_pending" ON "transfer_offers" ("careerId","playerId") WHERE "status"='PENDING';
