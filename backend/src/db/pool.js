import pkg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const { Pool } = pkg;

const shouldUseSsl = env.NODE_ENV === 'production' ||
  /pooler\.supabase\.com/i.test(env.DATABASE_URL || '');

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: shouldUseSsl ? { rejectUnauthorized: false } : false,
  statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT || 600000),
  query_timeout: Number(process.env.PG_QUERY_TIMEOUT || 600000),
  connectionTimeoutMillis: Number(process.env.PG_CONNECTION_TIMEOUT || 60000),
  max: Number(process.env.PG_POOL_MAX || 15),
  idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT || 30000)
});

pool.on('connect', () => {
  logger.info('Database connection established');
});

pool.on('error', (error) => {
  logger.error('Unexpected database error', { error: error.message });
});
