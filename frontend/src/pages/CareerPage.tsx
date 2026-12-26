import { useEffect, useState, type FormEvent } from "react";
import { advanceCareer, createCareer, getCareer, getTeams, performMarketAction, saveTrainingPlan, startLiveMatch, stepLiveMatch, nextSeason, renewContract } from "../api/client";
import type { CareerView, SavedCareer, TeamSummary, Tactics, MarketAction, TrainingPlan, MatchDecision } from "../types/models";

import { automatic, valid, positions, TacticsBoard } from "../components/TacticsBoard";
import { FinancePanel, MarketPanel, money } from "../components/EconomyPanels";
import { DevelopmentPanel, FitnessMeter, trainingLabels } from "../components/DevelopmentPanel";
import { CompetitionsPanel, RankingsPanel, roundLabel, scoreLabel } from "../components/CompetitionPanels";
import { SeasonPanel } from "../components/SeasonPanel";
import { MatchCentre, SavedMatch } from "../components/MatchCentre";

const STORAGE = "brasfootweb.careers.v1";
const field = "field";
const secondary = "secondary";
const primary = "action";
const panel = "panel panel-body";
const errorMessage = (e: unknown) => e instanceof Error ? e.message : "Ocorreu um erro.";
const tacticsKey = (id: string) => "brasfootweb.tactics.v1." + id;
function loadTactics(view: CareerView): Tactics {
  try {
    const t = JSON.parse(localStorage.getItem(tacticsKey(view.id)) ?? "null") as Tactics | null;
    if (t && ["4-3-3","4-4-2","3-5-2"].includes(t.formation) && ["balanced","attack","defense"].includes(t.style) && Array.isArray(t.lineup) && valid(view.roster,t)) return t;
  } catch { /* use defaults */ }
  return automatic(view.roster);
}
function readSaved(): SavedCareer[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter(x => x && typeof x.id === "string" && typeof x.token === "string" &&
      typeof x.name === "string" && typeof x.teamName === "string" && typeof x.managerName === "string");
  } catch { return []; }
}
function saveEntry(view: CareerView, token: string): SavedCareer {
  return { id: view.id, token, name: view.name, managerName: view.managerName,
    teamName: view.teams.find(t => t.id === view.managedTeamId)?.name ?? "Clube" };
}

