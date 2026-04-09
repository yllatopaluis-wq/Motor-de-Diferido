import crypto from 'crypto';
import { AppError } from '../middlewares/errorHandler.js';
import { env } from '../config/env.js';

const base64UrlEncode = (value) =>
  Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const base64UrlDecode = (value) => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, 'base64').toString('utf8');
};

const sign = (value) =>
  crypto.createHmac('sha256', env.AUTH_SECRET).update(value).digest('base64url');

const parseUsers = () => {
  try {
    const parsed = JSON.parse(env.AUTH_USERS_JSON);

    if (!Array.isArray(parsed)) {
      throw new Error('AUTH_USERS_JSON must be an array');
    }

    return parsed;
  } catch (error) {
    throw new Error(`Invalid AUTH_USERS_JSON: ${error.message}`);
  }
};

const users = parseUsers();

export class AuthService {
  login(username, password) {
    const user = users.find(
      (item) => item.username === username && item.password === password
    );

    if (!user) {
      throw new AppError('Credenciales invalidas', 401);
    }

    const expiresAt = Math.floor(Date.now() / 1000) + env.AUTH_TOKEN_TTL_MINUTES * 60;
    const payload = {
      sub: user.username,
      role: user.role,
      nombre: user.nombre,
      exp: expiresAt
    };

    const encodedPayload = base64UrlEncode(JSON.stringify(payload));
    const signature = sign(encodedPayload);

    return {
      token: `${encodedPayload}.${signature}`,
      user: {
        username: user.username,
        role: user.role,
        nombre: user.nombre
      }
    };
  }

  verifyToken(token) {
    if (!token) {
      throw new AppError('Token requerido', 401);
    }

    const [encodedPayload, signature] = token.split('.');

    if (!encodedPayload || !signature) {
      throw new AppError('Token invalido', 401);
    }

    const expectedSignature = sign(encodedPayload);

    if (signature !== expectedSignature) {
      throw new AppError('Token invalido', 401);
    }

    const payload = JSON.parse(base64UrlDecode(encodedPayload));

    if (payload.exp < Math.floor(Date.now() / 1000)) {
      throw new AppError('Token expirado', 401);
    }

    return payload;
  }
}
