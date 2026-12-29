import { Router } from 'express';
import { APPLICATION_ROLES } from '../../../shared/constants/roles.js';
import clientContainer from '../dependencies/client.dependencies.js';
import {
  createApiKeySchema,
  createClientSchema,
  createClientUserSchema,
  updateClientSchema,
} from '../validation/client.schema.js';
import authenticate from '../../../shared/middlewares/authenticate.js';
import authorize from '../../../shared/middlewares/authorize.js';
import validate from '../../../shared/middlewares/validate.js';

const router = Router();
const { clientController } = clientContainer.controllers;

// All client & API key routes require a valid JWT
router.use(authenticate);

// Tenant organization management
router.post(
  '/',
  authorize([APPLICATION_ROLES.SUPER_ADMIN]),
  validate(createClientSchema),
  (req, res, next) => clientController.createClient(req, res, next)
);

router.get('/', (req, res, next) => clientController.getClients(req, res, next));

router.get('/:clientId', (req, res, next) => clientController.getClientById(req, res, next));

router.patch(
  '/:clientId',
  authorize([APPLICATION_ROLES.SUPER_ADMIN, APPLICATION_ROLES.CLIENT_ADMIN]),
  validate(updateClientSchema),
  (req, res, next) => clientController.updateClient(req, res, next)
);

// Direct tenant user creation
router.post(
  '/:clientId/users',
  authorize([APPLICATION_ROLES.SUPER_ADMIN, APPLICATION_ROLES.CLIENT_ADMIN]),
  validate(createClientUserSchema),
  (req, res, next) => clientController.createClientUser(req, res, next)
);

// API key lifecycle management
router.post(
  '/:clientId/keys',
  authorize([APPLICATION_ROLES.SUPER_ADMIN, APPLICATION_ROLES.CLIENT_ADMIN]),
  validate(createApiKeySchema),
  (req, res, next) => clientController.createApiKey(req, res, next)
);

router.get('/:clientId/keys', (req, res, next) =>
  clientController.getClientApiKeys(req, res, next)
);

router.delete(
  '/:clientId/keys/:keyId',
  authorize([APPLICATION_ROLES.SUPER_ADMIN, APPLICATION_ROLES.CLIENT_ADMIN]),
  (req, res, next) => clientController.revokeApiKey(req, res, next)
);

export default router;
