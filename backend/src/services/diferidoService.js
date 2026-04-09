import { z } from 'zod';
import { AppError } from '../middlewares/errorHandler.js';
import { DiferidoRepository } from '../repositories/diferidoRepository.js';
import { addDays, formatIsoDate, parseIsoDate } from '../utils/date.js';
import { logger } from '../utils/logger.js';

const MASSIVE_REGULARIZATION_THRESHOLD_DAYS = 5;

const periodoSchema = z.enum(['Mensual', 'Trimestral', 'Semestral', 'Anual']);

const createDiferidoSchema = z.object({
  id_comprobante_sf: z.string().min(1),
  tipo_comprobante: z.enum(['FAC', 'NCR']),
  numero_comprobante: z.string().min(1),
  id_suscripcion: z.string().trim().min(1).optional().nullable(),
  id_order: z.string().trim().min(1).optional().nullable(),
  periodo: z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    periodoSchema.nullable().optional()
  ),
  fecha_inicio: z.string().date(),
  fecha_fin: z.string().date(),
  monto_neto: z.coerce.number().positive(),
  estado_sap: z.string().min(1),
  producto: z.string().min(1),
  id_producto: z.string().min(1),
  id_comprobante_relacionado: z.string().nullable().optional()
});

const listFiltersSchema = z.object({
  producto: z.string().optional(),
  mes: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().min(1).max(12).optional()
  ),
  anio: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().min(2000).max(9999).optional()
  ),
  numero_comprobante: z.string().optional(),
  id: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().positive().optional()
  ),
  limit: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().min(1).max(1000).optional()
  ),
  offset: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.coerce.number().int().min(0).optional()
  )
});

const createManualAdjustmentSchema = z.object({
  fecha_proceso: z.string().date(),
  monto_dia: z.coerce.number().refine((value) => value !== 0, {
    message: 'monto_dia no puede ser cero'
  }),
  motivo_ajuste: z.string().trim().min(3).max(500),
  fecha_ajuste: z.string().datetime({ offset: true }).optional()
});

export class DiferidoService {
  constructor(repository = new DiferidoRepository()) {
    this.repository = repository;
  }

  async create(rawPayload) {
    const payload = createDiferidoSchema.parse(rawPayload);

    if (payload.estado_sap !== 'OK') {
      throw new AppError('El comprobante no puede procesarse porque estado_sap no es OK', 422);
    }

    const existing = await this.repository.existsByComprobanteId(payload.id_comprobante_sf);

    if (existing) {
      throw new AppError('El comprobante ya fue registrado', 409);
    }

    const startDate = new Date(`${payload.fecha_inicio}T00:00:00`);
    const endDate = new Date(`${payload.fecha_fin}T00:00:00`);

    if (endDate < startDate) {
      throw new AppError('fecha_fin no puede ser menor a fecha_inicio', 422);
    }

    // NCR siempre impacta el diferido con signo negativo, incluso si llega positivo desde origen.
    const dayMs = 24 * 60 * 60 * 1000;
    const diasTotales = Math.floor((endDate - startDate) / dayMs) + 1;
    const signedMonto = payload.tipo_comprobante === 'NCR'
      ? -Math.abs(payload.monto_neto)
      : Math.abs(payload.monto_neto);
    const valorDiario = Number((signedMonto / diasTotales).toFixed(6));

    return this.repository.createCabecera({
      idComprobanteSf: payload.id_comprobante_sf,
      tipoComprobante: payload.tipo_comprobante,
      numeroComprobante: payload.numero_comprobante,
      idSuscripcion: payload.id_suscripcion || null,
      idOrder: payload.id_order || null,
      periodo: payload.periodo || null,
      producto: payload.producto,
      idProducto: payload.id_producto,
      idComprobanteRelacionado: payload.id_comprobante_relacionado || null,
      fechaInicio: payload.fecha_inicio,
      fechaFin: payload.fecha_fin,
      montoTotal: signedMonto,
      valorDiario,
      diasTotales
    });
  }

