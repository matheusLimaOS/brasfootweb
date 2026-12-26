import "dotenv/config";
import cors from "cors";
import express from "express";
import { prisma } from "./lib/prisma";
import { teamsRouter } from "./modules/teams/teams.routes";
import { careersRouter } from "./modules/careers/careers.routes";
import { matchesRouter } from "./modules/matches/matches.routes";

const app = express();
const port = Number(process.env.PORT ?? 4000);
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

app.use(
  cors({
    origin: frontendOrigin,
    credentials: false,
  }),
);
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, database: "up" });
  } catch {
    res.status(503).json({ ok: false, database: "down" });
  }
});

app.use("/api/teams", teamsRouter);
app.use("/api/matches", matchesRouter);
app.use("/api/careers", careersRouter);

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof SyntaxError && "status" in err && err.status === 400) {
      res.status(400).json({ error: "JSON inválido." });
      return;
    }
    if (err instanceof Error && "status" in err && err.status === 413) {
      res.status(413).json({ error: "Corpo da requisição muito grande." });
      return;
    }
    console.error(err);
    void _next;
    res.status(500).json({ error: "Internal server error" });
  },
);

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
