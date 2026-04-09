import { AppError } from './errorHandler.js';
import { AuthService } from '../services/authService.js';

const authService = new AuthService();

export const requireAuth = (req, res, next) => {
  try {
    const authorization = req.headers.authorization || '';
    const [scheme, token] = authorization.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new AppError('No autenticado', 401);
    }

    req.user = authService.verifyToken(token);
    next();
  } catch (error) {
    next(error);
  }
};

export const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    next(new AppError('No autenticado', 401));
    return;
  }

  if (!allowedRoles.includes(req.user.role)) {
    next(new AppError('No autorizado', 403));
    return;
  }

  next();
};
