import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { AUTH_COOKIE, cookieOptions, requireAuth, signSession } from '../../middlewares/auth.js';
import { HttpError } from '../../utils/httpError.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Ingresá el usuario'),
  password: z.string().min(1, 'Ingresá la contraseña'),
});

// Freno simple contra fuerza bruta: 10 intentos fallidos por IP cada 15 min.
const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now - entry.first > 15 * 60 * 1000) return false;
  return entry.count >= 10;
}
function registerFail(ip) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || now - entry.first > 15 * 60 * 1000) attempts.set(ip, { first: now, count: 1 });
  else entry.count += 1;
}

router.post('/login', validate(loginSchema), async (req, res) => {
  if (tooManyAttempts(req.ip)) throw new HttpError(429, 'Demasiados intentos. Probá de nuevo en unos minutos');
  const { username, password } = req.body;
  const admin = await prisma.admin.findUnique({ where: { username } });
  const ok = admin && (await bcrypt.compare(password, admin.passwordHash));
  if (!ok) {
    registerFail(req.ip);
    throw new HttpError(401, 'Usuario o contraseña incorrectos');
  }
  attempts.delete(req.ip);
  res.cookie(AUTH_COOKIE, signSession(admin), cookieOptions);
  res.json({ admin: { id: admin.id, username: admin.username } });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { ...cookieOptions, maxAge: undefined });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ admin: { id: req.admin.sub, username: req.admin.username } });
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres'),
});

router.post('/password', requireAuth, validate(passwordSchema), async (req, res) => {
  const admin = await prisma.admin.findUnique({ where: { id: req.admin.sub } });
  if (!admin || !(await bcrypt.compare(req.body.currentPassword, admin.passwordHash))) {
    throw new HttpError(400, 'La contraseña actual no es correcta');
  }
  await prisma.admin.update({
    where: { id: admin.id },
    data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12) },
  });
  res.json({ ok: true });
});

export default router;
