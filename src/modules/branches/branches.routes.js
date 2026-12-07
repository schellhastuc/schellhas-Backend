import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await prisma.branch.findMany({ orderBy: { order: 'asc' } }));
});

const schema = z.object({
  name: z.string().trim().min(1).optional(),
  address: z.string().trim().min(1).optional(),
  whatsapp: z.string().trim().regex(/^\d{10,15}$/, 'Solo números, con código de país (ej: 5493815555555)').optional(),
});

router.patch('/:id', validate(schema), async (req, res) => {
  res.json(await prisma.branch.update({ where: { id: Number(req.params.id) }, data: req.body }));
});

export default router;
