import { logger } from '../utils/logger.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export const errorHandler = (error, req, res, next) => {
  const isZodError = error?.name === 'ZodError';
  const isUniqueViolation = error?.code === '23505';
  const statusCode = isZodError ? 400 : isUniqueViolation ? 409 : error.statusCode || 500;
  const details = isZodError ? error.flatten?.() : error.details;
  const message = isUniqueViolation ? 'El registro ya existe' : error.message;

  logger.error('Unhandled application error', {
    method: req.method,
    path: req.originalUrl,
    statusCode,
    error: message,
    code: error?.code,
    details,
    stack: error?.stack
  });

  res.status(statusCode).json({
    message: message || 'Internal server error',
    details: details || undefined
  });
};
