import {
  IMetricsRepository,
  RepositoryLogger,
} from '../../processor/repository/base.repository.js';
import defaultLogger from '../../../shared/config/logger.js';
import { resolveTimeRange } from '../validation/analytics.schema.js';

export interface TimeFilterInput {
  startTime?: Date;
  endTime?: Date;
}

export interface OverallStatsDto {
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

export interface TopEndpointDto {
  serviceName: string;
  endpoint: string;
  method: string;
  totalHits: number;
  errorHits: number;
  errorRate: number;
  avgLatency: number;
}

export interface TimeSeriesPointDto {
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

export interface TopEndpointsOptions extends TimeFilterInput {
  limit?: number;
}

export interface TimeSeriesFilters extends TimeFilterInput {
  serviceName?: string;
  endpoint?: string;
  limit?: number;
}

function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export class AnalyticsService {
  private readonly metricsRepository: IMetricsRepository;
  private readonly logger: RepositoryLogger;

  constructor(metricsRepository: IMetricsRepository, logger: RepositoryLogger = defaultLogger) {
    if (!metricsRepository) {
      throw new Error('AnalyticsService requires a metricsRepository');
    }
    this.metricsRepository = metricsRepository;
    this.logger = logger;
  }

  public async getOverallStats(
    clientId: string | null,
    filters: TimeFilterInput = {}
  ): Promise<OverallStatsDto> {
    try {
      const { startTime, endTime, bucketStartTime } = resolveTimeRange(
        filters.startTime,
        filters.endTime
      );

      const stats = await this.metricsRepository.getOverallStats(
        clientId,
        bucketStartTime,
        endTime
      );

      const totalHits = Number(stats.total_hits) || 0;
      const errorHits = Number(stats.error_hits) || 0;
      const errorRate = totalHits > 0 ? (errorHits / totalHits) * 100 : 0;

      return {
        totalHits,
        errorHits,
        successHits: Math.max(0, totalHits - errorHits),
        errorRate: roundTo(errorRate, 2),
        avgLatency: roundTo(Number(stats.avg_latency) || 0, 2),
        uniqueServices: Number(stats.unique_services) || 0,
        uniqueEndpoints: Number(stats.unique_endpoints) || 0,
        timeRange: {
          start: startTime.toISOString(),
          end: endTime.toISOString(),
        },
      };
    } catch (error) {
      this.logger.error('[AnalyticsService] Failed to get overall stats', {
        clientId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  public async getTopEndpoints(
    clientId: string | null,
    options: TopEndpointsOptions = {}
  ): Promise<TopEndpointDto[]> {
    try {
      const limit = options.limit ?? 10;
      const { bucketStartTime, endTime } = resolveTimeRange(options.startTime, options.endTime);

      const endpoints = await this.metricsRepository.getTopEndpoints(
        clientId,
        limit,
        bucketStartTime,
        endTime
      );

      return endpoints.map(row => {
        const totalHits = Number(row.total_hits) || 0;
        const errorHits = Number(row.error_hits) || 0;
        const errorRate = totalHits > 0 ? (errorHits / totalHits) * 100 : 0;

        return {
          serviceName: row.service_name,
          endpoint: row.endpoint,
          method: row.method,
          totalHits,
          errorHits,
          errorRate: roundTo(errorRate, 2),
          avgLatency: roundTo(Number(row.avg_latency) || 0, 2),
        };
      });
    } catch (error) {
      this.logger.error('[AnalyticsService] Failed to get top endpoints', {
        clientId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  public async getTimeSeries(
    clientId: string | null,
    filters: TimeSeriesFilters = {}
  ): Promise<TimeSeriesPointDto[]> {
    try {
      const { serviceName, endpoint, limit = 100 } = filters;
      const { bucketStartTime, endTime } = resolveTimeRange(filters.startTime, filters.endTime);

      const metrics = await this.metricsRepository.getMetrics({
        clientId,
        serviceName,
        endpoint,
        startTime: bucketStartTime,
        endTime,
        limit,
      });

      return metrics.map(row => {
        const totalHits = Number(row.total_hits) || 0;
        const errorHits = Number(row.error_hits) || 0;
        const errorRate = totalHits > 0 ? (errorHits / totalHits) * 100 : 0;

        return {
          serviceName: row.service_name,
          endpoint: row.endpoint,
          method: row.method,
          totalHits,
          errorHits,
          errorRate: roundTo(errorRate, 2),
          avgLatency: roundTo(Number(row.avg_latency) || 0, 2),
          minLatency: roundTo(Number(row.min_latency) || 0, 2),
          maxLatency: roundTo(Number(row.max_latency) || 0, 2),
          timeBucket:
            row.time_bucket instanceof Date
              ? row.time_bucket.toISOString()
              : new Date(row.time_bucket).toISOString(),
        };
      });
    } catch (error) {
      this.logger.error('[AnalyticsService] Failed to get time series', {
        clientId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
