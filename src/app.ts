import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import './services/auth/docs/auth.docs.js';
import './services/client/docs/client.docs.js';
import './services/ingest/docs/ingest.docs.js';
import './services/analytics/docs/analytics.doc.js';
import authRoutes from './services/auth/routes/auth.route.js';
import clientRoutes from './services/client/routes/client.route.js';
import ingestRoutes from './services/ingest/routes/ingest.route.js';
import analyticsRoutes from './services/analytics/routes/analytics.route.js';
import logger from './shared/config/logger.js';
import rabbitmq from './shared/config/rabbitmq.js';
import { generateOpenApiSpec } from './shared/docs/openapi.js';
import eventProducer from './shared/events/producer/event-producer.js';
import errorHandler from './shared/middlewares/ErrorHandler.js';
import ResponseFormatter from './shared/utils/ResponseFormatter.js';
import config from './shared/config/index.js';

const app: Express = express();

// Trust the first reverse proxy hop (e.g., Render / Nginx) for accurate req.ip
app.set('trust proxy', 1);

// Security & body-parsing middlewares
app.use(helmet());
app.use(
  cors({
    origin: config.cors.allowedOrigins.length > 0 ? config.cors.allowedOrigins : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Request logger
app.use((req: Request, _res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    next();
    return;
  }

  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  next();
});

// Liveness probe (keeps container alive during brief downstream blips)
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json(
    ResponseFormatter.success(
      {
        status: 'Healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      },
      'Service is healthy'
    )
  );
});

// Readiness probe (exposes RabbitMQ & producer circuit-breaker state)
app.get('/ready', (_req: Request, res: Response) => {
  const rabbitmqStatus = rabbitmq.getStatus();
  const producer = eventProducer.getStats();
  const isReady = rabbitmqStatus === 'connected';

  const payload = {
    status: isReady ? 'Ready' : 'Degraded',
    timestamp: new Date().toISOString(),
    dependencies: {
      rabbitmq: rabbitmqStatus,
    },
    producer,
  };

  if (!isReady) {
    res.status(503).json(ResponseFormatter.error('Service is not ready', 503, payload));
    return;
  }

  res.status(200).json(ResponseFormatter.success(payload, 'Service is ready'));
});

// Root service info
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json(
    ResponseFormatter.success(
      {
        service: 'API Hit Monitoring System',
        version: '1.0.0',
        endpoints: {
          health: '/health',
          ready: '/ready',
          docs: '/api/docs',
          auth: '/api/auth',
          clients: '/api/clients',
          ingest: '/api/hit',
          analytics: '/api/analytics',
        },
      },
      'API Hit Monitoring Service'
    )
  );
});

// Interactive OpenAPI / Swagger UI documentation
const openApiSpec = generateOpenApiSpec();
app.get('/api/docs.json', (_req: Request, res: Response) => {
  res.status(200).json(openApiSpec);
});
app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'API-Monitor Documentation',
  })
);

// Domain routes
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/hit', ingestRoutes);
app.use('/api/analytics', analyticsRoutes);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json(ResponseFormatter.error('Endpoint not found :(', 404));
});

// Global error handler
app.use(errorHandler);

export default app;
