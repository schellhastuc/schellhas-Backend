import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export const AUTH_COOKIE = 'schellhas_session';

export const cookieOptions = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.isProd ? 'none' : 'lax',
  maxAge: 1000 * 60 * 60 * 24 * 7, // 7 días
  path: '/',
};

export function signSession(admin) {
  return jwt.sign({ sub: admin.id, username: admin.username }, env.jwtSecret, { expiresIn: '7d' });
}

export function requireAuth(req, _res, next) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) return next(new HttpError(401, 'Iniciá sesión para continuar'));
  try {
    req.admin = jwt.verify(token, env.jwtSecret);
    return next();
  } catch {
    return next(new HttpError(401, 'La sesión venció. Volvé a iniciar sesión'));
  }
}
