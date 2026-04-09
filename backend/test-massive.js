import axios from 'axios';
import dotenv from 'dotenv';
import pkg from 'pg';

dotenv.config();

const { Pool } = pkg;

const TOTAL_RECORDS = Number(process.env.MASSIVE_TEST_TOTAL || 30000);
const CONCURRENCY = Number(process.env.MASSIVE_TEST_CONCURRENCY || 50);
const API_BASE_URL = process.env.MASSIVE_TEST_API_URL || `http://127.0.0.1:${process.env.PORT || 4000}`;
const BATCH_PROCESS_DATE = process.env.MASSIVE_TEST_PROCESS_DATE || new Date().toISOString().slice(0, 10);
const ADMIN_USERNAME = process.env.MASSIVE_TEST_ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.MASSIVE_TEST_ADMIN_PASSWORD || 'Admin123!';
const REQUEST_TIMEOUT_MS = Number(process.env.MASSIVE_TEST_REQUEST_TIMEOUT_MS || 120000);
const BATCH_TIMEOUT_MS = Number(process.env.MASSIVE_TEST_BATCH_TIMEOUT_MS || 300000);
const MAX_RETRIES = Number(process.env.MASSIVE_TEST_MAX_RETRIES || 2);
const LOOKBACK_DAYS = 90;
const LOOKAHEAD_DAYS = 90;
const PROGRESS_STEP = 1000;

const PERIODS = ['Mensual', 'Trimestral', 'Semestral', 'Anual'];
const PRODUCTS = {
  venta: ['Suscripcion Digital', 'Comercio Basico', 'Gestion Basico', 'Comercio Estandar'],
  renovacion: ['Renovacion Digital', 'Renovacion Comercio', 'Renovacion Premium']
};

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

const metrics = {
  insertedOk: 0,
  insertedError: 0,
  insertionErrors: [],
  generatedCounts: {
    FAC_VENTA: 0,
    FAC_RENOVACION: 0,
    NCR: 0
  }
};

const nowMs = () => Date.now();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const shouldRetry = (error) => {
  const status = error.response?.status;
  const code = error.code;

  return (
    code === 'ECONNABORTED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    status === 429 ||
    (status >= 500 && status <= 599)
  );
};

const executeWithRetry = async (operation, { retries = MAX_RETRIES, delayMs = 500 } = {}) => {
  let attempt = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= retries || !shouldRetry(error)) {
        throw error;
      }

      attempt += 1;
      await wait(delayMs * attempt);
    }
  }
};

