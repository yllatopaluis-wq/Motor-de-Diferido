import { StatusBadge } from './StatusBadge';

const formatCurrency = (value) =>
  new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN'
  }).format(Math.abs(Number(value || 0)) < 0.005 ? 0 : Number(value || 0));

const parseDate = (value) => {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatMonth = (dateValue) => {
  const parsed = parseDate(dateValue);

  if (!parsed) {
    return 'Fecha invalida';
  }

  return new Intl.DateTimeFormat('es-PE', {
    month: 'long',
    timeZone: 'America/Lima'
  }).format(parsed);
};

const formatDate = (dateValue) => {
  const parsed = parseDate(dateValue);

  if (!parsed) {
    return 'Fecha invalida';
  }

  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Lima'
  }).format(parsed);
};

export const DiferidosTable = ({ items, actionLabel, onAction }) => (
  <section className="table-card">
    <table>
      <thead>
        <tr>
          <th>Comprobante</th>
          <th>Producto</th>
          <th>Fecha inicio</th>
          <th>Fecha fin</th>
          <th>Mes diferido</th>
          <th>Acumulado</th>
          <th>Saldo pendiente</th>
          <th>Id order</th>
          <th>Periodo</th>
          <th>Estado</th>
          <th>Estado envio SAP</th>
          {onAction ? <th>Accion</th> : null}
        </tr>
      </thead>
      <tbody>
        {items.length === 0 ? (
          <tr>
            <td colSpan={onAction ? '12' : '11'} className="empty-state">
              No hay diferidos para mostrar
            </td>
          </tr>
        ) : (
          items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{item.numero_comprobante}</strong>
                <span className="subtle-copy">Diferido #{item.id}</span>
              </td>
              <td className="cell-nowrap">{item.producto}</td>
              <td>{formatDate(item.fecha_inicio)}</td>
              <td>{formatDate(item.fecha_fin)}</td>
              <td>{formatMonth(item.fecha_creacion)}</td>
              <td>{formatCurrency(item.acumulado_devengado)}</td>
              <td>{formatCurrency(item.saldo_pendiente)}</td>
              <td>{item.id_order || '-'}</td>
              <td>{item.periodo || '-'}</td>
              <td>
                <StatusBadge status={item.estado} />
              </td>
              <td>
                <StatusBadge status={item.estado_envio_sap || 'PENDIENTE'} />
              </td>
              {onAction ? (
                <td>
                  <button
                    className="secondary-button table-action-button"
                    onClick={() => onAction(item)}
                    disabled={!item.permite_ajuste_manual}
                  >
                    {item.permite_ajuste_manual ? actionLabel : 'Enviado a SAP'}
                  </button>
                </td>
              ) : null}
            </tr>
          ))
        )}
      </tbody>
    </table>
  </section>
);
