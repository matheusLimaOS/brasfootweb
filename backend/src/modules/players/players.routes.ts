import { Router } from "express";
import { prisma } from "../../lib/prisma";

const router = Router({ mergeParams: true });

router.get("/", async (req, res, next) => {
  try {
    const { teamId } = req.params as { teamId?: string };
    if (!teamId) {
      res.status(400).json({ error: "Missing teamId" });
      return;
    }
    const players = await prisma.player.findMany({
      where: { teamId },
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    res.json({ data: players });
  } catch (e) {
    next(e);
  }
});

export const teamPlayersRouter = router;
