import express from 'express';
import ingestContainer from '../dependencies/ingest.dependencies.js';
import config from '../../../shared/config/index.js';
import validateApiKey from '../../../shared/middlewares/validate-api-key.js';
import { validateIngestHit } from '../validation/ingest.validation.js';
import rateLimiter from '../../../shared/middlewares/rateLimiter.js';

const router = express.Router();
const { ingestController } = ingestContainer.controllers;

const ingestLimiter = rateLimiter({
  keyPrefix: 'ingest',
  windowSeconds: Math.max(1, Math.ceil(config.rateLimit.windowMs / 1000)),
  maxRequests: config.rateLimit.maxRequests,
});

router.post('/', validateApiKey, ingestLimiter, validateIngestHit, (req, res, next) =>
  ingestController.ingestHit(req, res, next)
);

export default router;
