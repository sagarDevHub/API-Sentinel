import type { NextFunction, Request, Response } from 'express';
import AppError from '../../../shared/utils/AppError.js';
import ResponseFormatter from '../../../shared/utils/ResponseFormatter.js';
import type { AuthenticatedUser } from '../../../types/express.js';
import type { ClientQueryOptions } from '../repository/base-client.repository.js';
import type { ClientService } from '../service/client.service.js';

export class ClientController {
  private readonly clientService: ClientService;

  constructor(clientService: ClientService) {
    if (!clientService) {
      throw new Error('ClientService is required');
    }

    this.clientService = clientService;
  }

  private getAuthenticatedUser(req: Request): AuthenticatedUser {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    return req.user;
  }

  private getRequiredParam(req: Request, name: string): string {
    const value = req.params[name];
    if (typeof value !== 'string' || !value) {
      throw new AppError(`Missing route parameter: ${name}`, 400);
    }

    return value;
  }

  async createClient(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const client = await this.clientService.createClient(req.body, user);

      res.status(201).json(ResponseFormatter.success(client, 'Client created successfully', 201));
    } catch (error) {
      next(error);
    }
  }

  async getClients(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);

      const options: ClientQueryOptions = {};
      if (typeof req.query.limit === 'string') {
        const parsedLimit = Number.parseInt(req.query.limit, 10);
        if (!Number.isNaN(parsedLimit) && parsedLimit > 0) {
          options.limit = Math.min(parsedLimit, 100);
        }
      }
      if (typeof req.query.skip === 'string') {
        const parsedSkip = Number.parseInt(req.query.skip, 10);
        if (!Number.isNaN(parsedSkip) && parsedSkip >= 0) {
          options.skip = parsedSkip;
        }
      }

      const result = await this.clientService.getClients(user, options);

      res.status(200).json(ResponseFormatter.success(result, 'Clients fetched successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async getClientById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const clientId = this.getRequiredParam(req, 'clientId');

      const client = await this.clientService.getClientById(clientId, user);

      res.status(200).json(ResponseFormatter.success(client, 'Client fetched successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async updateClient(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const clientId = this.getRequiredParam(req, 'clientId');

      const client = await this.clientService.updateClient(clientId, req.body, user);

      res.status(200).json(ResponseFormatter.success(client, 'Client updated successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async createClientUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const clientId = this.getRequiredParam(req, 'clientId');

      const createdUser = await this.clientService.createClientUser(clientId, req.body, user);

      res
        .status(201)
        .json(ResponseFormatter.success(createdUser, 'Client user created successfully', 201));
    } catch (error) {
      next(error);
    }
  }

  async createApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const clientId = this.getRequiredParam(req, 'clientId');

      const result = await this.clientService.createApiKey(clientId, req.body, user);

      res.status(201).json(ResponseFormatter.success(result, 'API key created successfully', 201));
    } catch (error) {
      next(error);
    }
  }

  async getClientApiKeys(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const clientId = this.getRequiredParam(req, 'clientId');

      const apiKeys = await this.clientService.getClientApiKeys(clientId, user);

      res
        .status(200)
        .json(ResponseFormatter.success(apiKeys, 'API keys fetched successfully', 200));
    } catch (error) {
      next(error);
    }
  }

  async revokeApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = this.getAuthenticatedUser(req);
      const clientId = this.getRequiredParam(req, 'clientId');
      const keyId = this.getRequiredParam(req, 'keyId');

      const revokedKey = await this.clientService.revokeApiKey(clientId, keyId, user);

      res
        .status(200)
        .json(ResponseFormatter.success(revokedKey, 'API key revoked successfully', 200));
    } catch (error) {
      next(error);
    }
  }
}
