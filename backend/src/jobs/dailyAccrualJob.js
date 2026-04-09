import cron from 'node-cron';
import { env } from '../config/env.js';
import { DiferidoService } from '../services/diferidoService.js';
import { getDateInTimeZone } from '../utils/date.js';
import { logger } from '../utils/logger.js';

const diferidoService = new DiferidoService();

export const startDailyAccrualJob = () => {
  cron.schedule(
    env.CRON_SCHEDULE,
    async () => {
      const processDate = getDateInTimeZone(env.TIMEZONE);

      try {
        logger.info('Starting scheduled accrual process', { processDate });
        const result = await diferidoService.runDailyAccrual(processDate);
        logger.info('Scheduled accrual process finished', result);
      } catch (error) {
        logger.error('Scheduled accrual process failed', {
          processDate,
          error: error.message
        });
      }
    },
    {
      timezone: env.TIMEZONE
    }
  );

  logger.info('Daily accrual cron started', {
    schedule: env.CRON_SCHEDULE,
    timezone: env.TIMEZONE
  });
};
