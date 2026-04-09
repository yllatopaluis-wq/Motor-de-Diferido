const months = [
  { value: '', label: 'Todos' },
  { value: '1', label: 'Enero' },
  { value: '2', label: 'Febrero' },
  { value: '3', label: 'Marzo' },
  { value: '4', label: 'Abril' },
  { value: '5', label: 'Mayo' },
  { value: '6', label: 'Junio' },
  { value: '7', label: 'Julio' },
  { value: '8', label: 'Agosto' },
  { value: '9', label: 'Septiembre' },
  { value: '10', label: 'Octubre' },
  { value: '11', label: 'Noviembre' },
  { value: '12', label: 'Diciembre' }
];

export const Filters = ({
  filters,
  onChange,
  onRefresh,
  onSendSap,
  onExport,
  exportLoading,
  sapLoading,
  showSendSap = false
}) => (
  <section className="filters-card">
    <div className="filters-grid">
      <label>
        Producto
        <input
          value={filters.producto}
          onChange={(event) => onChange('producto', event.target.value)}
          placeholder="Suscripcion"
        />
      </label>

      <label>
        Mes
        <select
          value={filters.mes}
          onChange={(event) => onChange('mes', event.target.value)}
        >
          {months.map((month) => (
            <option key={month.value} value={month.value}>
              {month.label}
            </option>
          ))}
        </select>
      </label>

      <label>
        Año
        <input
          value={filters.anio}
          onChange={(event) => onChange('anio', event.target.value)}
          placeholder="2026"
        />
      </label>
    </div>

    <div className="filters-actions">
      <button className="secondary-button" onClick={onRefresh}>
        Aplicar filtros
      </button>
      <button className="secondary-button" onClick={onExport} disabled={exportLoading}>
        {exportLoading ? 'Exportando...' : 'Exportar'}
      </button>
      {showSendSap ? (
        <button className="primary-button" onClick={onSendSap} disabled={sapLoading}>
          {sapLoading ? 'Enviando...' : 'Enviar a SAP'}
        </button>
      ) : null}
    </div>
  </section>
);
