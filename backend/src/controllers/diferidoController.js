import { DiferidoService } from '../services/diferidoService.js';
import { getDateInTimeZone } from '../utils/date.js';
import { env } from '../config/env.js';

const diferidoService = new DiferidoService();

export const createDiferido = async (req, res, next) => {
  try {
    const result = await diferidoService.create(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const listDiferidos = async (req, res, next) => {
  try {
    const result = await diferidoService.list(req.query);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const exportDiferidos = async (req, res, next) => {
  try {
    const { rows, meta } = await diferidoService.export(req.query);
    const filename = `diferidos-${meta.generatedAt}.csv`;

    const escapeCsv = (value) => {
      if (value === null || value === undefined) {
        return '';
      }
      const text = String(value);
      if (/[",\n]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
      }
      return text;
    };

    const header = [
      'id',
      'numero_comprobante',
      'producto',
      'fecha_inicio',
      'fecha_fin',
      'mes_registro',
      'anio_registro',
      'acumulado_devengado',
      'saldo_pendiente',
      'id_order',
      'periodo',
      'estado',
      'estado_envio_sap'
    ];

    const lines = [header.join(',')];

    rows.forEach((row) => {
      lines.push([
        escapeCsv(row.id),
        escapeCsv(row.numero_comprobante),
        escapeCsv(row.producto),
        escapeCsv(row.fecha_inicio),
        escapeCsv(row.fecha_fin),
        escapeCsv(row.mes_registro),
        escapeCsv(row.anio_registro),
        escapeCsv(row.acumulado_devengado),
        escapeCsv(row.saldo_pendiente),
        escapeCsv(row.id_order),
        escapeCsv(row.periodo),
        escapeCsv(row.estado),
        escapeCsv(row.estado_envio_sap)
      ].join(','));
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(`\uFEFF${lines.join('\n')}`);
  } catch (error) {
    next(error);
  }
};

export const getDiferidoDetail = async (req, res, next) => {
  try {
    const limitRaw = req.query?.limit;
    const offsetRaw = req.query?.offset;
    const limit = Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : undefined;
    const offset = Number.isFinite(Number(offsetRaw)) ? Number(offsetRaw) : undefined;
    const result = await diferidoService.getById(req.params.id, { limit, offset });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const runAccrualNow = async (req, res, next) => {
  try {
    const processDate = req.body?.fecha_proceso || getDateInTimeZone(env.TIMEZONE);
    const limitRaw = req.body?.limit;
    const offsetRaw = req.body?.offset;
    const afterIdRaw = req.body?.after_id;
    const pagedRaw = req.body?.paged;

    const limit = Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : 500;
    const offset = Number.isFinite(Number(offsetRaw)) ? Number(offsetRaw) : undefined;
    let afterId = Number.isFinite(Number(afterIdRaw)) ? Number(afterIdRaw) : undefined;
    const paged = typeof pagedRaw === 'boolean' ? pagedRaw : true;

    if (!paged) {
      const result = await diferidoService.runDailyAccrual(processDate, { limit, offset, afterId });
      res.json(result);
      return;
    }

    const summary = {
      processedDate: processDate,
      totalCandidates: 0,
      created: 0,
      skipped: 0,
      regularized: 0,
      finalized: 0,
      lastId: null,
      pagesProcessed: 0
    };

    const maxPages = Number(process.env.BATCH_PAGED_MAX_PAGES || 5000);
    let previousAfterId = null;

    while (summary.pagesProcessed < maxPages) {
      const pageResult = await diferidoService.runDailyAccrual(processDate, { limit, afterId });

      summary.pagesProcessed += 1;
      summary.totalCandidates += pageResult.totalCandidates || 0;
      summary.created += pageResult.created || 0;
      summary.skipped += pageResult.skipped || 0;
      summary.regularized += pageResult.regularized || 0;
      summary.finalized += pageResult.finalized || 0;
      summary.lastId = pageResult.lastId || summary.lastId;

      if (!pageResult.lastId || pageResult.totalCandidates === 0) {
        break;
      }

      if (previousAfterId !== null && pageResult.lastId === previousAfterId) {
        break;
      }

      previousAfterId = pageResult.lastId;
      afterId = pageResult.lastId;
    }

    res.json(summary);
  } catch (error) {
    next(error);
  }
};

export const createManualAdjustment = async (req, res, next) => {
  try {
    const result = await diferidoService.createManualAdjustment(req.params.id, req.body, req.user);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};
