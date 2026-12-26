import { useEffect, useRef, useState } from "react";
import type { CareerView, CareerPlayer, MarketAction, PlayerPosition } from "../types/models";
import { FitnessMeter } from "./DevelopmentPanel";
import { positions } from "./TacticsBoard";

export const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:0}).format(n);
const compact=(n:number)=>n>=1_000_000?"R$ "+(n/1_000_000).toLocaleString("pt-BR",{maximumFractionDigits:2})+" mi":money(n);
const offerStatus={PENDING:"Pendente",ACCEPTED:"Aceita",REJECTED:"Recusada",CANCELLED:"Cancelada"};
const kindLabels={OPENING:"Saldo inicial",PURCHASE:"Contratação",SALE:"Venda",WAGES:"Salários",GATE:"Bilheteria",PRIZE:"Premiação",CONTRACT:"Renovação"};

export function FinancePanel({career}:{career:CareerView}) {
  const {finance}=career;
  const [filter,setFilter]=useState("all");
  const [page,setPage]=useState(0);
  const [season,setSeason]=useState("all");
  const ledger=finance.ledger.filter(e=>season==="all"||e.season===Number(season));
  const entries=ledger.filter(e=>filter==="all"||(filter==="income"?e.amount>0&&e.kind!=="OPENING":filter==="expense"?e.amount<0:e.kind===filter));
  const visiblePage=Math.min(page,Math.max(0,Math.ceil(entries.length/12)-1));
  const totals=Object.entries(kindLabels).map(([kind,label])=>({kind,label,total:ledger.filter(e=>e.kind===kind).reduce((n,e)=>n+e.amount,0)}));
  return <div className="space-y-3">
    <section className="panel">
      <div className="panel-title">Departamento financeiro <span>{season==="all"?"Histórico acumulado":"Temporada "+season}</span></div>
      <div className="panel-body"><label>Temporada <select className="field" value={season} onChange={e=>{setSeason(e.target.value);setPage(0);}}><option value="all">Todas</option>{Array.from({length:career.season},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label></div><div className="panel-body finance-summary">
        <div className="finance-balance"><span>Saldo em caixa</span><strong className={finance.balance<0?"negative":""}>{money(finance.balance)}</strong><small>Disponível para contratações</small></div>
        <div><span>Receitas</span><strong className="positive">{money(ledger.filter(e=>e.amount>0&&e.kind!=="OPENING").reduce((n,e)=>n+e.amount,0))}</strong></div>
        <div><span>Despesas</span><strong className="negative">{money(-ledger.filter(e=>e.amount<0).reduce((n,e)=>n+e.amount,0))}</strong></div>
        <div><span>Folha por rodada</span><strong>{money(finance.payroll)}</strong></div>
      </div>
    </section>
    <section className="panel">
      <div className="panel-title">Resumo financeiro</div>
      <div className="panel-body finance-breakdown">
        {totals.map(t=><div key={t.kind}><span>{t.label}</span><strong className={t.total<0?"negative":t.total>0?"positive":""}>{money(t.total)}</strong></div>)}
      </div>
    </section>
    <section className="panel">
      <div className="panel-title">Extrato de movimentações</div>
      <div className="panel-body flex items-center gap-2"><label htmlFor="finance-filter">Filtrar</label><select className="field max-w-60" id="finance-filter" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>
        <option value="all">Todas</option><option value="income">Receitas</option><option value="expense">Despesas</option>
        {Object.entries(kindLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></div>
      <div className="table-wrap"><table className="data-table"><caption className="sr-only">Extrato financeiro</caption><thead><tr><th>Temp.</th><th>Rod.</th><th className="left">Movimentação</th><th>Categoria</th><th>Valor</th></tr></thead>
        <tbody>{entries.slice(visiblePage*12,visiblePage*12+12).map(e=><tr key={e.id}><td>{e.season}</td><td>{e.round||"—"}</td><td className="left">{e.description}</td><td>{kindLabels[e.kind]}</td><td className={e.amount<0?"negative":"positive"}>{e.amount>0?"+":""}{money(e.amount)}</td></tr>)}</tbody>
      </table></div>
      {!entries.length&&<p className="panel-body muted">Nenhuma movimentação neste filtro.</p>}
      <div className="panel-body flex justify-between items-center gap-2"><button className="secondary" disabled={!visiblePage} onClick={()=>setPage(visiblePage-1)}>Anterior</button><span className="muted text-xs">{entries.length} registros</span><button className="secondary" disabled={(visiblePage+1)*12>=entries.length} onClick={()=>setPage(visiblePage+1)}>Próxima</button></div>
    </section>
    <p className="muted text-xs">Valores fictícios em reais. Salários são cobrados a cada rodada, inclusive nas folgas; receitas de bilheteria decorrem de jogos em casa.</p>
  </div>;
}

type Mode="buy"|"sell"|"offers";
export function MarketPanel({career,busy,action,initialPlayer}:{career:CareerView;busy:boolean;action:(a:MarketAction)=>Promise<void>;initialPlayer:string}) {
  const [mode,setMode]=useState<Mode>(initialPlayer?"sell":"buy");
  const [query,setQuery]=useState("");
  const [position,setPosition]=useState("");
  const [club,setClub]=useState("");
  const [available,setAvailable]=useState(true);
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState(initialPlayer);
  const [confirm,setConfirm]=useState("");
  const detailRef=useRef<HTMLElement>(null);
  useEffect(()=>{if(selected)detailRef.current?.scrollIntoView({block:"nearest"});},[selected]);
  const byId=new Map(career.teams.map(t=>[t.id,t.name]));
  const pending=career.offers.filter(o=>o.status==="PENDING").length;
  const chosen=[...career.roster,...career.market].find(p=>p.id===selected);
  const seasonStats=career.rankings.filter(r=>r.playerId===chosen?.id).reduce((a,r)=>({matches:a.matches+r.matches,goals:a.goals+r.goals,assists:a.assists+r.assists,minutes:a.minutes+r.minutes,yellow:a.yellow+r.yellow,red:a.red+r.red}),{matches:0,goals:0,assists:0,minutes:0,yellow:0,red:0});
  const own=chosen?.teamId===career.managedTeamId;
  const closed=busy||career.finished;
  const rosterLimit=career.roster.length>=30;
  const filter=(p:CareerPlayer)=>p.name.toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR"))&&(!position||p.position===position)&&(!club||mode==="sell"||p.teamId===club)&&(!available||mode==="sell"||p.canRelease);
  const players=(mode==="buy"?career.market:career.roster).filter(filter).sort((a,b)=>b.marketValue-a.marketValue||a.name.localeCompare(b.name));
  const visiblePage=Math.min(page,Math.max(0,Math.ceil(players.length/10)-1));
  function switchMode(m:Mode){setMode(m);setPage(0);setSelected("");setConfirm("");setClub("");setPosition("");setQuery("");}
  async function perform(a:MarketAction){setConfirm("");await action(a);}
  return <div className="space-y-3">
    <section className="panel">
      <div className="panel-title">Mercado de transferências <span>{career.roster.length}/30 atletas</span></div>
      <div className="panel-body flex flex-wrap gap-2 items-center justify-between"><div className="flex flex-wrap gap-2">
        <button className="secondary" aria-pressed={mode==="buy"} onClick={()=>switchMode("buy")}>Comprar</button>
        <button className="secondary" aria-pressed={mode==="sell"} onClick={()=>switchMode("sell")}>Vender</button>
        <button className="secondary" aria-pressed={mode==="offers"} onClick={()=>switchMode("offers")}>Propostas ({pending})</button>
      </div><strong className={career.finance.balance<0?"negative":"positive"}>Caixa: {money(career.finance.balance)}</strong></div>
      {career.finished&&<p className="panel-body muted">Mercado encerrado ao final da temporada.</p>}
      {mode!=="offers"&&<>
        <div className="panel-body market-filters">
          <label>Buscar jogador<input className="field" aria-label="Buscar jogador" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder="Nome do atleta"/></label>
          <label>Posição<select className="field" aria-label="Posição" value={position} onChange={e=>{setPosition(e.target.value);setPage(0);}}><option value="">Todas</option>{Object.entries(positions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          {mode==="buy"&&<label>Clube<select className="field" aria-label="Clube de origem" value={club} onChange={e=>{setClub(e.target.value);setPage(0);}}><option value="">Todos</option>{career.teams.filter(t=>t.id!==career.managedTeamId).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
          {mode==="buy"&&<label className="flex gap-1 items-center"><input type="checkbox" checked={available} onChange={e=>{setAvailable(e.target.checked);setPage(0);}}/> Disponíveis</label>}
        </div>
        <div className="table-wrap"><table className="data-table market-table" aria-label="Jogadores no mercado"><thead><tr>{["Jogador","Clube","Pos.","Idade","Valor","Salário/rod.","Situação"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
          {players.slice(visiblePage*10,visiblePage*10+10).map(p=><tr className={p.id===selected?"managed":""} key={p.id}><th scope="row"><button className="player-link" onClick={()=>{setSelected(p.id);setConfirm("");}}>{p.name}</button></th><td>{byId.get(p.teamId)}</td><td>{positions[p.position]}</td><td>{p.age}</td><td>{compact(p.marketValue)}</td><td>{money(p.salary)}</td><td>{p.listed?"À venda":p.canRelease?"Negociável":"Indispensável"}</td></tr>)}
        </tbody></table></div>
        <p className="market-mobile-hint panel-body muted text-xs">Toque no jogador para consultar salário e situação.</p>
        {!players.length&&<p className="panel-body muted">Nenhum jogador encontrado.</p>}
        <div className="panel-body flex items-center justify-between gap-2"><button className="secondary" onClick={()=>setPage(visiblePage-1)} disabled={!visiblePage}>Anterior</button><span className="muted text-xs">{players.length?visiblePage*10+1:0}–{Math.min((visiblePage+1)*10,players.length)} de {players.length}</span><button className="secondary" onClick={()=>setPage(visiblePage+1)} disabled={(visiblePage+1)*10>=players.length}>Próxima</button></div>
      </>}
      {mode==="offers"&&<div className="panel-body space-y-2">
        {!career.offers.length&&<p className="muted">Nenhuma proposta. Anuncie um jogador negociável na aba Vender.</p>}
        {career.offers.map(o=><div key={o.id} className="offer-row"><div><strong>{o.playerName}</strong><p className="muted text-xs">{byId.get(o.buyerTeamId)} · Rodada {o.round} · {offerStatus[o.status]}</p></div><strong>{money(o.amount)}</strong>{o.status==="PENDING"&&<div className="flex flex-wrap gap-1">
          {confirm===o.id?<><button className="action" disabled={closed} onClick={()=>void perform({type:"accept",offerId:o.id})}>Confirmar venda</button><button className="secondary" onClick={()=>setConfirm("")}>Cancelar</button></>:<><button className="action" disabled={closed} onClick={()=>setConfirm(o.id)}>Aceitar</button><button className="secondary" disabled={closed} onClick={()=>void perform({type:"reject",offerId:o.id})}>Recusar</button></>}
        </div>}</div>)}
      </div>}
    </section>
    {chosen&&mode!=="offers"&&<section ref={detailRef} className="panel">
      <div className="panel-title">Ficha do jogador <button className="player-link" onClick={()=>{setSelected("");setConfirm("");}}>Fechar</button></div>
      <div className="panel-body space-y-3">
        <div className="flex items-center gap-3"><div className="club-tile" aria-hidden="true">{positions[chosen.position]}</div><div><h2>{chosen.name}</h2><p className="muted text-xs">{byId.get(chosen.teamId)} · {chosen.age} anos · {positions[chosen.position as PlayerPosition]}</p></div></div>
        <div className="finance-breakdown"><div><span>Valor de mercado</span><strong>{money(chosen.marketValue)}</strong></div><div><span>Salário por rodada</span><strong>{money(chosen.salary)}</strong></div><div><span>Contrato até temporada</span><strong>{chosen.contractUntil}</strong></div></div>
        <div className="finance-breakdown"><div><span>Condição física</span><FitnessMeter value={chosen.fitness}/></div><div><span>Potencial</span><strong>{chosen.potential}/99</strong></div><div><span>Progresso de evolução</span><strong>{chosen.developmentXp}%</strong></div><div><span>Disponibilidade</span><strong className={chosen.injuryRounds||chosen.suspended?"negative":""}>{chosen.injuryRounds?chosen.injuryRounds+" rod. de lesão":chosen.suspended?"Suspenso":chosen.suspensionMatches?"Suspensão adiada":"Apto"}</strong></div></div>
        <h3 className="font-semibold text-sm">Estatísticas da temporada</h3><div className="finance-breakdown">{[["Jogos",seasonStats.matches],["Minutos",seasonStats.minutes],["Gols",seasonStats.goals],["Assistências",seasonStats.assists],["Amarelos",seasonStats.yellow],["Vermelhos",seasonStats.red]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
        {chosen.retirementPlanned&&<p className="notice">Aposentadoria planejada para o fim da próxima transição de temporada.</p>}
        <div className="attribute-grid">{[["Ataque",chosen.attack],["Criatividade",chosen.creativity],["Defesa",chosen.defense]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong><progress max={99} value={Number(value)} aria-label={String(label)}/></div>)}</div>
        {own?<>{chosen.listed?<button className="secondary" disabled={closed} onClick={()=>void perform({type:"unlist",playerId:chosen.id})}>Retirar do mercado</button>:<button className="action" disabled={closed||!chosen.canRelease} onClick={()=>void perform({type:"list",playerId:chosen.id})}>Anunciar para venda</button>}<p className="muted text-xs">{chosen.canRelease?"Clubes interessados podem enviar uma proposta automaticamente.":"Atleta necessário para manter a formação 4-3-3."}</p></>:<>
          {confirm===chosen.id?<div className="notice flex flex-wrap items-center gap-2"><span>Contratar por {money(chosen.marketValue)}?</span><button className="action" disabled={closed||!chosen.canRelease||rosterLimit||career.finance.balance<chosen.marketValue} onClick={()=>void perform({type:"buy",playerId:chosen.id,teamId:chosen.teamId})}>Confirmar compra</button><button className="secondary" onClick={()=>setConfirm("")}>Cancelar</button></div>:<button className="action" disabled={closed||!chosen.canRelease||rosterLimit||career.finance.balance<chosen.marketValue} onClick={()=>setConfirm(chosen.id)}>Contratar jogador</button>}
          <p className="muted text-xs">{!chosen.canRelease?"O clube não pode liberar este atleta.":rosterLimit?"Elenco atingiu o limite de 30 atletas.":career.finance.balance<chosen.marketValue?"Saldo insuficiente.":"Preço fixado pelo valor de mercado. O salário acompanha o atleta."}</p>
        </>}
      </div>
    </section>}
    <p className="muted text-xs">Mercado simulado. As transações são realizadas entre os clubes desta carreira; o clube vendedor mantém jogadores suficientes para disputar a liga.</p>
  </div>;
}
