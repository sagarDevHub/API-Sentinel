import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import {
  EndpointMetricRow,
  EndpointMetricsInput,
  IMetricsRepository,
  MetricsFilter,
  OverallStatsRow,
  RepositoryLogger,
  TopEndpointRow,
} from './base.repository.js';
import { formatErrorMessage } from '../../../shared/resilience/retry-strategy.js';

const MAX_LIMIT = 1000;
const STATEMENT_TIMEOUT_MS = 30_000;

export interface PostgresPoolProvider {
  getPool(): Pool;
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
}

export interface MetricsRepositoryDependencies {
  postgres: PostgresPoolProvider;
  logger: RepositoryLogger;
}

const UPSERT_ENDPOINT_METRICS_SQL = `
  INSERT INTO endpoint_metrics (
    client_id, service_name, endpoint, method, total_hits, error_hits,
    avg_latency, min_latency, max_latency, time_bucket
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
  ON CONFLICT (client_id, service_name, endpoint, method, time_bucket)
  DO UPDATE SET
    total_hits = endpoint_metrics.total_hits + EXCLUDED.total_hits,
    error_hits = endpoint_metrics.error_hits + EXCLUDED.error_hits,
    avg_latency = (
      (endpoint_metrics.avg_latency * endpoint_metrics.total_hits)
      + (EXCLUDED.avg_latency * EXCLUDED.total_hits)
    ) / NULLIF(endpoint_metrics.total_hits + EXCLUDED.total_hits, 0),
    min_latency = LEAST(endpoint_metrics.min_latency, EXCLUDED.min_latency),
    max_latency = GREATEST(endpoint_metrics.max_latency, EXCLUDED.max_latency),
    updated_at = CURRENT_TIMESTAMP
`;

interface RawEndpointMetricRow {
  service_name: string;
  endpoint: string;
  method: string;
  total_hits: string | number;
  error_hits: string | number;
  avg_latency: string | number | null;
  min_latency: string | number | null;
  max_latency: string | number | null;
  time_bucket: Date;
}

interface RawTopEndpointRow {
  service_name: string;
  endpoint: string;
  method: string;
  total_hits: string | number;
  avg_latency: string | number | null;
  error_hits: string | number;
}

interface RawOverallStatsRow {
  total_hits: string | number | null;
  error_hits: string | number | null;
  avg_latency: string | number | null;
  unique_services: string | number | null;
  unique_endpoints: string | number | null;
}

export class MetricsRepository implements IMetricsRepository {
  private readonly postgres: PostgresPoolProvider;
  private readonly logger: RepositoryLogger;

  constructor({ postgres, logger }: MetricsRepositoryDependencies) {
    if (!postgres) {
      throw new Error('MetricsRepository requires a postgres connection provider');
    }
    this.postgres = postgres;
    this.logger = logger;
  }

  private buildUpsertParams(metricsData: EndpointMetricsInput): unknown[] {
    return [
      metricsData.clientId,
      metricsData.serviceName,
      metricsData.endpoint,
      metricsData.method,
      metricsData.totalHits,
      metricsData.errorHits,
      metricsData.avgLatency,
      metricsData.minLatency,
      metricsData.maxLatency,
      metricsData.timeBucket,
    ];
  }

  async recordHitMetricsIdempotent(
    eventId: string,
    metricsData: EndpointMetricsInput
  ): Promise<boolean> {
    const pool = this.postgres.getPool();
    const client: PoolClient = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}'`);

      const dedupResult = await client.query<{ event_id: string }>(
        `INSERT INTO processed_events (event_id)
         VALUES ($1)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING event_id`,
        [eventId]
      );

      if (dedupResult.rowCount === 0) {
        await client.query('COMMIT');
        this.logger.warn('[MetricsRepository] Duplicate eventId in PostgreSQL, skipping upsert', {
          eventId,
        });
        return false;
      }

      await client.query(UPSERT_ENDPOINT_METRICS_SQL, this.buildUpsertParams(metricsData));
      await client.query('COMMIT');

      this.logger.debug('[MetricsRepository] Endpoint metrics upserted', {
        eventId,
        clientId: metricsData.clientId,
        serviceName: metricsData.serviceName,
        endpoint: metricsData.endpoint,
      });

