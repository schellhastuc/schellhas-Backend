import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await prisma.branch.findMany({ orderBy: { order: 'asc' } }));
});

// En el panel se carga característica + número (ej: 3815123456, o con el 0 adelante: 03815123456).
// Se guarda en el formato que usa WhatsApp: 549 + 10 dígitos.
const toWhatsApp = (value) => {
  let d = String(value).replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('549')) return d;
  if (d.startsWith('0')) d = d.slice(1);
  return d.length === 10 ? `549${d}` : null;
};

const schema = z.object({
  name: z.string().trim().min(1).optional(),
  address: z.string().trim().min(1).optional(),
  whatsapp: z
    .string()
    .transform(toWhatsApp)
    .refine((v) => v !== null, 'Ingresá característica + número, sin el 15 (ej: 3815123456)')
    .optional(),
  // Link de Google Maps (botón "Compartir" del local). Vacío = se borra y "Cómo llegar" busca por la dirección.
  mapsUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps)\//.test(v), 'Pegá un link de Google Maps (ej: https://maps.app.goo.gl/...)')
    .transform((v) => v || null)
    .nullish(),
});

router.patch('/:id', validate(schema), async (req, res) => {
  res.json(await prisma.branch.update({ where: { id: Number(req.params.id) }, data: req.body }));
});

export default router;
