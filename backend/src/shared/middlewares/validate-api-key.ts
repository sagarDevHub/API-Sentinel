import { NextFunction, raw, Request, Response } from 'express';
import ResponseFormatter from '../utils/ResponseFormatter.js';
import logger from '../config/logger.js';
import clientContainer from '../../services/client/dependencies/client.dependencies.js';

const API_KEY_PREFIX = 'apim_';

function normalizeIp(rawIp: string | undefined): string {
  if (!rawIp) return '';
  return rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;

  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = value * 256 + octet;
  }

  return value >>> 0;
}

function isIpAllowed(clientIp: string, allowedIPs: string[]): boolean {
  if (allowedIPs.length === 0 || allowedIPs.includes('0.0.0.0/0')) {
    return true;
  }

  const ip = normalizeIp(clientIp);
  if (ip === '::1') {
    return allowedIPs.includes('::1') || allowedIPs.includes('127.0.0.1');
  }

  const ipInt = ipv4ToInt(ip);

  return allowedIPs.some(rule => {
    if (rule === ip) return true;
    if (!rule.includes('/') || ipInt === null) return false;

    const [base, prefixStr] = rule.split('/');
    const prefix = Number(prefixStr);
    const baseInt = ipv4ToInt(base ?? '');
    if (baseInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
      return false;
    }

    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return (ipInt & mask) === (baseInt & mask);
  });
}

function isOriginAllowed(origin: string | undefined, allowedOrigins: string[]): boolean {
  if (allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
    return true;
  }
  if (!origin) {
    return false;
  }

  const normalized = origin.trim().replace(/\/+$/, '');
  return allowedOrigins.some(rule => rule.trim().replace(/\/+$/, '') === normalized);
}

export const validateApiKey = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rawKey = req.headers['x-api-key'];
    if (typeof rawKey !== 'string' || !rawKey.trim()) {
      logger.warn('[validateApiKey] Request without API key', {
        path: req.path,
        ip: req.ip,
      });
      res.status(401).json(ResponseFormatter.error('API key is required', 401));
      return;
    }

    const apiKey = rawKey.trim();

    if (!apiKey.startsWith(API_KEY_PREFIX)) {
      logger.warn('[validateApiKey] Malformed API key format', {
        path: req.path,
        ip: req.ip,
      });
      res.status(401).json(ResponseFormatter.error('Invalid API key', 401));
      return;
    }

    const result = await clientContainer.services.clientService.getClientByApiKey(apiKey);
    if (!result) {
      logger.warn('[validateApiKey] Invalid or expired API key', {
        path: req.path,
        ip: req.ip,
        keyPrefix: `${apiKey.slice(0, 9)}...`,
      });
      res.status(401).json(ResponseFormatter.error('Invalid or expired API key', 401));
      return;
    }

    const { client, apiKey: apiKeyObj } = result;
    if (!client.isActive) {
      logger.warn('[validateApiKey] Inactive client attempted API access', {
        path: req.path,
        ip: req.ip,
        clientId: client._id,
      });
      res.status(403).json(ResponseFormatter.error('Client account is inactive', 403));
      return;
    }

    if (!apiKeyObj.permissions.canIngest) {
      logger.warn('[validateApiKey] API key missing ingest permission', {
        path: req.path,
        ip: req.ip,
        keyId: apiKeyObj.keyId,
      });
      res
        .status(403)
        .json(ResponseFormatter.error('API key does not have ingest permissions', 403));
      return;
    }

    if (!isIpAllowed(req.ip ?? '', apiKeyObj.security.allowedIPs)) {
      logger.warn('[validateApiKey] Request IP blocked by allowlist', {
        path: req.path,
        ip: req.ip,
        keyId: apiKeyObj.keyId,
      });
      res.status(403).json(ResponseFormatter.error('IP address is not allowed', 403));
      return;
    }

    const originHeader = req.headers.origin;
    const origin = typeof originHeader === 'string' ? originHeader : undefined;
    if (!isOriginAllowed(origin, apiKeyObj.security.allowedOrigins)) {
      logger.warn('[validateApiKey] Request origin blocked by allowlist', {
        path: req.path,
        origin,
        keyId: apiKeyObj.keyId,
      });
      res.status(403).json(ResponseFormatter.error('Origin is not allowed', 403));
      return;
    }

    req.client = client;
    req.apiKey = apiKeyObj;

    logger.debug('[validateApiKey] API key validated', {
      clientId: client._id,
      keyId: apiKeyObj.keyId,
    });

    next();
  } catch (error) {
    logger.error('[validateApiKey] Unexpected error validating API key', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json(ResponseFormatter.error('Internal server error', 500));
  }
};

export default validateApiKey;
