import express, { type Router } from 'express';
import dependencies from '../dependencies/auth.dependecies.js';
import requestLogger from '../../../shared/middlewares/requestLogger.js';
import validate from '../../../shared/middlewares/validate.js';
import {
  loginSchema,
  onboardSuperAdminSchema,
  registrationSchema,
} from '../validation/auth.schema.js';
import authenticate from '../../../shared/middlewares/authenticate.js';
import authorize from '../../../shared/middlewares/authorize.js';
import { APPLICATION_ROLES } from '../../../shared/constants/roles.js';

const router: Router = express.Router();
const { authController } = dependencies.controller;

router.post(
  '/onboard-super-admin',
  requestLogger,
  validate(onboardSuperAdminSchema),
  (req, res, next) => authController.onboardSuperAdmin(req, res, next)
);

router.post(
  '/register',
  requestLogger,
  authenticate,
  authorize([APPLICATION_ROLES.SUPER_ADMIN]),
  validate(registrationSchema),
  (req, res, next) => authController.register(req, res, next)
);

router.post('/login', requestLogger, validate(loginSchema), (req, res, next) =>
  authController.login(req, res, next)
);

router.get('/profile', requestLogger, authenticate, (req, res, next) =>
  authController.getProfile(req, res, next)
);

router.post('/logout', requestLogger, (req, res, next) => authController.logout(req, res, next));

export default router;
