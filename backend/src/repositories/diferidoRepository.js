import { pool } from '../db/pool.js';
import { env } from '../config/env.js';

export class DiferidoRepository {
  normalizeResidual(value) {
    const numericValue = Number(value || 0);
    return Math.abs(numericValue) < 0.000001 ? 0 : Number(numericValue.toFixed(6));
  }

  async existsByComprobanteId(idComprobanteSf) {
    const result = await pool.query(
      'SELECT 1 FROM diferido_cabecera WHERE id_comprobante_sf = $1 LIMIT 1',
      [idComprobanteSf]
    );

    return result.rowCount > 0;
  }

  async findById(id) {
    const result = await pool.query(
      'SELECT * FROM diferido_cabecera WHERE id = $1 LIMIT 1',
      [id]
    );

    return result.rows[0] || null;
  }

  async createCabecera(data) {
    const result = await pool.query(
      `INSERT INTO diferido_cabecera (
        id_comprobante_sf,
        tipo_comprobante,
        numero_comprobante,
        id_suscripcion,
        id_order,
        periodo,
        producto,
        id_producto,
        id_comprobante_relacionado,
        fecha_inicio,
        fecha_fin,
        monto_total,
        valor_diario,
        dias_totales,
        acumulado_devengado,
        saldo_pendiente,
        estado,
        ultima_fecha_proceso
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0, $12, 'ACTIVO', NULL
      )
      RETURNING *`,
      [
        data.idComprobanteSf,
        data.tipoComprobante,
        data.numeroComprobante,
        data.idSuscripcion,
        data.idOrder,
        data.periodo,
        data.producto,
        data.idProducto,
        data.idComprobanteRelacionado,
        data.fechaInicio,
        data.fechaFin,
        data.montoTotal,
        data.valorDiario,
        data.diasTotales
      ]
    );

    return result.rows[0];
  }

