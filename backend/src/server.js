import { app } from './app.js';
import { env } from './config/env.js';
import { startDailyAccrualJob } from './jobs/dailyAccrualJob.js';
import { logger } from './utils/logger.js';

app.listen(env.PORT, () => {
  logger.info('Backend server started', {
    port: env.PORT,
    environment: env.NODE_ENV
  });
});

startDailyAccrualJob();
