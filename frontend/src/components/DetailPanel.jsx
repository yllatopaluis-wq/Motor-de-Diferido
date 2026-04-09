import { StatusBadge } from './StatusBadge';

const formatCurrency = (value) =>
  new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN'
  }).format(Number(value || 0));

export const DetailPanel = ({ data, loading }) => {
  if (loading) {
    return <aside className="detail-card">Cargando detalle...</aside>;
  }

  if (!data?.cabecera) {
    return <aside className="detail-card">Selecciona un comprobante para ver su detalle.</aside>;
  }

  return (
    <aside className="detail-card">
      <div className="detail-header">
        <div>
          <h2>{data.cabecera.numero_comprobante}</h2>
          <p>{data.cabecera.producto}</p>
        </div>
        <StatusBadge status={data.cabecera.estado} />
      </div>

      <div className="detail-stats">
        <div>
          <span>Monto total</span>
          <strong>{formatCurrency(data.cabecera.monto_total)}</strong>
        </div>
        <div>
          <span>Valor diario</span>
          <strong>{formatCurrency(data.cabecera.valor_diario)}</strong>
        </div>
        <div>
          <span>Dias</span>
          <strong>{data.cabecera.dias_totales}</strong>
        </div>
      </div>

      <div className="detail-list">
        <h3>Devengos diarios del comprobante</h3>
        {data.detalle.length === 0 ? (
          <p className="empty-detail">Aun no se han generado devengos.</p>
        ) : (
          data.detalle.map((item) => (
            <div className="detail-row" key={item.id}>
              <span>{item.fecha_proceso}</span>
              <strong>{formatCurrency(item.monto_dia)}</strong>
              <StatusBadge status={item.estado_envio_sap} />
            </div>
          ))
        )}
      </div>

      <div className="detail-list">
        <h3>Neto auditable por fecha</h3>
        {data.consolidado?.length === 0 ? (
          <p className="empty-detail">Aun no hay movimientos consolidados para esta relacion.</p>
        ) : (
          data.consolidado.map((item) => (
            <div className="detail-group" key={item.fecha_proceso}>
              <div className="detail-row">
                <span>{item.fecha_proceso}</span>
                <strong>{formatCurrency(item.monto_neto_dia)}</strong>
                <span>{item.movimientos?.length || 0} movimiento(s)</span>
              </div>

              <div className="detail-subrows">
                {item.movimientos?.map((movimiento, index) => (
                  <div className="detail-subrow" key={`${item.fecha_proceso}-${index}`}>
                    <span>{movimiento.numero_comprobante}</span>
                    <span>{movimiento.tipo_comprobante}</span>
                    <strong>{formatCurrency(movimiento.monto_dia)}</strong>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
