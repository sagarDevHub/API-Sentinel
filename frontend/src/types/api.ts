export type AppRole = 'super_admin' | 'client_admin' | 'client_viewer';
export type ApiKeyEnvironment = 'production' | 'staging' | 'development' | 'testing';

export interface ApiSuccessResponse<T> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: boolean;
  statusCode: number;
  message: string;
  errors?: unknown;
  timestamp: string;
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: AppRole;
  clientId: string | null;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface OnboardSuperAdminPayload {
  username: string;
  email: string;
  password: string;
}

export interface AcceptInvitePayload {
  token: string;
  username: string;
  password: string;
}

export interface CreateInvitePayload {
  email: string;
  role: AppRole;
  clientId?: string;
}

export interface RegisterUserPayload {
  username: string;
  email: string;
  password: string;
  role?: AppRole;
  clientId?: string;
}

export interface InviteItem {
  _id?: string;
  id?: string;
  email: string;
  role: AppRole;
  clientId?: string | null;
  token?: string;
  inviteUrl?: string;
  status?: string;
  expiresAt?: string;
  acceptedAt?: string | null;
  revokedAt?: string | null;
  createdAt?: string;
}

export interface ClientSettings {
  dataRetentionDays?: number;
  alertsEnabled?: boolean;
  timeZone?: string;
  allowedServices?: string[];
  allowedOrigins?: string[];
  rateLimitPerMinute?: number;
}

export interface ClientTenant {
  _id: string;
  id?: string;
  name: string;
  email?: string;
  slug?: string;
  description?: string;
  website?: string;
  isActive: boolean;
  settings?: ClientSettings;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateClientPayload {
  name: string;
  email: string;
  description?: string;
  website?: string;
  settings?: {
    dataRetentionDays?: number;
    alertsEnabled?: boolean;
    timeZone?: string;
  };
}

export interface UpdateClientPayload {
  name?: string;
  email?: string;
  description?: string;
  website?: string;
  isActive?: boolean;
  settings?: {
    dataRetentionDays?: number;
    alertsEnabled?: boolean;
    timeZone?: string;
  };
}

export interface CreateClientUserPayload {
  username: string;
  email: string;
  password: string;
  role?: 'client_admin' | 'client_viewer';
}

export interface ApiKeyPermissions {
  canIngest?: boolean;
  canReadAnalytics?: boolean;
  allowedServices?: string[];
}

export interface ApiKeySecurity {
  allowedIPs?: string[];
  allowedOrigins?: string[];
  rotationWarningDays?: number;
}

export interface ApiKeyMetadata {
  purpose?: string;
  tags?: string[];
}

export interface CreateApiKeyPayload {
  name: string;
  description?: string;
  environment?: ApiKeyEnvironment;
  permissions?: ApiKeyPermissions;
  security?: ApiKeySecurity;
  expiresAt?: string;
  metadata?: ApiKeyMetadata;
}

export interface ApiKeyItem {
  keyId: string;
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  environment: ApiKeyEnvironment;
  prefix?: string;
  isActive: boolean;
  status: 'active' | 'revoked' | 'expired';
  permissions: ApiKeyPermissions;
  security: ApiKeySecurity;
  metadata: ApiKeyMetadata;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt?: string;
}

export interface CreatedApiKeyResponse {
  rawKey: string | null;
  apiKey: ApiKeyItem | null;
}

export interface OverallStats {
  totalHits: number;
  errorHits: number;
  successHits: number;
  errorRate: number;
  avgLatency: number;
  uniqueServices: number;
  uniqueEndpoints: number;
  timeRange: {
    start: string;
    end: string;
  };
}

export interface TopEndpoint {
  serviceName: string;
  endpoint: string;
  method: string;
  totalHits: number;
  errorHits: number;
  errorRate: number;
  avgLatency: number;
}

export interface TimeSeriesPoint {
  serviceName: string;
  endpoint: string;
  method: string;
  totalHits: number;
  errorHits: number;
  errorRate: number;
  avgLatency: number;
  minLatency: number;
  maxLatency: number;
  timeBucket: string;
}

export interface DashboardSnapshot {
  stats: OverallStats | null;
  topEndpoints: TopEndpoint[] | null;
  timeSeries: TimeSeriesPoint[] | null;
  partial?: boolean;
  failedSections?: string[];
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ManagedUserItem {
  id: string;
  username: string;
  email: string;
  role: AppRole;
  clientId: string | null;
  isActive: boolean;
  createdAt?: string;
}

export interface IssuedResetLink {
  id: string;
  userId: string;
  username: string;
  email: string;
  token: string;
  resetUrl: string | null;
  expiresAt: string;
}

export interface PasswordResetTokenItem {
  id: string;
  userId: string;
  username: string;
  email: string;
  clientId: string | null;
  status: 'pending' | 'used' | 'revoked' | 'expired';
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}
