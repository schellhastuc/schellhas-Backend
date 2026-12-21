import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { upload } from '../../middlewares/upload.js';
import { deleteImage, uploadImage } from '../../lib/cloudinary.js';
import { HttpError } from '../../utils/httpError.js';
import { uniqueSlug } from '../../utils/slug.js';
import { zId, zOptText } from '../../utils/zod.js';
import { applyDiscount, discountPercent, promoStatus } from '../../utils/pricing.js';

const router = Router();

// Fechas "YYYY-MM-DD": desde arranca 00:00 y hasta termina 23:59:59 (hora de Argentina, UTC-3).
const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida');
const startOfDay = (d) => new Date(`${d}T00:00:00-03:00`);
const endOfDay = (d) => new Date(`${d}T23:59:59.999-03:00`);

/**
 * Dos tipos de promoción:
 *  - PRODUCT: descuento (% o precio fijo) sobre un producto cargado.
 *  - CUSTOM: promoción libre, sin producto (ej: "2x1 en lentes multifocales"), con título, fotos y precio propio.
 */
const promoSchema = z
  .object({
    kind: z.enum(['PRODUCT', 'CUSTOM']).default('PRODUCT'),
    // De un producto
    productId: zId.nullish(),
    type: z.enum(['PERCENT', 'FIXED']).default('PERCENT'),
    value: z.coerce.number().nullish(),
    // Libre
    title: zOptText(120),
    description: zOptText(2000),
    price: z.coerce.number().min(0).nullish(),
    priceMode: z.enum(['VISIBLE', 'OCULTO', 'CONSULTAR']).default('VISIBLE'),
    // Comunes
    startsAt: zDate,
    endsAt: zDate,
    active: z.boolean().default(true),
    showOnHome: z.boolean().default(true),
  })
  .superRefine((d, ctx) => {
    if (d.endsAt < d.startsAt) ctx.addIssue({ code: 'custom', message: '"Hasta" debe ser posterior a "Desde"', path: ['endsAt'] });
    if (d.kind === 'PRODUCT') {
      if (!d.productId) ctx.addIssue({ code: 'custom', message: 'Elegí un producto', path: ['productId'] });
      if (!(d.value > 0)) ctx.addIssue({ code: 'custom', message: 'Ingresá el descuento', path: ['value'] });
      else if (d.type === 'PERCENT' && d.value >= 100) ctx.addIssue({ code: 'custom', message: 'El porcentaje debe ser menor a 100', path: ['value'] });
    } else {
      if (!d.title) ctx.addIssue({ code: 'custom', message: 'Ingresá un título', path: ['title'] });
      if (d.priceMode === 'VISIBLE' && d.price == null) ctx.addIssue({ code: 'custom', message: 'Ingresá el precio o elegí "Oculto" / "Consultar"', path: ['price'] });
    }
  });

