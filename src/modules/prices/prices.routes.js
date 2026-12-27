import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { zId } from '../../utils/zod.js';

const router = Router();

const schema = z.object({
  percent: z.coerce.number().min(-50, 'Máximo -50%').max(100, 'Máximo +100%').refine((v) => v !== 0, 'Elegí un porcentaje'),
  categoryId: zId.nullable().optional(),
  roundTo: z.coerce.number().int().min(1).max(1000).default(100),
});

const scopeWhere = (categoryId) => ({ price: { not: null }, ...(categoryId ? { categoryId } : {}) });
const calc = (price, percent, roundTo) => Math.round((Number(price) * (1 + percent / 100)) / roundTo) * roundTo;

/** Vista previa: algunos ejemplos y cantidad de productos afectados. */
router.post('/preview', validate(schema), async (req, res) => {
  const { percent, categoryId, roundTo } = req.body;
  const where = scopeWhere(categoryId);
  const [count, sample] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, take: 3, orderBy: { price: 'desc' }, select: { id: true, name: true, price: true } }),
  ]);
  res.json({
    count,
    examples: sample.map((p) => ({ id: p.id, name: p.name, before: Number(p.price), after: calc(p.price, percent, roundTo) })),
  });
});

/** Aplica el porcentaje a todos los productos del alcance, en una sola transacción. */
router.post('/apply', validate(schema), async (req, res) => {
  const { percent, categoryId, roundTo } = req.body;
  const factor = 1 + percent / 100;
  const updated = await prisma.$executeRaw`
    UPDATE "Product"
    SET price = ROUND((price * ${factor}::numeric) / ${roundTo}::numeric) * ${roundTo}::numeric,
        "updatedAt" = NOW()
    WHERE price IS NOT NULL
    ${categoryId ? Prisma.sql`AND "categoryId" = ${categoryId}` : Prisma.empty}
  `;
  res.json({ updated });
});

export default router;
