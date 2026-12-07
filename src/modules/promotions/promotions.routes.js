import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { zId } from '../../utils/zod.js';
import { applyDiscount, discountPercent, promoStatus } from '../../utils/pricing.js';

const router = Router();

// Fechas "YYYY-MM-DD": desde arranca 00:00 y hasta termina 23:59:59 (hora de Argentina, UTC-3).
const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida');
const startOfDay = (d) => new Date(`${d}T00:00:00-03:00`);
const endOfDay = (d) => new Date(`${d}T23:59:59.999-03:00`);

const promoSchema = z
  .object({
    productId: zId,
    type: z.enum(['PERCENT', 'FIXED']).default('PERCENT'),
    value: z.coerce.number().positive('Ingresá el descuento'),
    startsAt: zDate,
    endsAt: zDate,
    active: z.boolean().default(true),
    showOnHome: z.boolean().default(true),
  })
  .refine((d) => d.endsAt >= d.startsAt, { message: '"Hasta" debe ser posterior a "Desde"', path: ['endsAt'] })
  .refine((d) => d.type !== 'PERCENT' || d.value < 100, { message: 'El porcentaje debe ser menor a 100', path: ['value'] });

function serialize(promo, now = new Date()) {
  const price = promo.product.price != null ? Number(promo.product.price) : null;
  const finalPrice = applyDiscount(price, promo);
  const end = new Date(promo.endsAt);
  return {
    id: promo.id,
    productId: promo.productId,
    type: promo.type,
    value: Number(promo.value),
    startsAt: promo.startsAt,
    endsAt: promo.endsAt,
    active: promo.active,
    showOnHome: promo.showOnHome,
    status: promoStatus(promo, now),
    daysLeft: Math.max(0, Math.ceil((end - now) / 86400000)),
    product: {
      id: promo.product.id,
      name: promo.product.name,
      image: promo.product.images?.[0]?.url ?? null,
      category: promo.product.category?.name,
    },
    price,
    finalPrice,
    discount: discountPercent(price, finalPrice),
  };
}

const include = {
  product: { include: { images: { orderBy: { order: 'asc' }, take: 1 }, category: { select: { name: true } } } },
};

router.get('/', async (_req, res) => {
  const now = new Date();
  const promos = await prisma.promotion.findMany({ include, orderBy: { startsAt: 'desc' } });
  const items = promos.map((p) => serialize(p, now));
  const counts = { ACTIVA: 0, PROGRAMADA: 0, VENCIDA: 0 };
  items.forEach((i) => { counts[i.status] += 1; });
  res.json({ items, counts });
});

const toData = (b) => ({
  ...b,
  ...(b.startsAt ? { startsAt: startOfDay(b.startsAt) } : {}),
  ...(b.endsAt ? { endsAt: endOfDay(b.endsAt) } : {}),
});

router.post('/', validate(promoSchema), async (req, res) => {
  const promo = await prisma.promotion.create({ data: toData(req.body), include });
  res.status(201).json(serialize(promo));
});

router.patch('/:id', validate(promoSchema), async (req, res) => {
  const promo = await prisma.promotion.update({ where: { id: Number(req.params.id) }, data: toData(req.body), include });
  res.json(serialize(promo));
});

router.patch('/:id/active', validate(z.object({ active: z.boolean() })), async (req, res) => {
  const promo = await prisma.promotion.update({ where: { id: Number(req.params.id) }, data: req.body, include });
  res.json(serialize(promo));
});

router.delete('/:id', async (req, res) => {
  await prisma.promotion.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});

export default router;
