import { Router } from 'express';
import analyticsContainer from '../dependencies/analytics.dependencies.js';
import authenticate from '../../../shared/middlewares/authenticate.js';

const { analyticsController } = analyticsContainer.controllers;
const router = Router();

router.use(authenticate);

router.get('/stats', (req, res, next) => analyticsController.getStats(req, res, next));
router.get('/top-endpoints', (req, res, next) =>
  analyticsController.getTopEndpoints(req, res, next)
);
router.get('/timeseries', (req, res, next) => analyticsController.getTimeSeries(req, res, next));
router.get('/dashboard', (req, res, next) => analyticsController.getDashboard(req, res, next));

export default router;