  async listCabeceras(filters) {
    const conditions = [];
    const values = [];
    const limit = Number.isInteger(filters.limit) ? Math.min(filters.limit, 1000) : 500;
    const offset = Number.isInteger(filters.offset) ? filters.offset : 0;

    if (filters.producto) {
      values.push(filters.producto);
      conditions.push(`producto = $${values.length}`);
    }

    if (filters.mes) {
      values.push(filters.mes);
      conditions.push(`EXTRACT(MONTH FROM (fecha_creacion AT TIME ZONE '${env.TIMEZONE}')) = $${values.length}`);
    }

    if (filters.anio) {
      values.push(filters.anio);
      conditions.push(`EXTRACT(YEAR FROM (fecha_creacion AT TIME ZONE '${env.TIMEZONE}')) = $${values.length}`);
    }

    if (filters.numeroComprobante) {
      values.push(`%${filters.numeroComprobante}%`);
      conditions.push(`numero_comprobante ILIKE $${values.length}`);
    }

    if (filters.id) {
      values.push(filters.id);
      conditions.push(`id = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const itemsResult = await pool.query(
      `WITH filtered AS (
         SELECT
           id,
           id_comprobante_sf,
           tipo_comprobante,
           numero_comprobante,
           id_suscripcion,
           id_order,
           periodo,
           producto,
           id_producto,
           id_comprobante_relacionado,
           fecha_inicio,
           fecha_fin,
           monto_total,
           valor_diario,
           dias_totales,
           acumulado_devengado,
           saldo_pendiente,
           estado,
           ultima_fecha_proceso,
           fecha_creacion
         FROM diferido_cabecera
         ${whereClause}
         ORDER BY tipo_comprobante ASC, fecha_inicio DESC, numero_comprobante ASC
         LIMIT $${values.length + 1}
         OFFSET $${values.length + 2}
       ),
       sap_estado AS (
         SELECT
           d.id_cabecera,
           SUM(CASE WHEN d.estado_envio_sap = 'ERROR' THEN 1 ELSE 0 END) AS errores,
           SUM(CASE WHEN d.estado_envio_sap = 'PENDIENTE' THEN 1 ELSE 0 END) AS pendientes,
           SUM(CASE WHEN d.estado_envio_sap = 'ENVIADO' THEN 1 ELSE 0 END) AS enviados
         FROM diferido_detalle d
         WHERE d.id_cabecera IN (SELECT id FROM filtered)
         GROUP BY d.id_cabecera
       )
       SELECT
         f.*,
         CASE
           WHEN COALESCE(s.errores, 0) > 0 THEN 'ERROR'
           WHEN COALESCE(s.pendientes, 0) > 0 AND COALESCE(s.enviados, 0) > 0 THEN 'PARCIAL'
           WHEN COALESCE(s.pendientes, 0) > 0 THEN 'PENDIENTE'
           WHEN COALESCE(s.enviados, 0) > 0 THEN 'ENVIADO'
           ELSE 'PENDIENTE'
         END AS estado_envio_sap,
         COALESCE(s.enviados, 0) = 0 AS permite_ajuste_manual
       FROM filtered f
       LEFT JOIN sap_estado s ON s.id_cabecera = f.id
       ORDER BY f.tipo_comprobante ASC, f.fecha_inicio DESC, f.numero_comprobante ASC`,
      [...values, limit, offset]
    );

    const totalsResult = await pool.query(
      `SELECT
         COUNT(*) AS total_count,
         COALESCE(SUM(acumulado_devengado), 0) AS total_acumulado,
         COALESCE(SUM(saldo_pendiente), 0) AS total_saldo_pendiente
       FROM diferido_cabecera
       ${whereClause}`,
      values
    );

    const totals = totalsResult.rows[0] || {
      total_count: 0,
      total_acumulado: 0,
      total_saldo_pendiente: 0
    };

    return {
      items: itemsResult.rows,
      totalCount: Number(totals.total_count || 0),
      totalAcumulado: Number(totals.total_acumulado || 0),
      totalSaldoPendiente: Number(totals.total_saldo_pendiente || 0),
      limit,
      offset
    };
  }

  async exportCabeceras(filters) {
    const conditions = [];
    const values = [];
    const maxRows = Number(process.env.EXPORT_MAX_ROWS || 50000);

    if (filters.producto) {
      values.push(filters.producto);
      conditions.push(`producto = $${values.length}`);
    }

    if (filters.mes) {
      values.push(filters.mes);
      conditions.push(`EXTRACT(MONTH FROM (fecha_creacion AT TIME ZONE '${env.TIMEZONE}')) = $${values.length}`);
    }

    if (filters.anio) {
      values.push(filters.anio);
      conditions.push(`EXTRACT(YEAR FROM (fecha_creacion AT TIME ZONE '${env.TIMEZONE}')) = $${values.length}`);
    }

    if (filters.numeroComprobante) {
      values.push(`%${filters.numeroComprobante}%`);
      conditions.push(`numero_comprobante ILIKE $${values.length}`);
    }

    if (filters.id) {
      values.push(filters.id);
      conditions.push(`id = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    values.push(maxRows);

    const result = await pool.query(
      `WITH filtered AS (
         SELECT
           id,
           numero_comprobante,
           producto,
           fecha_inicio,
           fecha_fin,
           EXTRACT(MONTH FROM (fecha_creacion AT TIME ZONE '${env.TIMEZONE}')) AS mes_registro,
           EXTRACT(YEAR FROM (fecha_creacion AT TIME ZONE '${env.TIMEZONE}')) AS anio_registro,
           acumulado_devengado,
           saldo_pendiente,
           id_order,
           periodo,
           estado
         FROM diferido_cabecera
         ${whereClause}
         ORDER BY tipo_comprobante ASC, fecha_inicio DESC, numero_comprobante ASC
         LIMIT $${values.length}
       ),
       sap_estado AS (
         SELECT
           d.id_cabecera,
           SUM(CASE WHEN d.estado_envio_sap = 'ERROR' THEN 1 ELSE 0 END) AS errores,
           SUM(CASE WHEN d.estado_envio_sap = 'PENDIENTE' THEN 1 ELSE 0 END) AS pendientes,
           SUM(CASE WHEN d.estado_envio_sap = 'ENVIADO' THEN 1 ELSE 0 END) AS enviados
         FROM diferido_detalle d
         WHERE d.id_cabecera IN (SELECT id FROM filtered)
         GROUP BY d.id_cabecera
       )
       SELECT
         f.*,
         CASE
           WHEN COALESCE(s.errores, 0) > 0 THEN 'ERROR'
           WHEN COALESCE(s.pendientes, 0) > 0 AND COALESCE(s.enviados, 0) > 0 THEN 'PARCIAL'
           WHEN COALESCE(s.pendientes, 0) > 0 THEN 'PENDIENTE'
           WHEN COALESCE(s.enviados, 0) > 0 THEN 'ENVIADO'
           ELSE 'PENDIENTE'
         END AS estado_envio_sap
       FROM filtered f
       LEFT JOIN sap_estado s ON s.id_cabecera = f.id
       ORDER BY f.fecha_inicio DESC, f.numero_comprobante ASC`,
      values
    );

    return {
      rows: result.rows,
      meta: {
        generatedAt: new Date().toISOString().slice(0, 10),
        maxRows
      }
    };
  }

  async getCabeceraWithDetalle(id, { limit, offset } = {}) {
    const cabeceraResult = await pool.query(
      'SELECT * FROM diferido_cabecera WHERE id = $1 LIMIT 1',
      [id]
    );

    const cabecera = cabeceraResult.rows[0] || null;

    if (!cabecera) {
      return {
        cabecera: null,
        detalle: [],
        consolidado: [],
        relacionados: []
      };
    }

    const safeLimit = Number.isInteger(limit) ? Math.min(limit, 2000) : null;
    const safeOffset = Number.isInteger(offset) ? offset : 0;
    const detailParams = [id];
    let detailPagination = '';

    if (safeLimit) {
      detailParams.push(safeLimit);
      detailPagination = `LIMIT $${detailParams.length}`;
      detailParams.push(safeOffset);
      detailPagination = `${detailPagination} OFFSET $${detailParams.length}`;
    }

    const detalleResult = await pool.query(
      `SELECT *
       FROM diferido_detalle
       WHERE id_cabecera = $1
       ORDER BY fecha_proceso ASC
       ${detailPagination}`,
      detailParams
    );

    const groupReference = cabecera.tipo_comprobante === 'NCR' && cabecera.id_comprobante_relacionado
      ? cabecera.id_comprobante_relacionado
      : cabecera.id_comprobante_sf;

    const relacionadosResult = await pool.query(
      `SELECT *
       FROM diferido_cabecera
       WHERE id_comprobante_sf = $1
          OR id_comprobante_relacionado = $1
       ORDER BY fecha_inicio ASC, id ASC`,
      [groupReference]
    );

    const consolidadoResult = await pool.query(
      `SELECT
         d.fecha_proceso,
         SUM(d.monto_dia) AS monto_neto_dia,
         JSON_AGG(
           JSON_BUILD_OBJECT(
             'id_cabecera', c.id,
             'numero_comprobante', c.numero_comprobante,
             'tipo_comprobante', c.tipo_comprobante,
             'tipo_registro', d.tipo_registro,
             'origen_registro', d.origen_registro,
             'monto_dia', d.monto_dia
           )
           ORDER BY c.fecha_inicio ASC, c.id ASC
         ) AS movimientos
       FROM diferido_detalle d
       INNER JOIN diferido_cabecera c ON c.id = d.id_cabecera
       WHERE c.id_comprobante_sf = $1
          OR c.id_comprobante_relacionado = $1
       GROUP BY d.fecha_proceso
       ORDER BY d.fecha_proceso ASC`,
      [groupReference]
    );

    return {
      cabecera,
      detalle: detalleResult.rows,
      consolidado: consolidadoResult.rows,
      relacionados: relacionadosResult.rows
    };
  }

  async findActiveForDate(processDate, { limit, offset, afterId } = {}) {
    const safeLimit = Number.isInteger(limit) ? Math.min(limit, 1000) : null;
    const safeOffset = Number.isInteger(offset) ? offset : 0;
    const params = [processDate];

    let paginationSql = '';
    let cursorSql = '';
    const useCursor = Number.isInteger(afterId);

    if (useCursor) {
      params.push(afterId);
      cursorSql = `AND id > $${params.length}`;
    }

    if (safeLimit) {
      params.push(safeLimit);
      paginationSql = `LIMIT $${params.length}`;

      if (!useCursor) {
        params.push(safeOffset);
        paginationSql = `${paginationSql} OFFSET $${params.length}`;
      }
    }

    const result = await pool.query(
      `SELECT
         id,
         tipo_comprobante,
         fecha_inicio,
         fecha_fin,
         ultima_fecha_proceso,
         valor_diario,
         monto_total
       FROM diferido_cabecera
       WHERE estado = 'ACTIVO'
         AND fecha_inicio <= $1
         AND fecha_fin >= $1
         AND (ultima_fecha_proceso IS NULL OR ultima_fecha_proceso < $1)
         ${cursorSql}
       ORDER BY id ASC
       ${paginationSql}`,
      params
    );

    return result.rows;
  }

  async findPendingSapEntries() {
      const result = await pool.query(
      `SELECT
        d.id,
        d.id_cabecera,
        d.fecha_proceso,
        d.monto_dia,
        d.tipo_registro,
        d.origen_registro,
        d.estado_envio_sap,
        c.numero_comprobante,
        c.id_comprobante_sf,
        c.tipo_comprobante,
        c.producto
      FROM diferido_detalle d
      INNER JOIN diferido_cabecera c ON c.id = d.id_cabecera
      WHERE d.estado_envio_sap = 'PENDIENTE'
      ORDER BY d.fecha_proceso ASC, d.id ASC`
    );

    return result.rows;
  }

  async insertAccrualDetailsBatch(rows) {
    if (!rows.length) {
      return [];
    }

    const ids = rows.map((row) => Number(row.idCabecera));
    const fechas = rows.map((row) => row.fechaProceso);
    const montos = rows.map((row) => Number(row.montoDia));
    const tipos = rows.map((row) => row.tipoRegistro);

    const result = await pool.query(
      `INSERT INTO diferido_detalle (
         id_cabecera,
         fecha_proceso,
         mes_periodo,
         anio_periodo,
         monto_dia,
         tipo_registro,
         origen_registro,
         estado_envio_sap
       )
       SELECT
         source.id_cabecera,
         source.fecha_proceso,
         EXTRACT(MONTH FROM source.fecha_proceso::date),
         EXTRACT(YEAR FROM source.fecha_proceso::date),
         source.monto_dia,
         source.tipo_registro,
         'SISTEMA',
         'PENDIENTE'
       FROM UNNEST(
         $1::bigint[],
         $2::date[],
         $3::numeric[],
         $4::text[]
       ) AS source(id_cabecera, fecha_proceso, monto_dia, tipo_registro)
       ON CONFLICT (id_cabecera, fecha_proceso, tipo_registro, origen_registro) DO NOTHING
       RETURNING id_cabecera, fecha_proceso`,
      [ids, fechas, montos, tipos]
    );

    return result.rows;
  }

  async generateAccrualRange(idCabecera, fechaInicio, fechaFin) {
    if (!fechaInicio || !fechaFin || fechaInicio > fechaFin) {
      return;
    }

    await pool.query(
      'SELECT fn_generar_diferido_rango($1, $2, $3)',
      [idCabecera, fechaInicio, fechaFin]
    );
  }

  async ensureAutomaticAdjustmentForFinalDay(idCabecera, fechaProceso) {
    const result = await pool.query(
      `WITH cabecera AS (
         SELECT id, monto_total
         FROM diferido_cabecera
         WHERE id = $1
       ),
       agregado AS (
         SELECT COALESCE(SUM(monto_dia), 0) AS total_generado
         FROM diferido_detalle
         WHERE id_cabecera = $1
       )
       INSERT INTO diferido_detalle (
         id_cabecera,
         fecha_proceso,
         mes_periodo,
         anio_periodo,
         monto_dia,
         tipo_registro,
         origen_registro,
         estado_envio_sap
       )
       SELECT
         c.id,
         $2,
         EXTRACT(MONTH FROM $2::date),
         EXTRACT(YEAR FROM $2::date),
         ROUND(c.monto_total - a.total_generado, 6),
         'AJUSTE',
         'AUTOMATICO',
         'PENDIENTE'
       FROM cabecera c
       CROSS JOIN agregado a
       WHERE ABS(c.monto_total - a.total_generado) >= 0.000001
       ON CONFLICT (id_cabecera, fecha_proceso, tipo_registro, origen_registro) DO NOTHING
       RETURNING id_cabecera`,
      [idCabecera, fechaProceso]
    );

    return result.rowCount > 0;
  }

  async reconcileCabeceras(idCabeceras) {
    const uniqueIds = [...new Set(idCabeceras.map((id) => Number(id)).filter(Boolean))];

    if (!uniqueIds.length) {
      return [];
    }

    const result = await pool.query(
      `WITH agg AS (
         SELECT
           id_cabecera,
           ROUND(COALESCE(SUM(monto_dia), 0), 6) AS acumulado_devengado,
           MAX(fecha_proceso) AS ultima_fecha_proceso
         FROM diferido_detalle
         WHERE id_cabecera = ANY($1::bigint[])
         GROUP BY id_cabecera
       )
       UPDATE diferido_cabecera c
       SET
         acumulado_devengado = COALESCE(agg.acumulado_devengado, 0),
         saldo_pendiente = CASE
           WHEN ABS(c.monto_total - COALESCE(agg.acumulado_devengado, 0)) < 0.00001 THEN 0
           ELSE ROUND(c.monto_total - COALESCE(agg.acumulado_devengado, 0), 6)
         END,
         ultima_fecha_proceso = agg.ultima_fecha_proceso,
         estado = CASE
           WHEN agg.ultima_fecha_proceso IS NOT NULL
             AND agg.ultima_fecha_proceso >= c.fecha_fin
             AND ABS(c.monto_total - COALESCE(agg.acumulado_devengado, 0)) < 0.00001
           THEN 'FINALIZADO'
           ELSE 'ACTIVO'
         END
       FROM agg
       WHERE c.id = agg.id_cabecera
         AND c.id = ANY($1::bigint[])
       RETURNING c.*`,
      [uniqueIds]
    );

    return result.rows;
  }

  async processDailyAccrual(cabecera, processDate) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Si la fila ya existe para la fecha, no se vuelve a mover el acumulado.
      const insertResult = await client.query(
        `INSERT INTO diferido_detalle (
           id_cabecera,
           fecha_proceso,
           mes_periodo,
           anio_periodo,
           monto_dia,
           tipo_registro,
           origen_registro,
           estado_envio_sap
         )
         VALUES (
           $1,
           $2,
           EXTRACT(MONTH FROM $2::date),
           EXTRACT(YEAR FROM $2::date),
           $3,
           CASE WHEN $4 = 'NCR' THEN 'REVERSO' ELSE 'VENTA' END,
           'SISTEMA',
           'PENDIENTE'
         )
         ON CONFLICT (id_cabecera, fecha_proceso, tipo_registro, origen_registro) DO NOTHING
         RETURNING *`,
        [cabecera.id, processDate, cabecera.valor_diario, cabecera.tipo_comprobante]
      );

      if (insertResult.rowCount === 0) {
        await client.query('ROLLBACK');
        return { created: false, finalized: false };
      }

      // Si el ultimo dia deja un residual por redondeo, se inserta un AJUSTE automatico auditable.
      if (new Date(cabecera.fecha_fin).toISOString().slice(0, 10) === processDate) {
        const sumResult = await client.query(
          `SELECT COALESCE(SUM(monto_dia), 0) AS total_generado
           FROM diferido_detalle
           WHERE id_cabecera = $1`,
          [cabecera.id]
        );

        const totalGenerado = Number(sumResult.rows[0]?.total_generado || 0);
        const residual = this.normalizeResidual(Number(cabecera.monto_total) - totalGenerado);

        if (residual !== 0) {
          await client.query(
            `INSERT INTO diferido_detalle (
               id_cabecera,
               fecha_proceso,
               mes_periodo,
               anio_periodo,
               monto_dia,
               tipo_registro,
               origen_registro,
               estado_envio_sap
             )
             VALUES (
               $1,
               $2,
               EXTRACT(MONTH FROM $2::date),
               EXTRACT(YEAR FROM $2::date),
               $3,
               'AJUSTE',
               'AUTOMATICO',
               'PENDIENTE'
             )
             ON CONFLICT (id_cabecera, fecha_proceso, tipo_registro, origen_registro) DO NOTHING`,
            [cabecera.id, processDate, residual]
          );
        }
      }

      // El cierre se resuelve dentro de la misma transacción para mantener saldo y estado consistentes.
      const updatedCabecera = await client.query(
        `UPDATE diferido_cabecera
         SET
           acumulado_devengado = ROUND(acumulado_devengado + $2, 6),
           saldo_pendiente = CASE
             WHEN ABS(monto_total - ROUND(acumulado_devengado + $2, 6)) < 0.00001 THEN 0
             ELSE ROUND(monto_total - ROUND(acumulado_devengado + $2, 6), 6)
           END,
           ultima_fecha_proceso = $1,
           estado = CASE
             WHEN fecha_fin <= $1
               AND ABS(monto_total - ROUND(acumulado_devengado + $2, 6)) < 0.00001
             THEN 'FINALIZADO'
             ELSE 'ACTIVO'
           END
         WHERE id = $3
         RETURNING *`,
        [processDate, cabecera.valor_diario, cabecera.id]
      );

      await client.query('COMMIT');

      return {
        created: true,
        finalized: updatedCabecera.rows[0]?.estado === 'FINALIZADO'
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async createManualAdjustment({
    idCabecera,
    fechaProceso,
    montoDia,
    motivoAjuste,
    usuarioAjuste,
    fechaAjuste
  }) {
    const result = await pool.query(
      `INSERT INTO diferido_detalle (
         id_cabecera,
         fecha_proceso,
         mes_periodo,
         anio_periodo,
         monto_dia,
         tipo_registro,
         origen_registro,
         motivo_ajuste,
         usuario_ajuste,
         fecha_ajuste,
         estado_envio_sap
       )
       VALUES (
         $1,
         $2,
         EXTRACT(MONTH FROM $2::date),
         EXTRACT(YEAR FROM $2::date),
         $3,
         'AJUSTE',
         'MANUAL',
         $4,
         $5,
         $6,
         'PENDIENTE'
       )
       ON CONFLICT (id_cabecera, fecha_proceso, tipo_registro, origen_registro) DO NOTHING
       RETURNING *`,
      [idCabecera, fechaProceso, montoDia, motivoAjuste, usuarioAjuste, fechaAjuste]
    );

    return result.rows[0] || null;
  }

  async hasSentSapDetail(idCabecera) {
    const result = await pool.query(
      `SELECT 1
       FROM diferido_detalle
       WHERE id_cabecera = $1
         AND estado_envio_sap = 'ENVIADO'
       LIMIT 1`,
      [idCabecera]
    );

    return result.rowCount > 0;
  }

  async reconcileCabecera(idCabecera) {
    const result = await pool.query(
      `UPDATE diferido_cabecera c
       SET
         acumulado_devengado = ROUND(COALESCE(agg.acumulado_devengado, 0), 6),
         saldo_pendiente = CASE
           WHEN ABS(c.monto_total - ROUND(COALESCE(agg.acumulado_devengado, 0), 6)) < 0.00001 THEN 0
           ELSE ROUND(c.monto_total - ROUND(COALESCE(agg.acumulado_devengado, 0), 6), 6)
         END,
         ultima_fecha_proceso = agg.ultima_fecha_proceso,
         estado = CASE
           WHEN agg.ultima_fecha_proceso IS NOT NULL
             AND agg.ultima_fecha_proceso >= c.fecha_fin
             AND ABS(c.monto_total - ROUND(COALESCE(agg.acumulado_devengado, 0), 6)) < 0.00001
           THEN 'FINALIZADO'
           ELSE 'ACTIVO'
         END
       FROM (
         SELECT
           id_cabecera,
           SUM(monto_dia) AS acumulado_devengado,
           MAX(fecha_proceso) AS ultima_fecha_proceso
         FROM diferido_detalle
         WHERE id_cabecera = $1
         GROUP BY id_cabecera
       ) agg
       WHERE c.id = $1
       RETURNING c.*`,
      [idCabecera]
    );

    if (result.rowCount > 0) {
      return result.rows[0];
    }

    const emptyResult = await pool.query(
      `UPDATE diferido_cabecera
       SET
         acumulado_devengado = 0,
         saldo_pendiente = CASE
           WHEN ABS(monto_total) < 0.00001 THEN 0
           ELSE ROUND(monto_total, 6)
         END,
         ultima_fecha_proceso = NULL,
         estado = 'ACTIVO'
       WHERE id = $1
       RETURNING *`,
      [idCabecera]
    );

    return emptyResult.rows[0] || null;
  }

  async markSapStatus(detailId, status) {
    const result = await pool.query(
      `UPDATE diferido_detalle
       SET estado_envio_sap = $2
       WHERE id = $1
       RETURNING *`,
      [detailId, status]
    );

    return result.rows[0];
  }
}
