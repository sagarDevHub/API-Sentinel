import { UserRole } from '../shared/models/User.ts';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  username: string;
  role: UserRole;
  clientId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
