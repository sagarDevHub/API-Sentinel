import type { Request, Response, NextFunction } from 'express';
import { RepositoryLogger } from '../../processor/repository/base.repository.js';
import { AnalyticsService } from '../service/analytics.service.js';
import defaultLogger from '../../../shared/config/logger.js';
import {
  dashboardQuerySchema,
  parseQuery,
  statsQuerySchema,
  timeSeriesQuerySchema,
  topEndpointsQuerySchema,
} from '../validation/analytics.schema.js';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';
import AppError from '../../../shared/utils/AppError.js';

export interface AuthServiceContract {
  getProfile(userId: string): Promise<{
    role?: string;
    isActive?: boolean;
    permissions?: { canViewAnalytics?: boolean };
  } | null>;
}

export interface ClientRepositoryContract {
  findById(clientId: string): Promise<unknown | null>;
}

export interface AnalyticsControllerDeps {
  analyticsService: AnalyticsService;
  authService: AuthServiceContract;
  clientRepository: ClientRepositoryContract;
  logger?: RepositoryLogger;
}

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export class AnalyticsController {
  private readonly analyticsService: AnalyticsService;
  private readonly authService: AuthServiceContract;
  private readonly logger: RepositoryLogger;
  private readonly clientRepository: ClientRepositoryContract;

  constructor({
    analyticsService,
    authService,
    clientRepository,
    logger = defaultLogger,
  }: AnalyticsControllerDeps) {
    if (!analyticsService || !authService || !clientRepository) {
      throw new Error(
        'AnalyticsController requires analyticsService, authService, and clientRepository'
      );
    }

    this.analyticsService = analyticsService;
    this.authService = authService;
    this.clientRepository = clientRepository;
    this.logger = logger;
  }

  public async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = parseQuery(statsQuerySchema, req.query);
      const finalClientId = await this.authorizeAndResolveClient(req, query.clientId);

      const stats = await this.analyticsService.getOverallStats(finalClientId, {
        startTime: query.startTime,
        endTime: query.endTime,
      });

      res
        .status(200)
        .json(ResponseFormatter.success(stats, 'Statistics retrieved successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  public async getTopEndpoints(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = parseQuery(topEndpointsQuerySchema, req.query);
      const finalClientId = await this.authorizeAndResolveClient(req, query.clientId);

      const endpoints = await this.analyticsService.getTopEndpoints(finalClientId, {
        limit: query.limit,
        startTime: query.startTime,
        endTime: query.endTime,
      });

      res
        .status(200)
        .json(ResponseFormatter.success(endpoints, 'Top endpoints retrieved successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  public async getTimeSeries(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = parseQuery(timeSeriesQuerySchema, req.query);
      const finalClientId = await this.authorizeAndResolveClient(req, query.clientId);

      const series = await this.analyticsService.getTimeSeries(finalClientId, {
        serviceName: query.serviceName,
        endpoint: query.endpoint,
        startTime: query.startTime,
        endTime: query.endTime,
        limit: query.limit,
      });

      res
        .status(200)
        .json(ResponseFormatter.success(series, 'Time series retrieved successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  public async getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = parseQuery(dashboardQuerySchema, req.query);
      const finalClientId = await this.authorizeAndResolveClient(req, query.clientId);

      const [statsRes, topRes, seriesRes] = await Promise.allSettled([
        this.analyticsService.getOverallStats(finalClientId, {
          startTime: query.startTime,
          endTime: query.endTime,
        }),
        this.analyticsService.getTopEndpoints(finalClientId, {
          limit: query.topLimit,
          startTime: query.startTime,
          endTime: query.endTime,
        }),
        this.analyticsService.getTimeSeries(finalClientId, {
          startTime: query.startTime,
          endTime: query.endTime,
          limit: query.seriesLimit,
        }),
      ]);

      const settled = [
        { key: 'stats', result: statsRes },
        { key: 'topEndpoints', result: topRes },
        { key: 'recentActivity', result: seriesRes },
      ];

      const failedSections: string[] = [];
      for (const item of settled) {
        if (item.result.status === 'rejected') {
          failedSections.push(item.key);
          this.logger.error(`[AnalyticsController] Dashboard section failed: ${item.key}`, {
            clientId: finalClientId,
            error:
              item.result.reason instanceof Error
                ? item.result.reason.message
                : String(item.result.reason),
          });
        }
      }

      if (failedSections.length === settled.length) {
        throw new AppError('Analytics data temporarily unavailable', 503);
      }
      const dashboard = {
        stats: statsRes.status === 'fulfilled' ? statsRes.value : null,
        topEndpoints: topRes.status === 'fulfilled' ? topRes.value : null,
        recentActivity: seriesRes.status === 'fulfilled' ? seriesRes.value : null,
        ...(failedSections.length > 0 && { partial: true, failedSections }),
      };

      res
        .status(200)
        .json(ResponseFormatter.success(dashboard, 'Dashboard data retrieved successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  private async authorizeAndResolveClient(
    req: Request,
    queryClientId?: string
  ): Promise<string | null> {
    const isSuperAdmin = await this.ensureCanViewAnalytics(req);
    return this.resolveFinalClientId(req, isSuperAdmin, queryClientId);
  }

  private async ensureCanViewAnalytics(req: Request): Promise<boolean> {
    const userId = req.user?.userId;
    if (!userId) {
      throw new AppError('Authentication required', 401);
    }

    const profile = await this.authService.getProfile(userId);
    if (!profile) {
      throw new AppError('User not found', 404);
    }

    if (profile.isActive === false) {
      throw new AppError('Account is deactivated', 403);
    }

    if (profile.role === 'super_admin') {
      return true;
    }

    const hasPermission =
      profile.permissions !== undefined
        ? Boolean(profile.permissions?.canViewAnalytics)
        : profile.role === 'client_admin' || profile.role === 'client_viewer';

    if (!hasPermission) {
      throw new AppError('Insufficient permissions to view analytics', 403);
    }
    return false;
  }

  private async resolveFinalClientId(
    req: Request,
    isSuperAdmin: boolean,
    queryClientId?: string
  ): Promise<string | null> {
    if (isSuperAdmin) {
      if (!queryClientId) {
        return null;
      }

      const client = await this.clientRepository.findById(queryClientId);
      if (!client) {
        throw new AppError('Client not found', 404);
      }
      return queryClientId;
    }

    const userClientId = req.user?.clientId;
    if (!userClientId) {
      throw new AppError('Access denied - no client association', 403);
    }

    if (!OBJECT_ID_REGEX.test(userClientId)) {
      throw new AppError('Invalid client association', 400);
    }

    const client = await this.clientRepository.findById(userClientId);
    if (!client) {
      throw new AppError('Client not found', 404);
    }

    return userClientId;
  }
}
