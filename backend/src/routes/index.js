import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './authRoutes.js';
import projectRoutes from './projectRoutes.js';
import deploymentRoutes from './deploymentRoutes.js';
import logRoutes from './logRoutes.js';
import incidentRoutes from './incidentRoutes.js';
import analyticsRoutes from './analyticsRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    success: dbReady,
    data: {
      status: dbReady ? 'ok' : 'degraded',
      database: dbReady ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString()
    }
  });
});

router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);
router.use('/deployments', deploymentRoutes);
router.use('/logs', logRoutes);
router.use('/incidents', incidentRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
