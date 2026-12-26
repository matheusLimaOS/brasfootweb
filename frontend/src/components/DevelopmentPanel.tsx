import { useState, useEffect } from "react";
import type { CareerView, TrainingPlan } from "../types/models";
export const trainingLabels:Record<TrainingPlan,string>={BALANCED:"Equilibrado",REST:"Recuperação",ATTACK:"Finalização",TECHNIQUE:"Técnica",DEFENSE:"Defesa"};
const plans:{id:TrainingPlan;description:string;load:string}[]=[
  {id:"BALANCED",description:"Treino geral, com evolução gradual.",load:"Moderada"},
  {id:"REST",description:"Prioriza a recuperação física; evolução mais lenta.",load:"Leve"},
  {id:"ATTACK",description:"Foco no atributo ataque; maior desgaste.",load:"Alta"},
  {id:"TECHNIQUE",description:"Foco na criatividade; maior desgaste.",load:"Alta"},
  {id:"DEFENSE",description:"Foco no atributo defesa; maior desgaste.",load:"Alta"},
];
export function FitnessMeter({value}:{value:number}){
  return <span className={"fitness-meter "+(value<60?"low":value<80?"medium":"high")}><progress max={100} value={value} aria-label={"Condição física "+value+"%"} /><b>{value}%</b></span>;
}
export function DevelopmentPanel({career,busy,save}:{career:CareerView;busy:boolean;save:(plan:TrainingPlan)=>Promise<void>}){
  const [draft,setDraft]=useState(career.trainingPlan);
  const [round,setRound]=useState(Math.max(1,career.nextRound-1));
  const [filter,setFilter]=useState("all");
  useEffect(()=>{setDraft(career.trainingPlan);},[career.trainingPlan]);
  useEffect(()=>{setRound(Math.max(1,career.nextRound-1));},[career.nextRound]);
  const average=Math.round(career.roster.reduce((n,p)=>n+p.fitness,0)/Math.max(1,career.roster.length));
  const injured=career.roster.filter(p=>p.injuryRounds>0);
  const tired=career.roster.filter(p=>!p.injuryRounds&&p.fitness<80);
  const rounds=[...new Set(career.developmentReports.map(r=>r.round))].sort((a,b)=>b-a);
  const reports=career.developmentReports.filter(r=>r.round===round&&(filter==="all"||filter==="changes"&&(r.attackDelta||r.creativityDelta||r.defenseDelta||r.ageDelta)||filter==="medical"&&(r.injuryBefore||r.injuryAfter)));
  const delta=(v:number)=><span className={v>0?"positive":v<0?"negative":"muted"}>{v>0?"+"+v:v<0?v:"—"}</span>;
  return <div className="space-y-3">
    <section className="panel">
      <div className="panel-title">Centro de treinamento <span>Rodada {Math.min(career.nextRound,career.totalRounds)}</span></div>
      <div className="panel-body development-summary">
        <div><span>Condição média</span><strong>{average}%</strong><FitnessMeter value={average}/></div>
        <div><span>Lesionados</span><strong className={injured.length?"negative":""}>{injured.length}</strong><small>Atletas indisponíveis</small></div>
        <div><span>Condição abaixo de 80%</span><strong>{tired.length}</strong><small>Jogadores aptos</small></div>
      </div>
    </section>
    <section className="panel">
      <div className="panel-title">Plano para a próxima rodada <span>{trainingLabels[career.trainingPlan]}</span></div>
      <div className="panel-body space-y-3">
        <fieldset className="training-options" disabled={busy||career.finished}>
          <legend className="sr-only">Plano de treinamento</legend>
          {plans.map(p=><label className={"training-option "+(draft===p.id?"selected":"")} key={p.id}>
            <input type="radio" name="training-plan" checked={draft===p.id} value={p.id} onChange={()=>setDraft(p.id)}/>
            <span><strong>{trainingLabels[p.id]}</strong><small>{p.description}</small></span><span className="pos-label">{p.load}</span>
          </label>)}
        </fieldset>
        <button className="action" disabled={busy||career.finished||draft===career.trainingPlan} onClick={()=>void save(draft)}>Salvar plano de treinamento</button>
        <p className="muted text-xs">O plano é aplicado uma única vez ao avançar a rodada, inclusive nas folgas. Treino intensivo acelera a evolução, porém reduz a recuperação e aumenta o risco de lesões.</p>
      </div>
    </section>
    <section className="panel">
      <div className="panel-title">Departamento médico <span>{injured.length} lesionado{injured.length===1?"":"s"}</span></div>
      {injured.length?<div className="table-wrap"><table className="data-table" aria-label="Atletas lesionados"><thead><tr><th>Jogador</th><th>Condição física</th><th>Rodadas restantes</th></tr></thead><tbody>{injured.map(p=><tr key={p.id}><th scope="row">{p.name}</th><td><FitnessMeter value={p.fitness}/></td><td className="negative">{p.injuryRounds}</td></tr>)}</tbody></table></div>:<p className="panel-body positive">Nenhum atleta lesionado.</p>}
    </section>
    <section className="panel">
      <div className="panel-title">Relatório de evolução</div>
      {!rounds.length?<p className="panel-body muted">Dispute uma rodada para gerar o primeiro relatório.</p>:<>
        <div className="panel-body flex flex-wrap gap-2 items-center"><label>Rodada <select aria-label="Rodada do relatório" className="field w-auto" value={round} onChange={e=>setRound(Number(e.target.value))}>{rounds.map(r=><option key={r} value={r}>{r}</option>)}</select></label>
          <select aria-label="Filtro de evolução" className="field max-w-48" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos os atletas</option><option value="changes">Atributos / idade</option><option value="medical">Lesões / recuperação</option></select></div>
        <div className="table-wrap"><table className="data-table development-table" aria-label="Relatório de evolução"><thead><tr>{["Jogador","Participação","Condição","ATA","CRI","DEF","Idade","Lesão"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
          {reports.map(r=><tr key={r.id}><th scope="row">{r.playerName}</th><td>{r.played?"Jogou":"Não jogou"}</td><td>{r.fitnessBefore}% → {r.fitnessAfter}%</td><td>{delta(r.attackDelta)}</td><td>{delta(r.creativityDelta)}</td><td>{delta(r.defenseDelta)}</td><td>{delta(r.ageDelta)}</td><td className={r.injuryAfter?"negative":""}>{r.injuryAfter?r.injuryAfter+" rod.":r.injuryBefore?"Recuperado":"—"}</td></tr>)}
        </tbody></table></div>
        {!reports.length&&<p className="panel-body muted">Nenhuma alteração neste filtro.</p>}
      </>}
      <p className="panel-body muted text-xs">Últimos 180 registros do clube. A idade avança no encerramento da temporada; aposentadoria prevista a partir de 36 anos, com saída prevista para a futura temporada.</p>
    </section>
  </div>;
}
