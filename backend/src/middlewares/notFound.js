import { AppError } from './errorHandler.js';

export const notFoundHandler = (req, res, next) => {
  next(new AppError('Resource not found', 404));
};
