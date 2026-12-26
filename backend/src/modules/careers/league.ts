export type ScheduledFixture = { round: number; homeTeamId: string; awayTeamId: string };
export type LeagueTeam = { id: string; name: string; shortName: string };
export type LeagueResult = ScheduledFixture & { homeGoals: number | null; awayGoals: number | null };

export function generateSchedule(teamIds: readonly string[]): ScheduledFixture[] {
  if (teamIds.length < 2 || new Set(teamIds).size !== teamIds.length || teamIds.some(id => !id)) {
    throw new Error("Liga requer ao menos dois clubes distintos.");
  }
  const rotation: (string | null)[] = [...teamIds];
  if (rotation.length % 2) rotation.push(null);
  const rounds = rotation.length - 1;
  const firstLeg: ScheduledFixture[] = [];
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < rotation.length / 2; i++) {
      const a = rotation[i], b = rotation[rotation.length - 1 - i];
      if (a === null || b === null) continue;
      const swap = i === 0 ? r % 2 === 1 : i % 2 === 1;
      firstLeg.push({ round: r + 1, homeTeamId: swap ? b : a, awayTeamId: swap ? a : b });
    }
    rotation.splice(1, 0, rotation.pop()!);
  }
  return [...firstLeg, ...firstLeg.map(f => ({
    round: f.round + rounds, homeTeamId: f.awayTeamId, awayTeamId: f.homeTeamId,
  }))];
}

export type Standing = LeagueTeam & {
  position: number; played: number; wins: number; draws: number; losses: number;
  goalsFor: number; goalsAgainst: number; goalDifference: number; points: number;
};

export function calculateStandings(teams: readonly LeagueTeam[], fixtures: readonly LeagueResult[]): Standing[] {
  const table = new Map<string, Standing>(teams.map(team => [team.id, {
    ...team, position: 0, played: 0, wins: 0, draws: 0, losses: 0,
    goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0,
  }]));
  for (const match of fixtures) {
    if (match.homeGoals === null && match.awayGoals === null) continue;
    if (match.homeGoals === null || match.awayGoals === null ||
      !Number.isInteger(match.homeGoals) || !Number.isInteger(match.awayGoals) ||
      match.homeGoals < 0 || match.awayGoals < 0 || match.homeTeamId === match.awayTeamId) {
      throw new Error("Resultado inconsistente.");
    }
    const home = table.get(match.homeTeamId), away = table.get(match.awayTeamId);
    if (!home || !away) throw new Error("Clube fora da competição.");
    home.played++; away.played++;
    home.goalsFor += match.homeGoals; home.goalsAgainst += match.awayGoals;
    away.goalsFor += match.awayGoals; away.goalsAgainst += match.homeGoals;
    if (match.homeGoals > match.awayGoals) { home.wins++; away.losses++; }
    else if (match.homeGoals < match.awayGoals) { away.wins++; home.losses++; }
    else { home.draws++; away.draws++; }
  }
  for (const row of table.values()) {
    row.goalDifference = row.goalsFor - row.goalsAgainst;
    row.points = row.wins * 3 + row.draws;
  }
  return [...table.values()].sort((a, b) => b.points - a.points || b.wins - a.wins ||
    b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor ||
    (a.shortName < b.shortName ? -1 : a.shortName > b.shortName ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((row, index) => ({ ...row, position: index + 1 }));
}
