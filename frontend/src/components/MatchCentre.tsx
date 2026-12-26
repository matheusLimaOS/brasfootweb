import {useEffect,useState} from "react";
import {getMatchReport} from "../api/client";
import type {MatchReport,MatchSideState,MatchEvent,LiveSession,MatchDecision,PlayingStyle,CareerFixture,MatchSide} from "../types/models";
import {positions} from "./TacticsBoard";
import {MatchReplay} from "./MatchReplay";
const styles:Record<PlayingStyle,string>={balanced:"Equilibrado",attack:"Ofensivo",defense:"Defensivo"};
const icons:Record<MatchEvent["kind"],string>={KICKOFF:"▶",SHOT:"◉",SAVE:"◈",GOAL:"⚽",FOUL:"!",YELLOW:"▮",RED:"▮",SUB:"⇄",STYLE:"↔",HALFTIME:"Ⅱ",END:"■"};
function narration(e:MatchEvent){
  switch(e.kind){
    case "KICKOFF":return "Começa a partida.";
    case "HALFTIME":return "Intervalo.";
    case "END":return "Fim de jogo.";
    case "GOAL":return `GOL! ${e.playerName}${e.otherName?" · assistência de "+e.otherName:""}.`;
    case "SHOT":return e.playerName+" finaliza para fora.";
    case "SAVE":return "Finalização de "+e.playerName+" defendida.";
    case "FOUL":return e.playerName+" comete falta.";
    case "YELLOW":return "Cartão amarelo para "+e.playerName+".";
    case "RED":return e.playerName+" é expulso.";
    case "SUB":return "Sai "+e.playerName+" · entra "+e.otherName+".";
    case "STYLE":return "Postura alterada para "+styles[e.style!]+".";
  }
}
function StatRows({match}:{match:MatchReport}){
  const h=match.home,a=match.away;
  const possession=match.minute?Math.round(h.possessionTicks/match.minute*100):50;
  const rows:[string,number,number,boolean?][]=[["Posse de bola",possession,100-possession,true],["Finalizações",h.shots,a.shots],["No alvo",h.onTarget,a.onTarget],["Faltas",h.fouls,a.fouls],["Amarelos",h.stats.reduce((n,p)=>n+p.yellow,0),a.stats.reduce((n,p)=>n+p.yellow,0)],["Vermelhos",h.stats.filter(p=>p.red).length,a.stats.filter(p=>p.red).length],["Substituições",h.substitutions,a.substitutions]];
  return <div className="match-stat-list">{rows.map(([label,x,y,pct])=><div className="match-stat" key={label}><b>{x}{pct?"%":""}</b><div><span>{label}</span><div className="match-bar"><i style={{width:(x+y?x/(x+y)*100:50)+"%"}}/><i style={{width:(x+y?y/(x+y)*100:50)+"%"}}/></div></div><b>{y}{pct?"%":""}</b></div>)}</div>;
}
function PlayerTable({side,name}:{side:MatchSideState;name:string}){
  return <section className="panel"><div className="panel-title">{name}<span>{side.formation} · {styles[side.style]}</span></div><div className="table-wrap"><table className="data-table match-player-table"><caption className="sr-only">Estatísticas de {name}</caption><thead><tr>{["Jogador","Pos.","MIN","G","AST","FIN","CA","CV"].map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{side.stats.filter(p=>side.used.includes(p.id)).map(p=><tr key={p.id}><th scope="row" className="left">{p.name}{side.active.includes(p.id)?<span className="match-active-dot" title="Em campo"/>:null}</th><td>{positions[p.position]}</td><td>{p.minutes}</td><td>{p.goals||"–"}</td><td>{p.assists||"–"}</td><td>{p.shots||"–"}</td><td className={p.yellow?"yellow-card":""}>{p.yellow||"–"}</td><td className={p.red?"negative":""}>{p.red?"1":"–"}</td></tr>)}</tbody></table></div></section>;
}
export function MatchCentre({match,home,away,round,fixture,live,busy=false,failed=false,step}:{match:MatchReport;home:string;away:string;round:number;fixture?:CareerFixture;live?:LiveSession;busy?:boolean;failed?:boolean;step?:(minutes:number,decision?:MatchDecision)=>void}){
  const [auto,setAuto]=useState(false);
  const [out,setOut]=useState("");
  const [incoming,setIncoming]=useState("");
  const [filter,setFilter]=useState<"all"|"highlights">("all");
  const side=live?match[live.managedSide]:null;
  const onField=side?.players.filter(p=>side.active.includes(p.id))??[];
  const outgoing=onField.find(p=>p.id===out);
  const bench=side?.players.filter(p=>!side.used.includes(p.id)&&p.position===outgoing?.position)??[];
  const atHalf=match.minute===45;
  useEffect(()=>{if(atHalf||failed)setAuto(false);},[atHalf,failed]);
  useEffect(()=>{
    if(!auto||busy||!live||atHalf||failed)return;
    const timer=window.setTimeout(()=>step?.(5),750);
    return ()=>window.clearTimeout(timer);
  },[auto,busy,live,atHalf,failed,step]);
  useEffect(()=>{if(out&&!onField.some(p=>p.id===out)){setOut("");setIncoming("");}},[out,onField]);
  const events=match.events.filter(e=>filter==="all"||!["SHOT","SAVE","FOUL"].includes(e.kind));
  const names:Record<MatchSide,string>={home,away};
  return <div className="match-centre space-y-3">
    <section className="match-score-panel">
      <div className="match-topline"><span>{fixture?.competition==="CUP"?"COPA NACIONAL":"LIGA · RODADA "+round}</span><span className="match-status">{match.minute===90?"ENCERRADA":atHalf?"INTERVALO":match.minute===0?"PRÉ-JOGO":"EM ANDAMENTO"}</span></div>
      <div className="match-score-grid"><div className="match-team"><span className="match-team-mark">{home.slice(0,3).toUpperCase()}</span><b>{home}</b><small>{match.home.formation}</small></div><div className="match-score-main"><div>{match.home.goals}<span>:</span>{match.away.goals}</div><time>{match.minute}′</time></div><div className="match-team"><span className="match-team-mark away">{away.slice(0,3).toUpperCase()}</span><b>{away}</b><small>{match.away.formation}</small></div></div>
      {fixture?.winnerTeamId&&<div className="text-center text-sm mb-2">{fixture.homePenalties!==null?"Pênaltis: "+fixture.homePenalties+" × "+fixture.awayPenalties+" · ":""}{fixture.winnerTeamId===fixture.homeTeamId?home:away} classificado / vencedor</div>}
      {match.events.some(e=>e.kind==="GOAL")&&<div className="match-scorers">{(["home","away"] as const).map(s=><div key={s}>{match.events.filter(e=>e.kind==="GOAL"&&e.side===s).map((e,i)=><span key={i}>{e.playerName} {e.minute}′</span>)}</div>)}</div>}
      <div className="match-progress"><progress max={90} value={match.minute} aria-label="Tempo de partida"/><span>0′</span><span>45′</span><span>90′</span></div>
      {live&&<div className="match-controls"><button className="action" disabled={busy} onClick={()=>{if(auto)setAuto(false);else if(atHalf){step?.(5);setAuto(true);}else setAuto(true);}}>{auto?"Pausar":match.minute===0?"Iniciar jogo":"Continuar jogo"}</button><button className="secondary" disabled={busy||auto} onClick={()=>step?.(1)}>+1 min</button><button className="secondary" disabled={busy||auto} onClick={()=>step?.(5)}>+5 min</button><button className="secondary" disabled={busy||auto} onClick={()=>step?.(15)}>+15 min</button><button className="secondary" disabled={busy||auto} onClick={()=>step?.(45)}>{match.minute<45?"Até intervalo":"Até final"}</button></div>}
    </section>
    <div className="match-detail-grid">
      <section className="panel"><div className="panel-title">Narração <select className="field match-filter" aria-label="Eventos" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">Todos os lances</option><option value="highlights">Destaques</option></select></div><ul className="match-live-log" aria-label="Narração da partida">{[...events].reverse().map((e,i)=><li key={events.length-i} className={e.kind==="GOAL"?"goal-event":""}><time>{e.minute}′</time><span className={"event-icon "+(e.kind==="YELLOW"?"yellow-card":e.kind==="RED"?"negative":"")}>{icons[e.kind]}</span><div>{e.side&&<small>{names[e.side]}</small>}<span>{narration(e)}</span></div></li>)}</ul></section>
      <section className="panel"><div className="panel-title">Estatísticas da partida</div><StatRows match={match}/></section>
    </div>
    {live&&side&&<section className="panel"><div className="panel-title">Comando técnico · {names[live.managedSide]}<span>{side.substitutions}/5 trocas</span></div><div className="panel-body match-tactics-grid">
      <div><label className="block text-sm font-semibold">Postura tática<select aria-label="Postura tática" className="field mt-1" value={side.style} disabled={busy||auto} onChange={e=>step?.(0,{style:e.target.value as PlayingStyle})}>{Object.entries(styles).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><p className="muted text-xs mt-2">Altere o equilíbrio ofensivo e defensivo para os próximos minutos.</p></div>
      <div className="space-y-2"><label className="block text-sm font-semibold">Sai<select aria-label="Sai" className="field mt-1" disabled={busy||auto||side.substitutions>=5} value={out} onChange={e=>{setOut(e.target.value);setIncoming("");}}><option value="">Selecione um titular</option>{onField.map(p=><option value={p.id} key={p.id}>{positions[p.position]} · {p.name} · {side.stats.find(s=>s.id===p.id)?.minutes}′</option>)}</select></label><label className="block text-sm font-semibold">Entra<select aria-label="Entra" className="field mt-1" disabled={!out||busy||auto||side.substitutions>=5} value={incoming} onChange={e=>setIncoming(e.target.value)}><option value="">Reserva da mesma posição</option>{bench.map(p=><option value={p.id} key={p.id}>{positions[p.position]} · {p.name} ({p.fitness}%)</option>)}</select></label><button className="action" disabled={busy||auto||!out||!incoming||side.substitutions>=5} onClick={()=>{step?.(0,{substitution:{out,in:incoming}});setOut("");setIncoming("");}}>Confirmar substituição</button></div>
    </div></section>}
    <div className="match-players-grid"><PlayerTable side={match.home} name={home}/><PlayerTable side={match.away} name={away}/></div>
  </div>;
}
export function SavedMatch({careerId,token,fixture,home,away}:{careerId:string;token:string;fixture:CareerFixture;home:string;away:string}){
  const [report,setReport]=useState<MatchReport|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
  useEffect(()=>{let cancelled=false;getMatchReport(careerId,token,fixture.id).then(r=>{if(!cancelled)setReport(r);}).catch(e=>{if(!cancelled)setError(e.message);}).finally(()=>{if(!cancelled)setLoading(false);});return ()=>{cancelled=true;};},[careerId,token,fixture.id]);
  if(loading)return <div className="panel panel-body">Carregando relatório...</div>;
  if(error)return <p role="alert" className="alert">{error}</p>;
  return report?<MatchCentre match={report} home={home} away={away} round={fixture.round} fixture={fixture}/>:<MatchReplay matchId={fixture.id} home={home} away={away} homeGoals={fixture.homeGoals!} awayGoals={fixture.awayGoals!}/>;
}
