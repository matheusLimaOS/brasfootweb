import { NavLink, Outlet } from "react-router-dom";

export function AppLayout() {
  return (
    <div className="game-shell">
      <header className="game-header">
        <NavLink to="/carreira" className="brand">
          <span className="brand-mark" aria-hidden="true">⚽</span>
          <span>BRASFOOT <b>WEB</b><small>MANAGER DE FUTEBOL</small></span>
        </NavLink>
        <span className="header-mode">Central do treinador</span>
      </header>
      <nav className="game-nav" aria-label="Menu principal">
        <NavLink to="/carreira"><span aria-hidden="true">▣</span> Carreira</NavLink>
        <NavLink to="/" end><span aria-hidden="true">▤</span> Clubes</NavLink>
        <NavLink to="/simular"><span aria-hidden="true">▸</span> Amistosos</NavLink>
        <NavLink to="/historico"><span aria-hidden="true">◷</span> Histórico</NavLink>
      </nav>
      <main className="game-main"><Outlet /></main>
      <footer className="game-footer">Brasfoot Web · Elencos fictícios</footer>
    </div>
  );
}