function serialize(promo, now = new Date()) {
  const end = new Date(promo.endsAt);
  const base = {
    id: promo.id,
    kind: promo.kind,
    startsAt: promo.startsAt,
    endsAt: promo.endsAt,
    active: promo.active,
    showOnHome: promo.showOnHome,
    status: promoStatus(promo, now),
    daysLeft: Math.max(0, Math.ceil((end - now) / 86400000)),
  };
  if (promo.kind === 'CUSTOM') {
    return {
      ...base,
      title: promo.title,
      slug: promo.slug,
      description: promo.description,
      priceMode: promo.priceMode,
      price: promo.price != null ? Number(promo.price) : null,
      images: (promo.images || []).map((i) => ({ id: i.id, url: i.url })),
      image: promo.images?.[0]?.url ?? null,
    };
  }
  const price = promo.product?.price != null ? Number(promo.product.price) : null;
  const finalPrice = applyDiscount(price, promo);
  return {
    ...base,
    productId: promo.productId,
    type: promo.type,
    value: Number(promo.value),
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
  images: { orderBy: { order: 'asc' } },
};

router.get('/', async (_req, res) => {
  const now = new Date();
  const promos = await prisma.promotion.findMany({ include, orderBy: { startsAt: 'desc' } });
  const items = promos.map((p) => serialize(p, now));
  const counts = { ACTIVA: 0, PROGRAMADA: 0, VENCIDA: 0 };
  items.forEach((i) => { counts[i.status] += 1; });
  res.json({ items, counts });
});

/** Arma los datos a guardar según el tipo (limpia los campos del otro tipo). */
async function toData(b, id) {
  const common = {
    kind: b.kind,
    startsAt: startOfDay(b.startsAt),
    endsAt: endOfDay(b.endsAt),
    active: b.active,
    showOnHome: b.showOnHome,
  };
  if (b.kind === 'CUSTOM') {
    return {
      ...common,
      productId: null,
      value: null,
      title: b.title,
      slug: await uniqueSlug(prisma.promotion, b.title, id),
      description: b.description ?? null,
      priceMode: b.priceMode,
      price: b.priceMode === 'VISIBLE' ? b.price : (b.price ?? null),
    };
  }
  return { ...common, productId: b.productId, type: b.type, value: b.value, title: null, slug: null, description: null, price: null };
}

router.post('/', validate(promoSchema), async (req, res) => {
  const promo = await prisma.promotion.create({ data: await toData(req.body), include });
  res.status(201).json(serialize(promo));
});

router.patch('/:id', validate(promoSchema), async (req, res) => {
  const id = Number(req.params.id);
  const current = await prisma.promotion.findUniqueOrThrow({ where: { id }, include: { images: true } });
  const promo = await prisma.promotion.update({ where: { id }, data: await toData(req.body, id), include });
  // Si pasó de "libre" a "de un producto", se borran sus fotos
  if (current.kind === 'CUSTOM' && req.body.kind === 'PRODUCT' && current.images.length) {
    await prisma.promotionImage.deleteMany({ where: { promotionId: id } });
    await Promise.all(current.images.map((i) => deleteImage(i.publicId)));
  }
  res.json(serialize(promo));
});

router.patch('/:id/active', validate(z.object({ active: z.boolean() })), async (req, res) => {
  const promo = await prisma.promotion.update({ where: { id: Number(req.params.id) }, data: req.body, include });
  res.json(serialize(promo));
});

router.delete('/:id', async (req, res) => {
  const deleted = await prisma.promotion.delete({ where: { id: Number(req.params.id) }, include: { images: true } });
  await Promise.all(deleted.images.map((i) => deleteImage(i.publicId)));
  res.json({ ok: true });
});

// --- Fotos de las promociones libres ---
const listImages = (promotionId) => prisma.promotionImage.findMany({ where: { promotionId }, orderBy: { order: 'asc' } });

router.post('/:id/images', upload.array('images', 10), async (req, res) => {
  const promotionId = Number(req.params.id);
  const promo = await prisma.promotion.findUniqueOrThrow({ where: { id: promotionId }, select: { kind: true } });
  if (promo.kind !== 'CUSTOM') throw new HttpError(400, 'Solo las promociones libres llevan fotos propias');
  if (!req.files?.length) throw new HttpError(400, 'No se recibió ninguna foto');
  const last = await prisma.promotionImage.aggregate({ where: { promotionId }, _max: { order: true } });
  let order = (last._max.order ?? -1) + 1;
  const uploaded = await Promise.all(req.files.map((f) => uploadImage(f.buffer, 'promociones')));
  await prisma.promotionImage.createMany({
    data: uploaded.map((u) => ({ promotionId, url: u.url, publicId: u.publicId, order: order++ })),
  });
  res.status(201).json(await listImages(promotionId));
});

router.patch('/:id/images/order', validate(z.object({ ids: z.array(zId) })), async (req, res) => {
  const promotionId = Number(req.params.id);
  await prisma.$transaction(
    req.body.ids.map((id, order) => prisma.promotionImage.updateMany({ where: { id, promotionId }, data: { order } })),
  );
  res.json(await listImages(promotionId));
});

router.delete('/:id/images/:imageId', async (req, res) => {
  const promotionId = Number(req.params.id);
  const image = await prisma.promotionImage.findFirst({ where: { id: Number(req.params.imageId), promotionId } });
  if (!image) throw new HttpError(404, 'Foto no encontrada');
  await prisma.promotionImage.delete({ where: { id: image.id } });
  await deleteImage(image.publicId);
  res.json({ ok: true });
});

export default router;
