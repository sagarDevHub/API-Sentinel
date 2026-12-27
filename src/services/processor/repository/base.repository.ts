import type { ApiHitDocument, HttpMethod, IApiHit } from '../../../shared/models/ApiHits.js';
import type { ValidatedApiHitEvent } from '../validation/event.schema.js';

export interface RepositoryLogger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export interface ApiHitFindOptions {
  limit?: number;
  skip?: number;
  sort?: Record<string, 1 | -1>;
}

export interface IApiHitRepository {
  /**
   * Saves a raw API hit to MongoDB.
   * Returns null if eventId already exists (idempotent duplicate).
   */
  save(eventData: ValidatedApiHitEvent): Promise<ApiHitDocument | null>;
  find(filter?: Record<string, unknown>, options?: ApiHitFindOptions): Promise<IApiHit[]>;
  count(filter?: Record<string, unknown>): Promise<number>;
  deleteOldHits(beforeDate: Date): Promise<number>;
}

export interface EndpointMetricsInput {
  clientId: string;
  serviceName: string;
  endpoint: string;
  method: HttpMethod;
  totalHits: number;
  errorHits: number;
  avgLatency: number;
  minLatency: number;
  maxLatency: number;
  timeBucket: Date;
}

export interface MetricsFilter {
  clientId?: string | null;
  serviceName?: string;
  endpoint?: string;
  startTime?: Date;
  endTime?: Date;
  limit?: number;
  offset?: number;
}

export interface EndpointMetricRow {
  service_name: string;
  endpoint: string;
  method: string;
  total_hits: number;
  error_hits: number;
  avg_latency: number;
  min_latency: number;
  max_latency: number;
  time_bucket: Date;
}

export interface TopEndpointRow {
  service_name: string;
  endpoint: string;
  method: string;
  total_hits: number;
  avg_latency: number;
  error_hits: number;
}

export interface OverallStatsRow {
  total_hits: number;
  error_hits: number;
  avg_latency: number;
  unique_services: number;
  unique_endpoints: number;
}

export interface IMetricsRepository {
  /**
   * Atomically records eventId in processed_events and upserts endpoint_metrics.
   * Returns false if eventId was already processed in PostgreSQL.
   */
  recordHitMetricsIdempotent(eventId: string, metricsData: EndpointMetricsInput): Promise<boolean>;
  upsertEndpointMetrics(metricsData: EndpointMetricsInput): Promise<void>;
  getMetrics(filter?: MetricsFilter): Promise<EndpointMetricRow[]>;
  getTopEndpoints(
    clientId?: string | null,
    limit?: number,
    startTime?: Date | null,
    endTime?: Date | null
  ): Promise<TopEndpointRow[]>;
  getOverallStats(
    clientId?: string | null,
    startTime?: Date | null,
    endTime?: Date | null
  ): Promise<OverallStatsRow>;
  cleanupProcessedEvents(beforeDate: Date): Promise<number>;
}
