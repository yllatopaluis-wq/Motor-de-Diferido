import axios from 'axios';
import { env } from '../config/env.js';
import { DiferidoRepository } from '../repositories/diferidoRepository.js';
import { logger } from '../utils/logger.js';

const sapClient = axios.create({
  baseURL: env.SAP_BASE_URL,
  timeout: env.SAP_TIMEOUT_MS
});

export class SapService {
  constructor(repository = new DiferidoRepository()) {
    this.repository = repository;
  }

  async simulateOrSend(detail) {
    if (env.SAP_MOCK_MODE) {
      // Permite probar reprocesos y manejo de errores sin depender de SAP real.
      if (detail.numero_comprobante.startsWith(env.SAP_MOCK_FAILURE_PREFIX)) {
        throw new Error('SAP mock failure');
      }

      return {
        status: 'OK',
        reference: `MOCK-${detail.id}`
      };
    }

    const response = await sapClient.post('/revenue-recognition', {
      detail_id: detail.id,
      id_cabecera: detail.id_cabecera,
      fecha_proceso: detail.fecha_proceso,
      monto_dia: detail.monto_dia,
      comprobante: detail.numero_comprobante,
      producto: detail.producto,
      tipo_comprobante: detail.tipo_comprobante
    });

    return response.data;
  }

  async sendPending() {
    const pendingEntries = await this.repository.findPendingSapEntries();
    const summary = {
      total: pendingEntries.length,
      enviados: 0,
      errores: 0,
      detalles: []
    };

    // Cada detalle se procesa de forma independiente para no bloquear el lote completo.
    for (const detail of pendingEntries) {
      try {
        const response = await this.simulateOrSend(detail);
        await this.repository.markSapStatus(detail.id, 'ENVIADO');
        summary.enviados += 1;
        summary.detalles.push({
          detailId: detail.id,
          status: 'ENVIADO',
          response
        });
      } catch (error) {
        logger.error('Error sending detail to SAP', {
          detailId: detail.id,
          error: error.message
        });
        await this.repository.markSapStatus(detail.id, 'ERROR');
        summary.errores += 1;
        summary.detalles.push({
          detailId: detail.id,
          status: 'ERROR',
          error: error.message
        });
      }
    }

    return summary;
  }
}
