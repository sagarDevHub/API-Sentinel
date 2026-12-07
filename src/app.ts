import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import logger from './shared/config/logger.js';
import errorHandler from './shared/middlewares/ErrorHandler.js';
import ResponseFormatter from './shared/utils/ResponseFormatter.js';
import './services/auth/docs/auth.docs.js';
import './services/client/docs/client.docs.js';
import { generateOpenApiSpec } from './shared/docs/openapi.js';
import authRoutes from './services/auth/routes/auth.route.js';
import clientRoutes from './services/client/routes/client.route.js';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';

const app: Express = express();

// Security & body-parsing middlewares
app.use(helmet());
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Request logger
app.use((req: Request, _res: Response, next: NextFunction) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  next();
});

// Health check endpoint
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

// Root service info
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json(
    ResponseFormatter.success(
      {
        service: 'API Hit Monitoring System',
        version: '1.0.0',
        endpoints: {
          health: '/health',
          auth: '/api/auth',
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

// Future domain routes will mount here:
app.use('/api/auth', authRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json(ResponseFormatter.error('Endpoint not found :(', 404));
});

// Global error handler
app.use(errorHandler);

export default app;
