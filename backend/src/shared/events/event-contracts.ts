export const EVENT_TYPES = {
  API_HIT: 'API_HIT',
} as const;

export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export interface ApiHitEventData {
  eventId: string;
  clientId: string;
  apiKeyId?: string;
  serviceName: string;
  endpoint: string;
  method: string;
  statusCode: number;
  latencyMs: number;
  timestamp: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

export interface EventEnvelope<T = ApiHitEventData> {
  type: EventType;
  data: T;
  publishedAt: string;
  attempt: number;
}
