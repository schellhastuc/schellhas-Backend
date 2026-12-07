import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { env } from '../../config/env.js';

/** Rutas del panel (requieren auth). */
export const adminReviewsRouter = Router();

const linkFor = (token) => `${env.publicSiteUrl.replace(/\/$/, '')}/opinion/${token}`;

adminReviewsRouter.get('/', async (req, res) => {
  const status = ['NEW', 'PUBLISHED', 'HIDDEN'].includes(req.query.status) ? req.query.status : undefined;
  const [items, grouped, agg, invitesSent] = await Promise.all([
    prisma.review.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' } }),
    prisma.review.groupBy({ by: ['status'], _count: true }),
    prisma.review.aggregate({ _avg: { rating: true }, _count: true }),
    prisma.reviewInvite.count(),
  ]);
  const counts = { NEW: 0, PUBLISHED: 0, HIDDEN: 0 };
  grouped.forEach((g) => { counts[g.status] = g._count; });
  res.json({
    items: items.map(({ fullName, ...r }) => ({ ...r, fullName })),
    counts: { ...counts, ALL: agg._count },
    average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null,
    invitesSent,
  });
});

const inviteSchema = z.object({ customerName: z.string().trim().min(1, 'Ingresá el nombre').max(60) });

adminReviewsRouter.post('/invites', validate(inviteSchema), async (req, res) => {
  const token = crypto.randomBytes(6).toString('base64url'); // 8 caracteres
  const invite = await prisma.reviewInvite.create({ data: { token, customerName: req.body.customerName } });
  const firstName = invite.customerName.split(' ')[0];
  const link = linkFor(token);
  res.status(201).json({
    ...invite,
    link,
    message: `Hola ${firstName}! Gracias por elegir Ópticas Schellhas. ¿Nos contás cómo te atendimos? Te lleva 1 minuto: ${link}`,
  });
});

adminReviewsRouter.patch('/:id', validate(z.object({ status: z.enum(['PUBLISHED', 'HIDDEN']) })), async (req, res) => {
  // Solo se puede cambiar la visibilidad: el texto del cliente no se edita.
  res.json(await prisma.review.update({ where: { id: Number(req.params.id) }, data: { status: req.body.status } }));
});

adminReviewsRouter.delete('/:id', async (req, res) => {
  await prisma.review.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});
