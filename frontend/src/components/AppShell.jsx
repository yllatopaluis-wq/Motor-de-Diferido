export const AppShell = ({ user, currentView, onChangeView, onLogout, children }) => {
  const canViewAdjustments = ['ADMIN', 'AJUSTE'].includes(user.role);

  return (
    <main className="app-shell">
      <header className="topbar-card">
        <div>
          <p className="eyebrow">Revenue Recognition</p>
          <h1>Motor de calculo de diferidos</h1>
        </div>

        <div className="topbar-actions">
          <div className="topbar-user">
            <strong>{user.nombre}</strong>
            <span>{user.role}</span>
          </div>

          <button className="secondary-button" onClick={onLogout}>
            Cerrar sesion
          </button>
        </div>
      </header>

      <nav className="module-tabs">
        <button
          className={currentView === 'dashboard' ? 'module-tab active-tab' : 'module-tab'}
          onClick={() => onChangeView('dashboard')}
        >
          Tablero de diferidos
        </button>

        {canViewAdjustments ? (
          <button
            className={currentView === 'adjustments' ? 'module-tab active-tab' : 'module-tab'}
            onClick={() => onChangeView('adjustments')}
          >
            Formulario de ajuste
          </button>
        ) : null}
      </nav>

      {children}
    </main>
  );
};
