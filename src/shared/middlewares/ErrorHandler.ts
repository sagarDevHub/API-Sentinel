import type { ErrorRequestHandler } from 'express';
import logger from '../config/logger.js';
import AppError from '../utils/AppError.js';
import ResponseFormatter from '../utils/ResponseFormatter.js';

interface ExtendedError extends Error {
  statusCode?: number;
  code?: number;
  errors?: Record<string, { message?: string }> | unknown;
}

const errorHandler: ErrorRequestHandler = (err: ExtendedError, req, res, _next) => {
  let statusCode = err instanceof AppError ? err.statusCode : err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors: unknown = err.errors ?? null;

  if (err.name === 'ValidationError' && err.errors && typeof err.errors === 'object') {
    statusCode = 400;
    message = 'Validation Error';
    errors = Object.values(err.errors as Record<string, { message?: string }>).map(
      e => e.message ?? 'Invalid value'
    );
  } else if (err.name === 'MongoServerError' && err.code === 11000) {
    statusCode = 409;
    message = 'Duplicate key error';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
  }

  logger.error('Error occurred:', {
    message: err.message,
    statusCode,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  res.status(statusCode).json(ResponseFormatter.error(message, statusCode, errors));
};

export default errorHandler;
