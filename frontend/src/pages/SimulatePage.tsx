import { useEffect, useState } from "react";
import { MatchReplay } from "../components/MatchReplay";
import { Link } from "react-router-dom";
import { getTeams, simulateMatch } from "../api/client";
import type { MatchRow, TeamSummary } from "../types/models";

export function SimulatePage() {
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [homeId, setHomeId] = useState("");
  const [awayId, setAwayId] = useState("");
  const [result, setResult] = useState<MatchRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getTeams();
        if (!cancelled) {
          setTeams(data);
          if (data.length >= 2) {
            setHomeId(data[0].id);
            setAwayId(data[1].id);
          }
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Erro ao carregar clubes");
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSimulate() {
    setError(null);
    setResult(null);
    if (!homeId || !awayId) {
      setError("Selecione mandante e visitante.");
      return;
    }
    if (homeId === awayId) {
      setError("Os dois clubes precisam ser diferentes.");
      return;
    }
    setLoading(true);
    try {
      const match = await simulateMatch(homeId, awayId);
      setResult(match);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha na simulação");
    } finally {
      setLoading(false);
    }
  }

  if (bootLoading) {
    return <p className="text-slate-600">Carregando clubes…</p>;
  }

  if (error && teams.length === 0) {
    return (
      <div className="rounded-sm border border-red-900 bg-red-50/40 p-4 text-red-800">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-green-950">Simular partida</h2>
        <p className="text-sm text-slate-600">
          Escolha os clubes para disputar um amistoso. Escalação automática em 4-3-3.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-slate-700">Mandante</span>
          <select
            className="w-full rounded-sm border border-gray-400 bg-white px-3 py-2 text-green-950"
            disabled={loading}
            value={homeId}
            onChange={(e) => setHomeId(e.target.value)}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-slate-700">Visitante</span>
          <select
            className="w-full rounded-sm border border-gray-400 bg-white px-3 py-2 text-green-950"
            disabled={loading}
            value={awayId}
            onChange={(e) => setAwayId(e.target.value)}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onSimulate}
          disabled={loading || teams.length < 2 || homeId === awayId}
          className="rounded-sm bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Simulando…" : "Simular"}
        </button>
        <Link
          to="/historico"
          className="rounded-sm border border-gray-400 px-4 py-2 text-sm text-slate-800 hover:bg-white"
        >
          Ver histórico
        </Link>
      </div>

      {error && (
        <div className="rounded-sm border border-amber-900 bg-amber-50/30 p-3 text-sm text-amber-900">
          {error}
        </div>
      )}

      {result && <MatchReplay key={result.id} matchId={result.id} home={result.homeTeam.name} away={result.awayTeam.name} homeGoals={result.homeGoals} awayGoals={result.awayGoals}/>}
      {result && (
        <div className="rounded-sm border border-emerald-900/60 bg-green-50/20 p-4">
          <p className="text-sm text-green-800/90">Resultado</p>
          <p className="mt-2 text-2xl font-bold text-green-950">
            {result.homeTeam.name}{" "}
            <span className="text-green-800">{result.homeGoals}</span>
            <span className="mx-2 text-slate-600">×</span>
            <span className="text-green-800">{result.awayGoals}</span>{" "}
            {result.awayTeam.name}
          </p>
          {result.simulationInput && (
            <details className="mt-4 text-sm text-slate-700">
              <summary className="cursor-pointer font-medium">Titulares · {result.simulationInput.formation}</summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {[
                  { name: result.homeTeam.name, players: result.simulationInput.homePlayers },
                  { name: result.awayTeam.name, players: result.simulationInput.awayPlayers },
                ].map(team => (
                  <div key={team.name}>
                    <h3 className="mb-2 font-medium text-green-950">{team.name}</h3>
                    <ul className="space-y-1">
                      {team.players.map(player => <li key={player.id}>{player.name}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          )}
          <p className="mt-2 text-xs text-slate-600">
            Motor {result.engineVersion ?? "legado"} · ID da partida: {result.id}
          </p>
        </div>
      )}
    </div>
  );
}
