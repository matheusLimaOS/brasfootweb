import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { ENGINE_VERSION, simulateMatch } from "../../simulation/engine";
import { selectLineup } from "../../simulation/lineup";
import { randomUint32, signedInt32ToUint32, uint32ToSignedInt32 } from "../../simulation/rng";

const router = Router();
const teamIdSchema = z.string().trim().min(1).max(128);
const simulateBodySchema = z.object({
  homeTeamId: teamIdSchema,
  awayTeamId: teamIdSchema,
}).strict();
const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
});
const teamSelect = { id: true, name: true, shortName: true } as const;
const matchSummary = {
  id: true, homeTeamId: true, awayTeamId: true, homeGoals: true,
  awayGoals: true, rngSeed: true, simulatedAt: true, engineVersion: true,
  homeTeam: { select: teamSelect },
  awayTeam: { select: teamSelect },
} as const;
function normalize<T extends { rngSeed: number }>(match: T): T {
  return { ...match, rngSeed: signedInt32ToUint32(match.rngSeed) };
}

router.get("/", async (req, res, next) => {
  try {
    const query = paginationSchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: "Paginação inválida." });
      return;
    }
    const { limit, offset } = query.data;
    const [matches, total] = await prisma.$transaction([
      prisma.match.findMany({
        take: limit, skip: offset,
        orderBy: [{ simulatedAt: "desc" }, { id: "desc" }],
        select: matchSummary,
      }),
      prisma.match.count(),
    ]);
    res.json({ data: matches.map(normalize), pagination: { limit, offset, total } });
  } catch (e) {
    next(e);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      include: { homeTeam: { select: teamSelect }, awayTeam: { select: teamSelect } },
    });
    if (!match) {
      res.status(404).json({ error: "Partida não encontrada." });
      return;
    }
    res.json({ data: normalize(match) });
  } catch (e) {
    next(e);
  }
});

router.post("/simulate", async (req, res, next) => {
  try {
    const parsed = simulateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Informe os dois clubes; a seed é gerada pelo servidor." });
      return;
    }
    const { homeTeamId, awayTeamId } = parsed.data;
    if (homeTeamId === awayTeamId) {
      res.status(400).json({ error: "Os dois clubes precisam ser diferentes." });
      return;
    }
    const [home, away] = await Promise.all([
      prisma.team.findUnique({ where: { id: homeTeamId }, include: { players: true } }),
      prisma.team.findUnique({ where: { id: awayTeamId }, include: { players: true } }),
    ]);
    if (!home || !away) {
      res.status(404).json({ error: "Um ou ambos os clubes não foram encontrados." });
      return;
    }
    const homePlayers = selectLineup(home.players);
    const awayPlayers = selectLineup(away.players);
    if (!homePlayers || !awayPlayers) {
      res.status(422).json({ error: "Cada clube precisa de jogadores válidos suficientes para escalar 11 titulares em 4-3-3." });
      return;
    }
    const result = simulateMatch({ homePlayers, awayPlayers, seed: randomUint32() });
    const match = await prisma.match.create({
      data: {
        homeTeamId, awayTeamId,
        homeGoals: result.homeGoals, awayGoals: result.awayGoals,
        rngSeed: uint32ToSignedInt32(result.rngSeed),
        engineVersion: ENGINE_VERSION,
        simulationInput: { formation: "4-3-3", homePlayers, awayPlayers },
      },
      include: { homeTeam: { select: teamSelect }, awayTeam: { select: teamSelect } },
    });
    res.status(201).json({ data: normalize(match) });
  } catch (e) {
    next(e);
  }
});
export const matchesRouter = router;