const formatDate = (date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addUtcDays = (date, days) => {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
};

const addUtcMonthsMinusOneDay = (date, months) => {
  const copy = new Date(date.getTime());
  copy.setUTCMonth(copy.getUTCMonth() + months);
  copy.setUTCDate(copy.getUTCDate() - 1);
  return copy;
};

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const randomFrom = (items) => items[randomInt(0, items.length - 1)];

const randomAmountByPeriod = (periodo) => {
  switch (periodo) {
    case 'Mensual':
      return randomInt(30, 400);
    case 'Trimestral':
      return randomInt(120, 1200);
    case 'Semestral':
      return randomInt(240, 2400);
    case 'Anual':
      return randomInt(480, 4800);
    default:
      return randomInt(30, 400);
  }
};

const randomDateWindow = () => {
  const today = new Date();
  const baseUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const offset = randomInt(-LOOKBACK_DAYS, LOOKAHEAD_DAYS);
  return addUtcDays(baseUtc, offset);
};

const buildFacPayload = ({ runId, index, category }) => {
  const periodo = randomFrom(PERIODS);
  const fechaInicio = randomDateWindow();
  const meses = periodo === 'Mensual' ? 1 : periodo === 'Trimestral' ? 3 : periodo === 'Semestral' ? 6 : 12;
  const fechaFin = addUtcMonthsMinusOneDay(fechaInicio, meses);
  const monto = randomAmountByPeriod(periodo);
  const comprobantePrefix = category === 'renovacion' ? 'REN' : 'FAC';

  if (category === 'renovacion') {
    metrics.generatedCounts.FAC_RENOVACION += 1;
  } else {
    metrics.generatedCounts.FAC_VENTA += 1;
  }

  return {
    id_comprobante_sf: `${comprobantePrefix}-${runId}-${String(index).padStart(5, '0')}`,
    tipo_comprobante: 'FAC',
    numero_comprobante: `${category === 'renovacion' ? 'R' : 'F'}${String(runId).slice(-6)}-${String(index).padStart(5, '0')}`,
    id_suscripcion: `SUSC-${runId}-${String(index).padStart(5, '0')}`,
    id_order: `ORD-${runId}-${String(index).padStart(5, '0')}`,
    periodo,
    fecha_inicio: formatDate(fechaInicio),
    fecha_fin: formatDate(fechaFin),
    monto_neto: monto,
    estado_sap: 'OK',
    producto: randomFrom(PRODUCTS[category]),
    id_producto: category === 'renovacion' ? 'PROD-REN' : 'PROD-FAC',
    id_comprobante_relacionado: null
  };
};

const buildNcrPayload = ({ runId, index, relatedFac }) => {
  const relatedStart = new Date(`${relatedFac.fecha_inicio}T00:00:00Z`);
  const relatedEnd = new Date(`${relatedFac.fecha_fin}T00:00:00Z`);
  const totalDays = Math.max(
    1,
    Math.floor((relatedEnd.getTime() - relatedStart.getTime()) / (24 * 60 * 60 * 1000)) + 1
  );
  const startOffset = totalDays === 1 ? 0 : randomInt(0, Math.max(0, totalDays - 1));
  const startDate = addUtcDays(relatedStart, startOffset);
  const remainingDays = Math.max(
    1,
    Math.floor((relatedEnd.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)) + 1
  );
  const ncrDays = randomInt(1, remainingDays);
  const endDate = addUtcDays(startDate, ncrDays - 1);
  const ratio = ncrDays / totalDays;
  const montoNeto = Math.max(1, Number((Number(relatedFac.monto_neto) * ratio).toFixed(2)));

  metrics.generatedCounts.NCR += 1;

  return {
    id_comprobante_sf: `NCR-${runId}-${String(index).padStart(5, '0')}`,
    tipo_comprobante: 'NCR',
    numero_comprobante: `NC${String(runId).slice(-6)}-${String(index).padStart(5, '0')}`,
    id_suscripcion: relatedFac.id_suscripcion,
    id_order: relatedFac.id_order,
    periodo: relatedFac.periodo,
    fecha_inicio: formatDate(startDate),
    fecha_fin: formatDate(endDate),
    monto_neto: montoNeto,
    estado_sap: 'OK',
    producto: relatedFac.producto,
    id_producto: relatedFac.id_producto,
    id_comprobante_relacionado: relatedFac.id_comprobante_sf
  };
};

const createDataset = () => {
  const runId = nowMs();
  const facVentaCount = Math.floor(TOTAL_RECORDS * 0.7);
  const facRenovacionCount = Math.floor(TOTAL_RECORDS * 0.2);
  const ncrCount = TOTAL_RECORDS - facVentaCount - facRenovacionCount;
  const facs = [];
  const allPayloads = [];

  for (let index = 1; index <= facVentaCount; index += 1) {
    const payload = buildFacPayload({ runId, index, category: 'venta' });
    facs.push(payload);
    allPayloads.push(payload);
  }

  for (let offset = 1; offset <= facRenovacionCount; offset += 1) {
    const payload = buildFacPayload({ runId, index: facVentaCount + offset, category: 'renovacion' });
    facs.push(payload);
    allPayloads.push(payload);
  }

  for (let offset = 1; offset <= ncrCount; offset += 1) {
    const relatedFac = facs[randomInt(0, facs.length - 1)];
    allPayloads.push(
      buildNcrPayload({
        runId,
        index: facVentaCount + facRenovacionCount + offset,
        relatedFac
      })
    );
  }

  return {
    runId,
    payloads: allPayloads
  };
};

const createLimiter = (limit) => {
  let activeCount = 0;
  const queue = [];

  const next = () => {
    if (activeCount >= limit || queue.length === 0) {
      return;
    }

    activeCount += 1;
    const { task, resolve, reject } = queue.shift();

    Promise.resolve()
      .then(task)
      .then(resolve)
      .catch(reject)
      .finally(() => {
        activeCount -= 1;
        next();
      });
  };

  return (task) =>
    new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject });
      next();
    });
};

