import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { teamPlayersRouter } from "../players/players.routes";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const teams = await prisma.team.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        shortName: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { players: true } },
      },
    });
    res.json({ data: teams });
  } catch (e) {
    next(e);
  }
});

router.get("/:teamId", async (req, res, next) => {
  try {
    const { teamId } = req.params as { teamId: string };
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        _count: { select: { players: true } },
      },
    });
    if (!team) {
      res.status(404).json({ error: "Team not found" });
      return;
    }
    res.json({ data: team });
  } catch (e) {
    next(e);
  }
});

router.use("/:teamId/players", teamPlayersRouter);

export const teamsRouter = router;
