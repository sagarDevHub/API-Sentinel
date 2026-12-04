import {
  extendZodWithOpenApi,
  OpenApiGeneratorV3,
  OpenAPIRegistry,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

// Registers the "Authorize" button in Swagger UI for JWT Bearer testing
registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'Paste the JWT returned from /api/auth/login',
});

export const SuccessResponseSchema = registry.register(
  'SuccessResponse',
  z.object({
    success: z.boolean(),
    statusCode: z.number(),
    message: z.string(),
    data: z.unknown(),
    timestamp: z.string(),
  })
);

export const ErrorResponseSchema = registry.register(
  'ErrorResponse',
  z.object({
    success: z.boolean(),
    statusCode: z.number(),
    message: z.string(),
    errors: z.unknown().nullable().optional(),
    timestamp: z.string(),
  })
);

export function generateOpenApiSpec() {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: '3.0.0',
    info: {
      title: 'API-Monitor Service',
      version: '1.0.0',
      description:
        'Multi-tenant API hit monitoring, authentication, RBAC invite management, and telemetry ingestion API.',
    },
    servers: [
      {
        url: '/',
        description: 'Local Development Server',
      },
    ],
  });
}