const logProgress = (completed, total, label) => {
  if (completed % PROGRESS_STEP === 0 || completed === total) {
    console.log(`[${label}] ${completed}/${total}`);
  }
};

const insertPayload = async (payload) => {
  try {
    await executeWithRetry(() => http.post('/api/diferidos', payload));
    metrics.insertedOk += 1;
  } catch (error) {
    metrics.insertedError += 1;
    metrics.insertionErrors.push({
      id_comprobante_sf: payload.id_comprobante_sf,
      status: error.response?.status || 0,
      message: error.response?.data?.message || error.message
    });
  }
};

const insertPayloadsInParallel = async (payloads) => {
  const limit = createLimiter(CONCURRENCY);
  let completed = 0;

  await Promise.all(
    payloads.map((payload) =>
      limit(async () => {
        await insertPayload(payload);
        completed += 1;
        logProgress(completed, payloads.length, 'Insercion');
      })
    )
  );
};

const loginAdmin = async () => {
  const response = await executeWithRetry(() =>
    http.post('/api/auth/login', {
      username: ADMIN_USERNAME,
      password: ADMIN_PASSWORD
    })
  );

  return response.data.token;
};

const runBatch = async (token, label) => {
  const startedAt = nowMs();
  const response = await executeWithRetry(
    () =>
      http.post(
        '/api/diferidos/procesar',
        { fecha_proceso: BATCH_PROCESS_DATE },
        {
          timeout: BATCH_TIMEOUT_MS,
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      ),
    { retries: MAX_RETRIES, delayMs: 1000 }
  );

  const durationMs = nowMs() - startedAt;
  console.log(`[Batch ${label}] ${durationMs} ms`, response.data);
  return {
    durationMs,
    result: response.data
  };
};

const querySingleValue = async (sql) => {
  const result = await pool.query(sql);
  return result.rows[0];
};

const runValidations = async () => {
  const duplicateSystemByDay = await querySingleValue(`
    SELECT
      COUNT(*) AS total_rows,
      COUNT(DISTINCT (id_cabecera, fecha_proceso)) AS distinct_rows
    FROM diferido_detalle
    WHERE origen_registro = 'SISTEMA'
      AND tipo_registro IN ('VENTA', 'REVERSO')
  `);

  const duplicateExactUnique = await querySingleValue(`
    SELECT COUNT(*) AS duplicated_groups
    FROM (
      SELECT id_cabecera, fecha_proceso, tipo_registro, origen_registro, COUNT(*) AS total
      FROM diferido_detalle
      GROUP BY id_cabecera, fecha_proceso, tipo_registro, origen_registro
      HAVING COUNT(*) > 1
    ) duplicates
  `);

  const balanceCheck = await querySingleValue(`
    SELECT COUNT(*) AS invalid_rows
    FROM diferido_cabecera
    WHERE ABS((COALESCE(acumulado_devengado, 0) + COALESCE(saldo_pendiente, 0)) - COALESCE(monto_total, 0)) > 0.00001
  `);

  const futureDatesCheck = await querySingleValue(`
    SELECT COUNT(*) AS future_rows
    FROM diferido_detalle
    WHERE fecha_proceso > CURRENT_DATE
  `);

  const generatedDetails = await querySingleValue(`
    SELECT COUNT(*) AS total_details
    FROM diferido_detalle
  `);

  return {
    duplicateSystemByDay: {
      totalRows: Number(duplicateSystemByDay.total_rows),
      distinctRows: Number(duplicateSystemByDay.distinct_rows)
    },
    duplicateExactUnique: Number(duplicateExactUnique.duplicated_groups),
    invalidBalanceRows: Number(balanceCheck.invalid_rows),
    futureDetailRows: Number(futureDatesCheck.future_rows),
    totalGeneratedDetails: Number(generatedDetails.total_details)
  };
};

const printFinalSummary = ({ insertionDurationMs, firstBatch, secondBatch, validations }) => {
  console.log('\n=== RESULTADOS FINALES ===');
  console.log(`API base: ${API_BASE_URL}`);
  console.log(`Fecha batch: ${BATCH_PROCESS_DATE}`);
  console.log(`Total comprobantes generados: ${TOTAL_RECORDS}`);
  console.log(`FAC ventas: ${metrics.generatedCounts.FAC_VENTA}`);
  console.log(`FAC renovaciones: ${metrics.generatedCounts.FAC_RENOVACION}`);
  console.log(`NCR: ${metrics.generatedCounts.NCR}`);
  console.log(`Insertados OK: ${metrics.insertedOk}`);
  console.log(`Errores de insercion: ${metrics.insertedError}`);
  console.log(`Tiempo total insercion: ${insertionDurationMs} ms`);
  console.log(`Tiempo batch 1: ${firstBatch.durationMs} ms`);
  console.log(`Tiempo batch 2: ${secondBatch.durationMs} ms`);
  console.log(`Detalles generados: ${validations.totalGeneratedDetails}`);
  console.log(`Validacion duplicados sistema por dia: ${validations.duplicateSystemByDay.totalRows} vs ${validations.duplicateSystemByDay.distinctRows}`);
  console.log(`Duplicados exactos por clave unica: ${validations.duplicateExactUnique}`);
  console.log(`Cabeceras desbalanceadas: ${validations.invalidBalanceRows}`);
  console.log(`Detalles con fecha futura: ${validations.futureDetailRows}`);

  if (metrics.insertionErrors.length) {
    console.log('\n=== PRIMEROS ERRORES DE API ===');
    metrics.insertionErrors.slice(0, 20).forEach((errorItem, index) => {
      console.log(
        `${index + 1}. ${errorItem.id_comprobante_sf} | status=${errorItem.status} | ${errorItem.message}`
      );
    });
  }
};

const main = async () => {
  console.log('Iniciando prueba masiva...');
  console.log(`API: ${API_BASE_URL}`);
  console.log(`Total registros a generar: ${TOTAL_RECORDS}`);
  console.log(`Concurrencia: ${CONCURRENCY}`);
  console.log(`Timeout requests: ${REQUEST_TIMEOUT_MS} ms`);
  console.log(`Timeout batch: ${BATCH_TIMEOUT_MS} ms`);

  const dataset = createDataset();
  const insertionStartedAt = nowMs();
  await insertPayloadsInParallel(dataset.payloads);
  const insertionDurationMs = nowMs() - insertionStartedAt;

  await wait(500);

  const token = await loginAdmin();
  const firstBatch = await runBatch(token, '1');
  const secondBatch = await runBatch(token, '2');
  const validations = await runValidations();

  printFinalSummary({
    insertionDurationMs,
    firstBatch,
    secondBatch,
    validations
  });

  if (
    validations.duplicateExactUnique > 0 ||
    validations.invalidBalanceRows > 0 ||
    validations.futureDetailRows > 0
  ) {
    process.exitCode = 1;
  }
};

main()
  .catch((error) => {
    console.error('Prueba masiva fallida:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
