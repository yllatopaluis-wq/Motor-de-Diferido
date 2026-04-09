import { Router } from 'express';
import { login, me } from '../controllers/authController.js';
import {
  createManualAdjustment,
  createDiferido,
  exportDiferidos,
  getDiferidoDetail,
  listDiferidos,
  runAccrualNow
} from '../controllers/diferidoController.js';
import { enviarSap } from '../controllers/sapController.js';
import { authorizeRoles, requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.post('/api/auth/login', login);
router.get('/api/auth/me', requireAuth, me);

router.post('/api/diferidos', createDiferido);
router.get('/api/diferidos', requireAuth, authorizeRoles('ADMIN', 'CONSULTA', 'AJUSTE'), listDiferidos);
router.get('/api/diferidos/export', requireAuth, authorizeRoles('ADMIN', 'CONSULTA', 'AJUSTE'), exportDiferidos);
router.get('/api/diferidos/:id/detalle', requireAuth, authorizeRoles('ADMIN', 'CONSULTA', 'AJUSTE'), getDiferidoDetail);
router.post('/api/diferidos/:id/ajustes', requireAuth, authorizeRoles('ADMIN', 'AJUSTE'), createManualAdjustment);
router.post('/api/diferidos/procesar', requireAuth, authorizeRoles('ADMIN'), runAccrualNow);
router.post('/api/enviar-sap', requireAuth, authorizeRoles('ADMIN'), enviarSap);

export default router;
