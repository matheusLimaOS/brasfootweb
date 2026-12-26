import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { advanceCareer, CareerError, createCareer, getCareer, marketAction, setTrainingPlan, startLiveMatch, stepLiveMatch, getMatchReport, nextSeason, renewContract, getSeasonHistory } from "./careers.service";

const router = Router();
const id = z.string().trim().min(1).max(128);
const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  managerName: z.string().trim().min(1).max(80),
  teamId: id,
  cupEnabled:z.boolean().optional(),
  leagueSize:z.union([z.literal(6),z.literal(12)]).optional(),
}).strict();
const season=z.number().int().min(1).max(1000000);
const advanceSchema = z.object({ expectedSeason:season.optional(), expectedRound: z.number().int().min(1).max(100),
  tactics: z.object({
    formation: z.enum(["4-3-3", "4-4-2", "3-5-2"]),
    style: z.enum(["balanced", "attack", "defense"]),
    lineup: z.array(id).length(11),
  }).strict().optional(),
}).strict();

function credentials(req: Request) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get("authorization") ?? "")?.[1];
  if (!token) throw new CareerError(401, "Chave da carreira necessária.");
  const careerId = id.safeParse(req.params.careerId);
  if (!careerId.success) throw new CareerError(404, "Carreira não encontrada.");
  return { id: careerId.data, token };
}
function handle(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof CareerError) res.status(error.status).json({ error: error.message });
  else next(error);
}
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.post("/", async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) throw new CareerError(400, "Informe nome da carreira, treinador e clube.");
    res.status(201).json({ data: await createCareer(parsed.data) });
  } catch (error) { handle(error, res, next); }
});
router.get("/:careerId", async (req, res, next) => {
  try {
    const { id, token } = credentials(req);
    res.json({ data: await getCareer(id, token) });
  } catch (error) { handle(error, res, next); }
});
router.post("/:careerId/advance", async (req, res, next) => {
  try {
    const { id, token } = credentials(req);
    const parsed = advanceSchema.safeParse(req.body);
    if (!parsed.success) throw new CareerError(400, "Rodada esperada inválida.");
    res.json({ data: await advanceCareer(id, token, parsed.data.expectedRound, parsed.data.tactics,parsed.data.expectedSeason) });
  } catch (error) { handle(error, res, next); }
});
const marketSchema=z.discriminatedUnion("type",[
  z.object({expectedSeason:season.optional(),type:z.literal("buy"),playerId:id,teamId:id}).strict(),
  z.object({expectedSeason:season.optional(),type:z.literal("list"),playerId:id}).strict(),
  z.object({expectedSeason:season.optional(),type:z.literal("unlist"),playerId:id}).strict(),
  z.object({expectedSeason:season.optional(),type:z.literal("accept"),offerId:id}).strict(),
  z.object({expectedSeason:season.optional(),type:z.literal("reject"),offerId:id}).strict(),
]);
router.post("/:careerId/market",async(req,res,next)=>{
  try {
    const {id,token}=credentials(req);
    const parsed=marketSchema.safeParse(req.body);
    if(!parsed.success) throw new CareerError(400,"Operação de mercado inválida.");
    res.json({data:await marketAction(id,token,parsed.data,parsed.data.expectedSeason)});
  } catch(error){handle(error,res,next);}
});
const trainingSchema=z.object({expectedSeason:season.optional(),expectedRound:z.number().int().min(1).max(100),plan:z.enum(["BALANCED","REST","ATTACK","TECHNIQUE","DEFENSE"])}).strict();
router.post("/:careerId/training",async(req,res,next)=>{
  try {
    const {id,token}=credentials(req);
    const parsed=trainingSchema.safeParse(req.body);
    if(!parsed.success)throw new CareerError(400,"Plano de treinamento inválido.");
    res.json({data:await setTrainingPlan(id,token,parsed.data.expectedRound,parsed.data.plan,parsed.data.expectedSeason)});
  }catch(error){handle(error,res,next);}
});
router.post("/:careerId/live/start",async(req,res,next)=>{
  try{const {id,token}=credentials(req);const parsed=advanceSchema.safeParse(req.body);
    if(!parsed.success)throw new CareerError(400,"Dados de partida inválidos.");
    res.json({data:await startLiveMatch(id,token,parsed.data.expectedRound,parsed.data.tactics,parsed.data.expectedSeason)});
  }catch(error){handle(error,res,next);}
});
const stepSchema=z.object({expectedSeason:season.optional(),expectedRound:z.number().int().min(1).max(100),expectedRevision:z.number().int().min(0),minutes:z.number().int().min(0).max(45),
  decision:z.object({style:z.enum(["balanced","attack","defense"]).optional(),substitution:z.object({out:id,in:id}).strict().optional()}).strict().refine(d=>!!d.style||!!d.substitution).optional()
}).strict().refine(d=>d.minutes>0||!!d.decision);
router.post("/:careerId/live/step",async(req,res,next)=>{
  try{const {id,token}=credentials(req);const parsed=stepSchema.safeParse(req.body);
    if(!parsed.success)throw new CareerError(400,"Comando de partida inválido.");
    const {expectedRound,expectedRevision,minutes,decision}=parsed.data;
    res.json({data:await stepLiveMatch(id,token,expectedRound,expectedRevision,minutes,decision,parsed.data.expectedSeason)});
  }catch(error){handle(error,res,next);}
});
router.get("/:careerId/fixtures/:fixtureId/report",async(req,res,next)=>{
  try{const {id:careerId,token}=credentials(req);const fixtureId=id.safeParse(req.params.fixtureId);if(!fixtureId.success)throw new CareerError(404,"Partida não encontrada.");
    res.json({data:await getMatchReport(careerId,token,fixtureId.data)});
  }catch(error){handle(error,res,next);}
});

router.post("/:careerId/season/next",async(req,res,next)=>{
  try{const {id,token}=credentials(req);const p=z.object({expectedSeason:season}).strict().safeParse(req.body);
    if(!p.success)throw new CareerError(400,"Temporada inválida.");
    res.json({data:await nextSeason(id,token,p.data.expectedSeason)});
  }catch(error){handle(error,res,next);}
});
router.post("/:careerId/contracts/renew",async(req,res,next)=>{
  try{const {id:careerId,token}=credentials(req);const p=z.object({expectedSeason:season,playerId:id}).strict().safeParse(req.body);
    if(!p.success)throw new CareerError(400,"Renovação inválida.");
    res.json({data:await renewContract(careerId,token,p.data.expectedSeason,p.data.playerId)});
  }catch(error){handle(error,res,next);}
});
router.get("/:careerId/seasons/:season",async(req,res,next)=>{
  try{const {id,token}=credentials(req);const p=season.safeParse(Number(req.params.season));
    if(!p.success)throw new CareerError(400,"Temporada inválida.");
    res.json({data:await getSeasonHistory(id,token,p.data)});
  }catch(error){handle(error,res,next);}
});
export const careersRouter = router;