  async list(rawFilters) {
    const filters = listFiltersSchema.parse(rawFilters);
    return this.repository.listCabeceras({
      producto: filters.producto,
      mes: filters.mes,
      anio: filters.anio,
      numeroComprobante: filters.numero_comprobante,
      id: filters.id,
      limit: filters.limit,
      offset: filters.offset
    });
  }

  async export(rawFilters) {
    const filters = listFiltersSchema.parse(rawFilters);
    return this.repository.exportCabeceras({
      producto: filters.producto,
      mes: filters.mes,
      anio: filters.anio,
      numeroComprobante: filters.numero_comprobante,
      id: filters.id
    });
  }

  async getById(id, { limit, offset } = {}) {
    const numericId = Number(id);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new AppError('Identificador invalido', 400);
    }

    const result = await this.repository.getCabeceraWithDetalle(numericId, { limit, offset });

    if (!result.cabecera) {
      throw new AppError('Diferido no encontrado', 404);
    }

    return result;
  }

  async createManualAdjustment(id, rawPayload, actingUser) {
    const numericId = Number(id);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new AppError('Identificador invalido', 400);
    }

    const payload = createManualAdjustmentSchema.parse(rawPayload);
    const cabecera = await this.repository.findById(numericId);

    if (!cabecera) {
      throw new AppError('Diferido no encontrado', 404);
    }

    const alreadySentToSap = await this.repository.hasSentSapDetail(numericId);

    if (alreadySentToSap) {
      throw new AppError('No se permite ajuste manual despues del envio a SAP', 422);
    }

    if (payload.fecha_proceso < cabecera.fecha_inicio || payload.fecha_proceso > cabecera.fecha_fin) {
      throw new AppError('La fecha del ajuste debe estar dentro del periodo del diferido', 422);
    }

    const created = await this.repository.createManualAdjustment({
      idCabecera: numericId,
      fechaProceso: payload.fecha_proceso,
      montoDia: Number(payload.monto_dia.toFixed(6)),
      motivoAjuste: payload.motivo_ajuste,
      usuarioAjuste: actingUser?.sub || actingUser?.nombre || 'sistema',
      fechaAjuste: payload.fecha_ajuste || new Date().toISOString()
    });

    if (!created) {
      throw new AppError('Ya existe un ajuste manual para esa fecha', 409);
    }

    const cabeceraReconciliada = await this.repository.reconcileCabecera(numericId);

    return {
      ajuste: created,
      cabecera: cabeceraReconciliada
    };
  }

  async runDailyAccrual(processDate, { limit, offset, afterId } = {}) {
    const activeRecords = await this.repository.findActiveForDate(processDate, {
      limit,
      offset,
      afterId
    });
    const processDateValue = parseIsoDate(processDate);
    const previousProcessDateValue = addDays(processDateValue, -1);
    const summary = {
      processedDate: processDate,
      totalCandidates: activeRecords.length,
      created: 0,
      skipped: 0,
      regularized: 0,
      finalized: 0,
      lastId: activeRecords.length ? activeRecords[activeRecords.length - 1].id : null
    };

    const nodeBatchRows = [];
    const changedCabeceras = new Set();
    const finalDayCabeceras = new Map();
    const regularizationTasks = [];

    // Estrategia hibrida:
    // - SQL regulariza rangos historicos grandes con generate_series
    // - Node inserta por lote los registros diarios y los rezagos cortos
    for (const cabecera of activeRecords) {
      const startDate = cabecera.ultima_fecha_proceso
        ? addDays(parseIsoDate(formatIsoDate(new Date(cabecera.ultima_fecha_proceso))), 1)
        : parseIsoDate(formatIsoDate(new Date(cabecera.fecha_inicio)));
      const endDate = parseIsoDate(formatIsoDate(new Date(cabecera.fecha_fin)));
      const lastDateToProcess = processDateValue < endDate ? processDateValue : endDate;

      if (startDate > lastDateToProcess) {
        summary.skipped += 1;
        continue;
      }

      const historicalRangeEnd = previousProcessDateValue < endDate ? previousProcessDateValue : endDate;
      const hasHistoricalGap = startDate <= historicalRangeEnd;

      if (hasHistoricalGap) {
        const pendingHistoricalDays = Math.floor(
          (historicalRangeEnd - startDate) / (24 * 60 * 60 * 1000)
        ) + 1;

        if (pendingHistoricalDays > MASSIVE_REGULARIZATION_THRESHOLD_DAYS) {
          const fechaInicioRegularizacion = formatIsoDate(startDate);
          const fechaFinRegularizacion = formatIsoDate(historicalRangeEnd);

          regularizationTasks.push({
            idCabecera: cabecera.id,
            fechaInicio: fechaInicioRegularizacion,
            fechaFin: fechaFinRegularizacion,
            pendingHistoricalDays
          });
        } else {
          let currentDate = startDate;

          while (currentDate <= historicalRangeEnd) {
            nodeBatchRows.push({
              idCabecera: cabecera.id,
              fechaProceso: formatIsoDate(currentDate),
              montoDia: cabecera.valor_diario,
              tipoRegistro: cabecera.tipo_comprobante === 'NCR' ? 'REVERSO' : 'VENTA'
            });
            currentDate = addDays(currentDate, 1);
          }
        }
      }

      if (lastDateToProcess.getTime() === processDateValue.getTime()) {
        nodeBatchRows.push({
          idCabecera: cabecera.id,
          fechaProceso: processDate,
          montoDia: cabecera.valor_diario,
          tipoRegistro: cabecera.tipo_comprobante === 'NCR' ? 'REVERSO' : 'VENTA'
        });
      }

      if (lastDateToProcess.getTime() === endDate.getTime()) {
        finalDayCabeceras.set(cabecera.id, formatIsoDate(endDate));
      }
    }

    if (regularizationTasks.length) {
      const batchSize = 25;

      for (let i = 0; i < regularizationTasks.length; i += batchSize) {
        const batch = regularizationTasks.slice(i, i + batchSize);

        logger.info('Running SQL accrual regularization batch', {
          processDate,
          batch: Math.floor(i / batchSize) + 1,
          totalBatches: Math.ceil(regularizationTasks.length / batchSize),
          size: batch.length
        });

        const results = await Promise.allSettled(
          batch.map(async (task) => {
            logger.info('Running SQL accrual regularization', {
              idCabecera: task.idCabecera,
              fechaInicio: task.fechaInicio,
              fechaFin: task.fechaFin,
              pendingHistoricalDays: task.pendingHistoricalDays
            });

            await this.repository.generateAccrualRange(
              task.idCabecera,
              task.fechaInicio,
              task.fechaFin
            );

            return task.idCabecera;
          })
        );

        const rejected = results.find((item) => item.status === 'rejected');

        if (rejected) {
          throw rejected.reason;
        }

        for (const item of results) {
          if (item.status === 'fulfilled') {
            summary.regularized += 1;
            changedCabeceras.add(item.value);
          }
        }
      }
    }

    if (nodeBatchRows.length) {
      logger.info('Running Node batch accrual insert', {
        processDate,
        rows: nodeBatchRows.length
      });

      const chunkSize = 2000;

      for (let i = 0; i < nodeBatchRows.length; i += chunkSize) {
        const chunk = nodeBatchRows.slice(i, i + chunkSize);
        const insertedRows = await this.repository.insertAccrualDetailsBatch(chunk);
        summary.created += insertedRows.length;

        for (const row of insertedRows) {
          changedCabeceras.add(row.id_cabecera);
        }
      }
    }

    for (const [idCabecera, fechaFin] of finalDayCabeceras.entries()) {
      const adjustmentCreated = await this.repository.ensureAutomaticAdjustmentForFinalDay(
        idCabecera,
        fechaFin
      );

      if (adjustmentCreated) {
        changedCabeceras.add(idCabecera);
      }
    }

    if (changedCabeceras.size) {
      const reconciledCabeceras = await this.repository.reconcileCabeceras([...changedCabeceras]);
      summary.finalized = reconciledCabeceras.filter((item) => item.estado === 'FINALIZADO').length;
    }

    summary.skipped = activeRecords.length - changedCabeceras.size;

    return summary;
  }
}
