export type PlayerPosition =
  | "GOALKEEPER"
  | "DEFENDER"
  | "MIDFIELDER"
  | "FORWARD";

export type TeamSummary = {
  id: string;
  name: string;
  shortName: string;
  createdAt: string;
  updatedAt: string;
  _count: { players: number };
};

/** Resposta de GET /api/teams/:id — inclui contagem de jogadores. */
export type TeamDetailResponse = {
  id: string;
  name: string;
  shortName: string;
  createdAt: string;
  updatedAt: string;
  _count: { players: number };
};

export type PlayerRow = {
  id: string;
  teamId: string;
  name: string;
  position: PlayerPosition;
  attack: number;
  creativity: number;
  defense: number;
};

export type MatchRow = {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  homeGoals: number;
  awayGoals: number;
  rngSeed: number;
  engineVersion: string | null;
  simulationInput?: {
    formation: string;
    homePlayers: Pick<PlayerRow, "id" | "name" | "position" | "attack" | "creativity" | "defense">[];
    awayPlayers: Pick<PlayerRow, "id" | "name" | "position" | "attack" | "creativity" | "defense">[];
  } | null;
  simulatedAt: string;
  homeTeam: { id: string; name: string; shortName: string };
  awayTeam: { id: string; name: string; shortName: string };
};

export type ApiList<T> = { data: T };
export type ApiError = { error: string; details?: unknown };

export type CareerTeam = { id: string; name: string; shortName: string };
export type CareerStanding = CareerTeam & {
  position: number; played: number; wins: number; draws: number; losses: number;
  goalsFor: number; goalsAgainst: number; goalDifference: number; points: number;
};
export type CareerFixture = {
  id: string; round: number; homeTeamId: string; awayTeamId: string;
  homeGoals: number | null; awayGoals: number | null; engineVersion?:string|null; competition:"LEAGUE"|"CUP"; winnerTeamId:string|null;homePenalties:number|null;awayPenalties:number|null;
};
export type CareerView = {
  id: string; name: string; managerName: string; season: number;
  nextRound: number; totalRounds: number; finished: boolean; updatedAt: string;
  managedTeamId: string; teams: CareerTeam[]; standings: CareerStanding[];
  roster: CareerPlayer[]; fixtures: CareerFixture[];
  market: CareerPlayer[]; offers: TransferOffer[]; finance: CareerFinance;
  champion: CareerStanding | null; liveMatch:LiveSession|null; leagueRounds:number;leagueFinished:boolean;cupEnabled:boolean;cupChampion:CareerTeam|null;rankings:RankingRow[];
  trainingPlan:TrainingPlan; developmentReports:DevelopmentReport[]; history:SeasonArchive[]; rosterEvents:RosterEvent[];
};
export type SavedCareer = { id: string; token: string; name: string; teamName: string; managerName: string };

export type Formation = "4-3-3" | "4-4-2" | "3-5-2";
export type PlayingStyle = "balanced" | "attack" | "defense";
export type Tactics = { formation: Formation; style: PlayingStyle; lineup: string[] };

export type CareerPlayer = PlayerRow & { joinedSeason:number; renewal:RenewalQuote|null; age:number; marketValue:number; salary:number; contractUntil:number; listed:boolean; canRelease:boolean; fitness:number; potential:number; developmentXp:number; injuryRounds:number; retirementPlanned:boolean;disciplineYellows:number;suspensionMatches:number;suspended:boolean };
export type TransferOffer = {id:string;playerId:string;playerName:string;buyerTeamId:string;amount:number;season:number;round:number;status:"PENDING"|"ACCEPTED"|"REJECTED"|"CANCELLED"};
export type FinanceEntry = {id:string;season:number;round:number;kind:"OPENING"|"PURCHASE"|"SALE"|"WAGES"|"GATE"|"PRIZE"|"CONTRACT";amount:number;description:string;createdAt:string};
export type CareerFinance = {balance:number;payroll:number;income:number;expenses:number;ledger:FinanceEntry[]};
export type MarketAction = {type:"buy";playerId:string;teamId:string}|{type:"list"|"unlist";playerId:string}|{type:"accept"|"reject";offerId:string};

export type TrainingPlan = "BALANCED"|"REST"|"ATTACK"|"TECHNIQUE"|"DEFENSE";
export type DevelopmentReport = {id:string;playerId:string;playerName:string;season:number;round:number;plan:TrainingPlan;played:boolean;fitnessBefore:number;fitnessAfter:number;injuryBefore:number;injuryAfter:number;attackDelta:number;creativityDelta:number;defenseDelta:number;ageDelta:number};

export type MatchSide = "home"|"away";
export type MatchAthlete = Pick<PlayerRow,"id"|"name"|"position"|"attack"|"creativity"|"defense"> & {fitness:number};
export type MatchPlayerStats = {id:string;name:string;position:PlayerPosition;minutes:number;goals:number;assists:number;shots:number;yellow:number;red:boolean};
export type MatchEvent = {minute:number;kind:"KICKOFF"|"SHOT"|"SAVE"|"GOAL"|"FOUL"|"YELLOW"|"RED"|"SUB"|"STYLE"|"HALFTIME"|"END";side?:MatchSide;player?:string;playerName?:string;other?:string;otherName?:string;style?:PlayingStyle};
export type MatchSideState = {formation:Formation;style:PlayingStyle;players:MatchAthlete[];active:string[];used:string[];substitutions:number;goals:number;shots:number;onTarget:number;fouls:number;possessionTicks:number;stats:MatchPlayerStats[]};
export type MatchReport = {minute:number;revision:number;home:MatchSideState;away:MatchSideState;events:MatchEvent[]};
export type LiveSession = {fixtureId:string;round:number;managedSide:MatchSide;match:MatchReport};
export type MatchDecision = {style?:PlayingStyle;substitution?:{out:string;in:string}};

export type RankingRow={playerId:string;playerName:string;teamId:string;competition:string;matches:number;minutes:number;goals:number;assists:number;shots:number;yellow:number;red:number};

export type RenewalQuote={contractUntil:number;salary:number;fee:number};
export type SeasonArchive={season:number;completedAt:string;summary:{managerName:string;managedTeamId:string;standings:CareerStanding[];champion:CareerStanding;cupChampion:CareerTeam|null;rankings:RankingRow[];balance:number}};
export type RosterEvent={id:string;season:number;teamId:string;playerId:string;playerName:string;type:"RETIRED"|"EXPIRED"|"YOUTH"|"RENEWED";description:string;createdAt:string};
export type SeasonDetail=SeasonArchive & {fixtures:CareerFixture[]};
