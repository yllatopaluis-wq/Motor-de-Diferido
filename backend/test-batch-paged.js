import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_BASE_URL = process.env.MASSIVE_TEST_API_URL || `http://127.0.0.1:${process.env.PORT || 4000}`;
const ADMIN_USERNAME = process.env.MASSIVE_TEST_ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.MASSIVE_TEST_ADMIN_PASSWORD || 'Admin123!';
const PROCESS_DATE = process.env.MASSIVE_TEST_PROCESS_DATE || new Date().toISOString().slice(0, 10);
const PAGE_LIMIT = Number(process.env.MASSIVE_TEST_BATCH_LIMIT || 500);
const REQUEST_TIMEOUT_MS = Number(process.env.MASSIVE_TEST_BATCH_TIMEOUT_MS || 300000);
const MAX_PAGES = Number(process.env.MASSIVE_TEST_BATCH_MAX_PAGES || 10000);

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS
});

const nowMs = () => Date.now();

const loginAdmin = async () => {
  const response = await http.post('/api/auth/login', {
    username: ADMIN_USERNAME,
    password: ADMIN_PASSWORD
  });

  return response.data.token;
};

const runBatchPage = async (token, { afterId }) => {
  const startedAt = nowMs();
  const response = await http.post(
    '/api/diferidos/procesar',
    {
      fecha_proceso: PROCESS_DATE,
      limit: PAGE_LIMIT,
      after_id: afterId
    },
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );

  return {
    durationMs: nowMs() - startedAt,
    result: response.data
  };
};

const main = async () => {
  console.log('Iniciando batch paginado...');
  console.log(`API: ${API_BASE_URL}`);
  console.log(`Fecha proceso: ${PROCESS_DATE}`);
  console.log(`Limit por pagina: ${PAGE_LIMIT}`);

  const token = await loginAdmin();
  let lastId = null;
  let page = 1;
  let totalDuration = 0;
  let totalCreated = 0;
  let totalRegularized = 0;
  let totalSkipped = 0;
  let totalFinalized = 0;

  while (page <= MAX_PAGES) {
    const { durationMs, result } = await runBatchPage(token, { afterId: lastId });
    totalDuration += durationMs;
    totalCreated += Number(result.created || 0);
    totalRegularized += Number(result.regularized || 0);
    totalSkipped += Number(result.skipped || 0);
    totalFinalized += Number(result.finalized || 0);

    const parsedLastId = Number(result.lastId);
    const nextLastId = Number.isFinite(parsedLastId) ? parsedLastId : lastId;
    console.log(
      `[Pagina ${page}] afterId=${lastId ?? '-'} -> lastId=${nextLastId ?? '-'} candidates=${result.totalCandidates} created=${result.created} regularized=${result.regularized} skipped=${result.skipped} finalized=${result.finalized} time=${durationMs}ms`
    );

    if (nextLastId === lastId) {
      console.log('Cursor sin avance, deteniendo para evitar loop.');
      break;
    }

    lastId = nextLastId;

    if (!result.totalCandidates || result.totalCandidates < PAGE_LIMIT || !lastId) {
      break;
    }

    page += 1;
  }

  console.log('\n=== RESUMEN BATCH PAGINADO ===');
  console.log(`Paginas procesadas: ${page}`);
  console.log(`Tiempo total: ${totalDuration} ms`);
  console.log(`Created: ${totalCreated}`);
  console.log(`Regularized: ${totalRegularized}`);
  console.log(`Skipped: ${totalSkipped}`);
  console.log(`Finalized: ${totalFinalized}`);
};

main().catch((error) => {
  console.error('Batch paginado fallido:', error.response?.data?.message || error.message);
  process.exitCode = 1;
});
