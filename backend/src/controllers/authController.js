import { AuthService } from '../services/authService.js';

const authService = new AuthService();

export const login = async (req, res, next) => {
  try {
    const result = authService.login(req.body?.username, req.body?.password);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const me = async (req, res, next) => {
  try {
    res.json({
      user: req.user
    });
  } catch (error) {
    next(error);
  }
};
