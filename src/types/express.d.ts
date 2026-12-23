import { UserRole } from '../shared/models/User.ts';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  username: string;
  role: UserRole;
  clientId?: string | null;
}

export interface ValidatedClientContext {
  _id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

export interface ValidatedApiKeyContext {
  _id: string;
  keyId: string;
  clientId: string;
  environment: string;
  isActive: boolean;
  expiresAt: string | null;
  permissions: {
    canIngest: boolean;
    canReadAnalytics: boolean;
    allowedServices: string[];
  };
  security: {
    allowedIPs: string[];
    allowedOrigins: string[];
  };
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      client?: ValidatedClientContext;
      apiKey?: ValidatedApiKeyContext;
    }
  }
}
