import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { simulateMatch } from "../../simulation/engine";
import { randomUint32, signedInt32ToUint32, uint32ToSignedInt32 } from "../../simulation/rng";

const router = Router();

const simulateBodySchema = z.object({
  homeTeamId: z.string().min(1),
  awayTeamId: z.string().min(1),
  seed: z.number().int().positive().max(0xffff_ffff).optional(),
});

router.get("/", async (_req, res, next) => {
  try {
    const matches = await prisma.match.findMany({
      take: 100,
      orderBy: { simulatedAt: "desc" },
      include: {
        homeTeam: { select: { id: true, name: true, shortName: true } },
        awayTeam: { select: { id: true, name: true, shortName: true } },
      },
    });
    res.json({
      data: matches.map((m) => ({
        ...m,
        rngSeed: signedInt32ToUint32(m.rngSeed),
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/simulate", async (req, res, next) => {
  try {
    const parsed = simulateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid body", details: parsed.error.flatten() });
      return;
    }

    const { homeTeamId, awayTeamId, seed } = parsed.data;

    if (homeTeamId === awayTeamId) {
      res.status(400).json({ error: "homeTeamId and awayTeamId must differ" });
      return;
    }

    const [home, away] = await Promise.all([
      prisma.team.findUnique({
        where: { id: homeTeamId },
        include: { players: true },
      }),
      prisma.team.findUnique({
        where: { id: awayTeamId },
        include: { players: true },
      }),
    ]);

    if (!home || !away) {
      res.status(404).json({ error: "One or both teams were not found" });
      return;
    }

    if (home.players.length === 0 || away.players.length === 0) {
      res.status(400).json({ error: "Both teams need at least one player" });
      return;
    }

    const rngSeed = seed ?? randomUint32();

    const { homeGoals, awayGoals, rngSeed: usedSeed } = simulateMatch({
      homePlayers: home.players,
      awayPlayers: away.players,
      seed: rngSeed >>> 0 === 0 ? 1 : rngSeed >>> 0,
    });

    const match = await prisma.match.create({
      data: {
        homeTeamId: home.id,
        awayTeamId: away.id,
        homeGoals,
        awayGoals,
        rngSeed: uint32ToSignedInt32(usedSeed),
      },
      include: {
        homeTeam: { select: { id: true, name: true, shortName: true } },
        awayTeam: { select: { id: true, name: true, shortName: true } },
      },
    });

    res.status(201).json({
      data: { ...match, rngSeed: signedInt32ToUint32(match.rngSeed) },
    });
  } catch (e) {
    next(e);
  }
});

export const matchesRouter = router;