export function CareerPage() {
  const [saved, setSaved] = useState(readSaved);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [name, setName] = useState("Minha carreira");
  const [managerName, setManagerName] = useState("");
  const [teamId, setTeamId] = useState("");
  const [leagueSize,setLeagueSize]=useState<6|12>(12);
  const [cupEnabled,setCupEnabled]=useState(true);
  const [recovery, setRecovery] = useState("");
  const [session, setSession] = useState<{ career: CareerView; token: string } | null>(null);
  const [tab, setTab] = useState<"overview" | "table" | "calendar" | "roster" | "tactics" | "market" | "finance" | "training" | "competitions" | "rankings" | "history">("overview");
  const [tactics, setTactics] = useState<Tactics | null>(null);
  const [marketPlayer, setMarketPlayer] = useState("");
  const [round, setRound] = useState(1);
  const [selectedFixture,setSelectedFixture]=useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    getTeams().then(result => {
      if (!cancelled) { setTeams(result); setTeamId(result[0]?.id ?? ""); }
    }).catch(e => { if (!cancelled) setError(errorMessage(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  function open(view: CareerView, token: string) {
    setSession({ career: view, token });
    setRound(Math.min(view.nextRound, view.totalRounds));
    setSelectedFixture("");
    setTab("overview");
    setMarketPlayer("");
    setTactics(loadTactics(view));
    const entry = saveEntry(view, token);
    const next = [entry, ...readSaved().filter(x => x.id !== entry.id)];
    setSaved(next);
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); }
    catch { setNotice("Não foi possível salvar neste navegador. Guarde a chave de recuperação."); }
  }
  async function start(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await createCareer({ name, managerName, teamId, leagueSize:teams.length>=12?leagueSize:6, cupEnabled });
      open(result.career, result.token);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  async function resume(id: string, token: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      open(await getCareer(id, token), token);
      setRecovery("");
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  function restore(event: FormEvent) {
    event.preventDefault();
    const match = /^([A-Za-z0-9_-]{1,128})\.([A-Za-z0-9_-]{43})$/.exec(recovery.trim());
    if (!match) { setError("Chave de recuperação inválida."); return; }
    void resume(match[1], match[2]);
  }
  async function advance() {
    if (!session || busy || session.career.finished || (tactics && !valid(session.career.roster,tactics))) return;
    setBusy(true); setError(""); setNotice("");
    const { career, token } = session;
    try {
      const updated = await advanceCareer(career.id, token, career.nextRound, tactics ?? undefined,career.season);
      setSession({ career: updated, token });
      if(tactics&&!valid(updated.roster,tactics)){
        const same={...automatic(updated.roster,tactics.formation),style:tactics.style};
        const repaired=valid(updated.roster,same)?same:{...automatic(updated.roster),style:tactics.style};
        setTactics(repaired);
        try{localStorage.setItem(tacticsKey(updated.id),JSON.stringify(repaired));}catch{/* valid in current session */}
        setNotice("Escalação ajustada devido à indisponibilidade de atletas.");
      }
      setRound(career.nextRound); setSelectedFixture(""); setTab("calendar");
    } catch (e) {
      setError(errorMessage(e));
      // Recover after a lost response or a concurrent request; never repeat an advance automatically.
      try {
        const current = await getCareer(career.id, token);
        setSession({ career: current, token });
        if(tactics&&!valid(current.roster,tactics)) setTactics(loadTactics(current));
        if (current.nextRound !== career.nextRound) {
          setRound(Math.min(current.nextRound - 1, current.totalRounds));
          setTab("calendar"); setNotice("Carreira sincronizada com o servidor.");
        }
      } catch { /* keep original error */ }
    } finally { setBusy(false); }
  }

  async function liveStart(){
    if(!session||busy)return;
    const {career,token}=session;
    setBusy(true);setError("");setNotice("");
    try{setSession({career:await startLiveMatch(career.id,token,career.nextRound,tactics??automatic(career.roster),career.season),token});}
    catch(e){setError(errorMessage(e));try{setSession({career:await getCareer(career.id,token),token});}catch{/* original error */}}
    finally{setBusy(false);}
  }
  async function liveStep(minutes:number,decision?:MatchDecision){
    if(!session||busy||!session.career.liveMatch)return;
    const {career,token}=session,live=career.liveMatch!;
    setBusy(true);setError("");
    try{
      const updated=await stepLiveMatch(career.id,token,live.round,live.match.revision,minutes,decision,career.season);
      setSession({career:updated,token});
      if(!updated.liveMatch){
        if(tactics&&!valid(updated.roster,tactics))setTactics(loadTactics(updated));
        setRound(live.round);setSelectedFixture(live.fixtureId);setTab("calendar");
        setNotice("Partida encerrada. Rodada, finanças e treinamento atualizados.");
      }
    }catch(e){setError(errorMessage(e));try{const current=await getCareer(career.id,token);setSession({career:current,token});if(!current.liveMatch){setRound(live.round);setSelectedFixture(live.fixtureId);setTab("calendar");setTactics(loadTactics(current));}}catch{/* original error */}}
    finally{setBusy(false);}
  }

  async function trade(action:MarketAction) {
    if(!session||busy||session.career.finished)return;
    const {career,token}=session;
    setBusy(true);setError("");setNotice("");
    try {
      const updated=await performMarketAction(career.id,token,action,career.season);
      setSession({career:updated,token});
      if(tactics&&!valid(updated.roster,tactics)){
        const sameFormation={...automatic(updated.roster,tactics.formation),style:tactics.style};
        const nextPlan=valid(updated.roster,sameFormation)?sameFormation:{...automatic(updated.roster),style:tactics.style};
        setTactics(nextPlan);
        try{localStorage.setItem(tacticsKey(career.id),JSON.stringify(nextPlan));}catch{/* session still valid */}
        setNotice("Operação realizada. A escalação foi ajustada após a transferência.");
      } else setNotice(action.type==="buy"?"Contratação concluída.":action.type==="accept"?"Venda concluída.":action.type==="list"?"Jogador anunciado. Confira as propostas.":"Mercado atualizado.");
    } catch(e) {
      setError(errorMessage(e));
      try {
        const current=await getCareer(career.id,token);
        setSession({career:current,token});
        if(tactics&&!valid(current.roster,tactics))setTactics(loadTactics(current));
      } catch{/* keep original error; do not retry automatically */}
    } finally {setBusy(false);}
  }

  async function changeTraining(plan:TrainingPlan){
    if(!session||busy||session.career.finished)return;
    const {career,token}=session;
    setBusy(true);setError("");setNotice("");
    try{
      const updated=await saveTrainingPlan(career.id,token,career.nextRound,plan,career.season);
      setSession({career:updated,token});setNotice("Plano de treinamento salvo.");
    }catch(e){
      setError(errorMessage(e));
      try{const current=await getCareer(career.id,token);setSession({career:current,token});if(tactics&&!valid(current.roster,tactics))setTactics(loadTactics(current));}catch{/* keep error */}
    }finally{setBusy(false);}
  }

  async function seasonAction(playerId?:string){
    if(!session||busy)return;
    const {career,token}=session;
    setBusy(true);setError("");setNotice("");
    try{
      const updated=playerId?await renewContract(career.id,token,career.season,playerId):await nextSeason(career.id,token,career.season);
      setSession({career:updated,token});
      if(!playerId){setRound(1);setSelectedFixture("");setTactics(loadTactics(updated));setTab("history");}
      setNotice(playerId?"Contrato renovado.":"Temporada "+updated.season+" iniciada. Confira as mudanças no elenco.");
    }catch(e){setError(errorMessage(e));try{const current=await getCareer(career.id,token);setSession({career:current,token});setTactics(loadTactics(current));}catch{/* preserve error */}}
    finally{setBusy(false);}
  }
  if (!session) return (
    <div className="space-y-3">
      <div>
        <h2 className="text-xl font-bold">Modo carreira</h2>
        <p className="text-sm muted">Assuma um clube e dispute uma liga com copa eliminatória opcional.</p>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      {saved.length > 0 && <section className={panel}>
        <h3 className="mb-3 font-semibold">Continuar carreira</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {saved.map(s => <button key={s.id} disabled={busy} onClick={() => void resume(s.id, s.token)}
            className="secondary text-left">
            <p className="font-bold">{s.name}</p>
            <p className="text-sm muted">{s.teamName} · {s.managerName}</p>
          </button>)}
        </div>
      </section>}
      <form className={panel + " space-y-3"} onSubmit={start}>
        <h3 className="font-semibold">Nova carreira</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Nome da carreira<input className={field} required maxLength={80} value={name} onChange={e => setName(e.target.value)} disabled={busy}/></label>
          <label className="space-y-1 text-sm">Treinador<input className={field} required maxLength={80} value={managerName} onChange={e => setManagerName(e.target.value)} disabled={busy}/></label>
        </div>
        <label className="block space-y-1 text-sm">Clube
          <select className={field} aria-label="Clube" required value={teamId} onChange={e => setTeamId(e.target.value)} disabled={loading || busy}>
            {!teams.length && <option value="">{loading ? "Carregando..." : "Nenhum clube disponível"}</option>}
            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Formato da liga<select className={field} value={teams.length>=12?leagueSize:6} disabled={busy} onChange={e=>setLeagueSize(Number(e.target.value) as 6|12)}><option value={6}>6 clubes · 10 rodadas</option>{teams.length>=12&&<option value={12}>12 clubes · 22 rodadas</option>}</select></label><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={cupEnabled} disabled={busy} onChange={e=>setCupEnabled(e.target.checked)}/> Disputar Copa Nacional após a liga</label></div>
        <button className={primary} disabled={busy || loading || !name.trim() || !managerName.trim() || !teamId}>{busy ? "Aguarde..." : "Iniciar temporada"}</button>
      </form>
      <form className={panel + " space-y-3"} onSubmit={restore}>
        <h3 className="font-semibold">Recuperar carreira</h3>
        <label className="block space-y-1 text-sm">Chave de recuperação<input className={field} value={recovery} onChange={e => setRecovery(e.target.value)} autoComplete="off" spellCheck={false} type="password" disabled={busy}/></label>
        <button className={secondary} disabled={busy || !recovery.trim()}>Abrir carreira</button>
      </form>
    </div>
  );

  const { career, token } = session;
  const team = career.teams.find(t => t.id === career.managedTeamId)!;
  const current = career.standings.find(t => t.id === team.id)!;
  const byId = new Map(career.teams.map(t => [t.id, t]));
  const next = career.fixtures.find(f => f.round === career.nextRound && (f.homeTeamId === team.id || f.awayTeamId === team.id));
  const code = career.id + "." + token;
  const selectedMatches = career.fixtures.filter(f => f.round === round);

  const plan = tactics ?? automatic(career.roster);
  const last = [...career.fixtures].reverse().find(f => f.homeGoals !== null && (f.homeTeamId === team.id || f.awayTeamId === team.id));
  function changeTactics(t: Tactics) {
    setTactics(t);
    try { localStorage.setItem(tacticsKey(career.id), JSON.stringify(t)); }
    catch { setNotice("As táticas serão usadas nesta sessão, mas não puderam ser salvas no navegador."); }
  }
  const tableView = <section className="panel">
    <div className="panel-title">Classificação geral <span>Temporada {career.season}</span></div>
    <div className="table-wrap"><table className="data-table">
      <caption className="sr-only">Classificação geral</caption>
      <thead><tr>{["#", "Clube", "PTS", "J", "V", "E", "D", "GP", "GC", "SG"].map(h => <th key={h} scope="col" className={h==="Clube"?"left":""}>{h}</th>)}</tr></thead>
      <tbody>{career.standings.map(s=><tr key={s.id} className={s.id===team.id?"managed":""}>
        <td>{s.position}</td><th scope="row" className="left">{s.name}</th><td className="points">{s.points}</td>
        {[s.played,s.wins,s.draws,s.losses,s.goalsFor,s.goalsAgainst,s.goalDifference].map((v,i)=><td key={i}>{v}</td>)}
      </tr>)}</tbody>
    </table></div>
  </section>;
  const calendarView = <section className="panel">
    <div className="panel-title">Calendário e resultados</div>
    <div className="panel-body flex items-center justify-between gap-2">
      <button className={secondary} disabled={round<=1} onClick={()=>setRound(r=>r-1)}>Anterior</button>
      <label><span className="sr-only">Rodada</span><select className={field} value={round} onChange={e=>setRound(Number(e.target.value))}>
        {Array.from({length:career.totalRounds},(_,i)=><option key={i} value={i+1}>{roundLabel(career,i+1)}</option>)}
      </select></label>
      <button className={secondary} disabled={round>=career.totalRounds} onClick={()=>setRound(r=>r+1)}>Próxima</button>
    </div>
    {!selectedMatches.length&&<p className="panel-body muted text-sm">Confrontos a definir.</p>}
    {selectedMatches.map(f=><div key={f.id} className={"fixture "+(f.homeTeamId===team.id||f.awayTeamId===team.id?"managed":"")}>
      <span>{byId.get(f.homeTeamId)?.name}</span>{f.homeGoals===null?<b>×</b>:<button className="fixture-score" onClick={()=>{setSelectedFixture(f.id);setTab("calendar");}} title="Ver relatório da partida">{scoreLabel(f)}</button>}<span>{byId.get(f.awayTeamId)?.name}</span>
    </div>)}
  </section>;
  const rosterView = <section className="panel">
    <div className="panel-title">Plantel do clube <span>{career.roster.length} atletas</span></div>
    <div className="table-wrap"><table className="data-table">
      <caption className="sr-only">Elenco da carreira</caption>
      <thead><tr>{["Jogador","Pos.","Idade","Físico","POT","ATA","CRI","DEF","Valor","Salário/rod.","Status"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{career.roster.map(p=><tr key={p.id}><th scope="row"><button className="player-link" onClick={()=>{setMarketPlayer(p.id);setTab("market");}}>{p.name}</button></th><td><span className="pos-label">{positions[p.position]}</span></td><td>{p.age}</td><td><FitnessMeter value={p.fitness}/></td><td>{p.potential}</td><td>{p.attack}</td><td>{p.creativity}</td><td>{p.defense}</td><td>{money(p.marketValue)}</td><td>{money(p.salary)}</td><td className={p.injuryRounds||p.suspended?"negative":""}>{p.injuryRounds?"Lesão · "+p.injuryRounds+" rod.":p.suspended?"Suspenso · "+p.suspensionMatches+" jogo(s)":p.suspensionMatches?"Punição adiada":plan.lineup.includes(p.id)?"Titular":"Reserva"}{p.retirementPlanned?" · Aposent. prevista":""}</td></tr>)}</tbody>
    </table></div>
    <div className="panel-body"><button className={secondary} onClick={()=>setTab("tactics")}>Alterar escalação</button></div>
  </section>;
  const played = selectedMatches.find(f=>f.id===selectedFixture&&f.homeGoals!==null)??selectedMatches.find(f=>f.homeGoals!==null && (f.homeTeamId===team.id||f.awayTeamId===team.id));
  const replay = played && played.homeGoals!==null && played.awayGoals!==null ? <SavedMatch key={played.id} careerId={career.id} token={token} fixture={played} home={byId.get(played.homeTeamId)!.name} away={byId.get(played.awayTeamId)!.name}/> : null;
  if(career.liveMatch){
    const live=career.liveMatch,fixture=career.fixtures.find(f=>f.id===live.fixtureId)!;
    return <div className="space-y-3"><div className="career-tools"><button className={secondary} disabled={busy} onClick={()=>setSession(null)}>← Minhas carreiras</button><button className={secondary} disabled={busy} onClick={()=>void resume(career.id,token)}>Atualizar</button><span className="muted text-xs">Partida salva automaticamente</span></div>
      {error&&<p role="alert" className="alert">{error}</p>}
      <MatchCentre match={live.match} home={byId.get(fixture.homeTeamId)!.name} away={byId.get(fixture.awayTeamId)!.name} round={live.round} fixture={fixture} live={live} busy={busy} failed={!!error} step={liveStep}/>
    </div>;
  }
  return (
    <div className="space-y-3">
      <div className="career-tools">
        <button className={secondary} disabled={busy} onClick={()=>{setSession(null);setError("");setNotice("");}}>← Minhas carreiras</button>
        <button className={secondary} disabled={busy} onClick={()=>void resume(career.id,token)}>Atualizar</button>
      </div>
      <section className="team-banner">
        <div className="club-tile" aria-hidden="true">{team.shortName}</div>
        <div><p className="muted text-xs">{career.name} · Temporada {career.season}</p><h2>{team.name}</h2><p className="muted text-xs">Treinador: {career.managerName}</p></div>
        <div className="team-stats">
          <div><b>{current.position}º</b>Posição</div><div><b>{current.points}</b>Pontos</div><div><b>{Math.min(career.nextRound-1,career.totalRounds)}/{career.totalRounds}</b>Rodadas</div>
        </div>
      </section>
      {error&&<p role="alert" className="alert">{error}</p>}
      {notice&&<p role="status" className="notice">{notice}</p>}
      <nav className="career-tabs" aria-label="Seções da carreira">
        {([["overview","Central"],["roster","Elenco"],["tactics","Táticas"],["table","Classificação"],["calendar","Calendário"],["market","Mercado"],["finance","Finanças"],["training","Treino"],["competitions","Competições"],["rankings","Estatísticas"],["history","Carreira"]] as const).map(([key,label])=><button key={key} aria-pressed={tab===key} onClick={()=>{setMarketPlayer("");setTab(key);}}>{label}</button>)}
      </nav>
      <div className="career-grid">
        <div className="space-y-3 min-w-0">
          {tab==="overview"&&<>{tableView}{calendarView}</>}
          {tab==="table"&&tableView}
          {tab==="calendar"&&<>{calendarView}{replay}</>}
          {tab==="roster"&&rosterView}
          {tab==="market"&&<MarketPanel career={career} busy={busy} action={trade} initialPlayer={marketPlayer}/>}
          {tab==="finance"&&<FinancePanel career={career}/>}
          {tab==="competitions"&&<CompetitionsPanel career={career} onMatch={f=>{setRound(f.round);setSelectedFixture(f.id);setTab("calendar");}}/>}
          {tab==="rankings"&&<RankingsPanel career={career}/>}
          {tab==="history"&&<SeasonPanel career={career} token={session.token} busy={busy} action={seasonAction}/>}
          {tab==="training"&&<DevelopmentPanel career={career} busy={busy} save={changeTraining}/>}
          {tab==="tactics"&&<TacticsBoard roster={career.roster} tactics={plan} onChange={changeTactics} disabled={busy||career.finished}/>}
        </div>
        <aside className="career-side">
          <section className="panel">
            <div className="panel-title">{career.finished?"Fim de temporada":"Próximo jogo"}</div>
            <div className="panel-body space-y-2">
              {career.finished?<><h3>Liga: {career.champion?.name}</h3>{career.cupChampion&&<p>Copa: {career.cupChampion.name}</p>}<p>Sua colocação final: {current.position}º.</p><button className="action w-full" onClick={()=>setTab("history")}>Preparar nova temporada</button></>:<>
              <p className="muted text-xs">{career.nextRound<=career.leagueRounds?"Próxima rodada · "+career.nextRound:"Copa · "+roundLabel(career,career.nextRound)}</p>
              <h3>{next?byId.get(next.homeTeamId)?.name+" × "+byId.get(next.awayTeamId)?.name:"Seu clube não joga nesta fase"}</h3>
              <p className="muted text-xs">{plan.formation} · {{balanced:"Equilibrado",attack:"Ofensivo",defense:"Defensivo"}[plan.style]}</p>
              {next&&<button className="action w-full" onClick={()=>void liveStart()} disabled={busy||!valid(career.roster,plan)}>Acompanhar partida</button>}
              <button className="secondary w-full" onClick={()=>void advance()} disabled={busy||!!next&&!valid(career.roster,plan)}>{busy?"Simulando rodada...":"Disputar rodada"}</button></>}
            </div>
          </section>
          <section className="panel"><div className="panel-title">Condição do elenco</div><div className="panel-body space-y-2"><FitnessMeter value={Math.round(career.roster.reduce((n,p)=>n+p.fitness,0)/Math.max(1,career.roster.length))}/><p className="muted text-xs">{career.roster.filter(p=>p.injuryRounds>0).length} lesionados · {career.roster.filter(p=>p.suspended).length} suspensos · Treino: {trainingLabels[career.trainingPlan]}</p><button className="secondary w-full" onClick={()=>setTab("training")}>Gerenciar treino</button></div></section>
          <section className="panel"><div className="panel-title">Caixa do clube</div><div className="panel-body space-y-2"><strong className={career.finance.balance<0?"negative text-xl":"positive text-xl"}>{money(career.finance.balance)}</strong><p className="muted text-xs">Folha por rodada: {money(career.finance.payroll)}</p><button className="secondary w-full" onClick={()=>setTab("finance")}>Ver finanças</button></div></section>
          <section className="panel">
            <div className="panel-title">Desempenho na liga</div>
            <div className="panel-body">
              <div className="grid grid-cols-3 text-center gap-1">
                {[["V",current.wins],["E",current.draws],["D",current.losses]].map(([label,value])=><div key={label} className="bg-green-50 border border-gray-200 p-2"><b className="block text-lg">{value}</b><span className="muted text-xs">{label}</span></div>)}
              </div>
              <p className="muted text-xs mt-2">Gols marcados: {current.goalsFor} · Sofridos: {current.goalsAgainst}</p>
            </div>
          </section>
          {last&&<section className="panel"><div className="panel-title">Último resultado</div><div className="panel-body text-center"><p>{byId.get(last.homeTeamId)?.name}</p><p className="text-2xl font-black text-green-900">{last.homeGoals} : {last.awayGoals}</p><p>{byId.get(last.awayTeamId)?.name}</p><button className="secondary w-full mt-2" onClick={()=>{setRound(last.round);setSelectedFixture(last.id);setTab("calendar");}}>Ver partida</button></div></section>}
        </aside>
      </div>
      <details className={panel}>
        <summary className="cursor-pointer text-sm font-medium">Chave de recuperação da carreira</summary>
        <p className="mt-2 text-xs muted">Guarde em local seguro. Quem tiver esta chave poderá acessar e avançar sua carreira.</p>
        <input className={field+" mt-2 font-mono text-xs"} aria-label="Chave de recuperação" readOnly value={code} onFocus={e=>e.target.select()}/>
        <button className={secondary+" mt-2"} onClick={async()=>{try{await navigator.clipboard.writeText(code);setNotice("Chave copiada.");}catch{setNotice("Selecione e copie a chave manualmente.");}}}>Copiar chave</button>
      </details>
    </div>
  );
}