      return true;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      this.logger.error('[MetricsRepository] Failed idempotent metrics upsert', {
        eventId,
        error: formatErrorMessage(error),
      });
      throw error;
    } finally {
      client.release();
    }
  }

  async upsertEndpointMetrics(metricsData: EndpointMetricsInput): Promise<void> {
    try {
      await this.postgres.query(UPSERT_ENDPOINT_METRICS_SQL, this.buildUpsertParams(metricsData));
    } catch (error) {
      this.logger.error('[MetricsRepository] Error upserting endpoint metrics', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async getMetrics(filter: MetricsFilter = {}): Promise<EndpointMetricRow[]> {
    try {
      const {
        clientId,
        serviceName,
        endpoint,
        startTime,
        endTime,
        limit = 100,
        offset = 0,
      } = filter;

      const safeLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
      const safeOffset = Math.max(0, offset);

      let query = `
        SELECT
          service_name,
          endpoint,
          method,
          SUM(total_hits) AS total_hits,
          SUM(error_hits) AS error_hits,
          SUM(avg_latency * total_hits) / NULLIF(SUM(total_hits), 0) AS avg_latency,
          MIN(min_latency) AS min_latency,
          MAX(max_latency) AS max_latency,
          time_bucket
        FROM endpoint_metrics
      `;

      const params: unknown[] = [];
      const whereConditions: string[] = [];
      let paramIndex = 1;

      if (clientId != null) {
        whereConditions.push(`client_id = $${paramIndex++}`);
        params.push(clientId);
      }

      if (serviceName) {
        whereConditions.push(`service_name = $${paramIndex++}`);
        params.push(serviceName);
      }

      if (endpoint) {
        whereConditions.push(`endpoint = $${paramIndex++}`);
        params.push(endpoint);
      }

      if (startTime) {
        whereConditions.push(`time_bucket >= $${paramIndex++}`);
        params.push(startTime);
      }

      if (endTime) {
        whereConditions.push(`time_bucket <= $${paramIndex++}`);
        params.push(endTime);
      }

      if (whereConditions.length > 0) {
        query += ` WHERE ${whereConditions.join(' AND ')}`;
      }

      query += `
        GROUP BY service_name, endpoint, method, time_bucket
        ORDER BY time_bucket DESC
        LIMIT $${paramIndex++}
        OFFSET $${paramIndex}
      `;

      params.push(safeLimit, safeOffset);

      const result = await this.postgres.query<RawEndpointMetricRow>(query, params);
      return result.rows.map(row => ({
        service_name: row.service_name,
        endpoint: row.endpoint,
        method: row.method,
        total_hits: Number(row.total_hits ?? 0),
        error_hits: Number(row.error_hits ?? 0),
        avg_latency: Number(row.avg_latency ?? 0),
        min_latency: Number(row.min_latency ?? 0),
        max_latency: Number(row.max_latency ?? 0),
        time_bucket: row.time_bucket,
      }));
    } catch (error) {
      this.logger.error('[MetricsRepository] Error getting endpoint metrics', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async getTopEndpoints(
    clientId: string | null = null,
    limit = 10,
    startTime: Date | null = null,
    endTime: Date | null = null
  ): Promise<TopEndpointRow[]> {
    try {
      const safeLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
      let query = `
        SELECT
          service_name,
          endpoint,
          method,
          SUM(total_hits) AS total_hits,
          SUM(avg_latency * total_hits) / NULLIF(SUM(total_hits), 0) AS avg_latency,
          SUM(error_hits) AS error_hits
        FROM endpoint_metrics
      `;

      const params: unknown[] = [];
      const whereConditions: string[] = [];
      let paramIndex = 1;

      if (clientId != null) {
        whereConditions.push(`client_id = $${paramIndex++}`);
        params.push(clientId);
      }

      if (startTime) {
        whereConditions.push(`time_bucket >= $${paramIndex++}`);
        params.push(startTime);
      }

      if (endTime) {
        whereConditions.push(`time_bucket <= $${paramIndex++}`);
        params.push(endTime);
      }

      if (whereConditions.length > 0) {
        query += ` WHERE ${whereConditions.join(' AND ')}`;
      }

      query += `
        GROUP BY service_name, endpoint, method
        ORDER BY total_hits DESC
        LIMIT $${paramIndex}
      `;
      params.push(safeLimit);

      const result = await this.postgres.query<RawTopEndpointRow>(query, params);
      return result.rows.map(row => ({
        service_name: row.service_name,
        endpoint: row.endpoint,
        method: row.method,
        total_hits: Number(row.total_hits ?? 0),
        avg_latency: Number(row.avg_latency ?? 0),
        error_hits: Number(row.error_hits ?? 0),
      }));
    } catch (error) {
      this.logger.error('[MetricsRepository] Error getting top endpoints', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async getOverallStats(
    clientId: string | null = null,
    startTime: Date | null = null,
    endTime: Date | null = null
  ): Promise<OverallStatsRow> {
    try {
      let query = `
        SELECT
          SUM(total_hits) AS total_hits,
          SUM(error_hits) AS error_hits,
          SUM(avg_latency * total_hits) / NULLIF(SUM(total_hits), 0) AS avg_latency,
          COUNT(DISTINCT service_name) AS unique_services,
          COUNT(DISTINCT endpoint) AS unique_endpoints
        FROM endpoint_metrics
      `;

      const params: unknown[] = [];
      const whereConditions: string[] = [];
      let paramIndex = 1;

      if (clientId != null) {
        whereConditions.push(`client_id = $${paramIndex++}`);
        params.push(clientId);
      }

      if (startTime) {
        whereConditions.push(`time_bucket >= $${paramIndex++}`);
        params.push(startTime);
      }

      if (endTime) {
        whereConditions.push(`time_bucket <= $${paramIndex++}`);
        params.push(endTime);
      }

      if (whereConditions.length > 0) {
        query += ` WHERE ${whereConditions.join(' AND ')}`;
      }

      const result = await this.postgres.query<RawOverallStatsRow>(query, params);
      const row = result.rows[0];

      return {
        total_hits: Number(row?.total_hits ?? 0),
        error_hits: Number(row?.error_hits ?? 0),
        avg_latency: Number(row?.avg_latency ?? 0),
        unique_services: Number(row?.unique_services ?? 0),
        unique_endpoints: Number(row?.unique_endpoints ?? 0),
      };
    } catch (error) {
      this.logger.error('[MetricsRepository] Error getting overall stats', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }

  async cleanupProcessedEvents(beforeDate: Date): Promise<number> {
    try {
      const result = await this.postgres.query(
        'DELETE FROM processed_events WHERE processed_at < $1',
        [beforeDate]
      );
      return result.rowCount ?? 0;
    } catch (error) {
      this.logger.error('[MetricsRepository] Error cleaning up processed_events', {
        error: formatErrorMessage(error),
      });
      throw error;
    }
  }
}
