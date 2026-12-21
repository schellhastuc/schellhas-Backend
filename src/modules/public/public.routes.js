import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { activePromoWhere, toPublicProduct } from '../../utils/pricing.js';
import { HttpError } from '../../utils/httpError.js';

const router = Router();

const productInclude = (now) => ({
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { order: 'asc' } },
  promotions: { where: activePromoWhere(now), orderBy: { createdAt: 'desc' }, take: 1 },
});

const reviewSummary = async () => {
  const agg = await prisma.review.aggregate({ _avg: { rating: true }, _count: true });
  return { average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null, count: agg._count };
};

// Promoción libre (sin producto) en formato público. El precio solo se envía si es visible.
const customPromoInclude = { images: { orderBy: { order: 'asc' } } };
const customPromoWhere = (now) => ({ ...activePromoWhere(now), kind: 'CUSTOM' });
const toPublicPromo = (p) => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  description: p.description,
  priceMode: p.priceMode,
  price: p.priceMode === 'VISIBLE' && p.price != null ? Number(p.price) : null,
  endsAt: p.endsAt,
  images: p.images.map((i) => ({ id: i.id, url: i.url })),
});

const publicReview = (r) => ({ id: r.id, rating: r.rating, text: r.text, name: r.displayName, createdAt: r.createdAt });

router.get('/home', async (_req, res) => {
  const now = new Date();
  const [banners, promos, customPromos, categories, services, reviews, summary] = await Promise.all([
    prisma.banner.findMany({ where: { visible: true }, orderBy: { order: 'asc' } }),
    prisma.promotion.findMany({
      where: { ...activePromoWhere(now), kind: 'PRODUCT', showOnHome: true, product: { visible: true } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { productId: true },
    }),
    prisma.promotion.findMany({
      where: { ...customPromoWhere(now), showOnHome: true },
      include: customPromoInclude,
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.category.findMany({ where: { showOnHome: true }, orderBy: { order: 'asc' } }),
    prisma.service.findMany({ where: { visible: true }, orderBy: { order: 'asc' } }),
    prisma.review.findMany({ where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'desc' }, take: 6 }),
    reviewSummary(),
  ]);
  const promoProducts = await prisma.product.findMany({
    where: { id: { in: [...new Set(promos.map((p) => p.productId))] } },
    include: productInclude(now),
  });
  const featured = await prisma.product.findMany({
    where: { visible: true, featured: true },
    include: productInclude(now),
    orderBy: { updatedAt: 'desc' },
    take: 8,
  });
  res.json({
    banners,
    promotions: promoProducts.map(toPublicProduct),
    customPromotions: customPromos.map(toPublicPromo),
    featured: featured.map(toPublicProduct),
    categories,
    services,
    reviews: reviews.map(publicReview),
    reviewSummary: summary,
  });
});

router.get('/branches', async (_req, res) => {
  res.json(await prisma.branch.findMany({ orderBy: { order: 'asc' }, select: { key: true, name: true, address: true, whatsapp: true, mapsUrl: true } }));
});

router.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { order: 'asc' },
    include: { _count: { select: { products: { where: { visible: true } } } } },
  });
  res.json(categories.map(({ _count, imageId, ...c }) => ({ ...c, productCount: _count.products })));
});

router.get('/brands', async (_req, res) => {
  const rows = await prisma.product.findMany({
    where: { visible: true, brand: { not: null } },
    distinct: ['brand'],
    select: { brand: true },
    orderBy: { brand: 'asc' },
  });
  res.json(rows.map((r) => r.brand.trim()).filter(Boolean));
});

const listQuery = z.object({
  category: z.string().trim().optional(), // slugs separados por coma
  brand: z.string().trim().max(500).optional(), // marcas separadas por coma
  audience: z.string().trim().optional(), // MUJER,HOMBRE,NINOS
  promo: z.enum(['1', 'true']).optional(),
  q: z.string().trim().max(80).optional(),
  sort: z.enum(['destacados', 'precio-asc', 'precio-desc', 'nuevos', 'nombre']).default('destacados'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(12),
});

const orderBy = {
  destacados: [{ featured: 'desc' }, { inStock: 'desc' }, { updatedAt: 'desc' }],
  'precio-asc': [{ price: { sort: 'asc', nulls: 'last' } }],
  'precio-desc': [{ price: { sort: 'desc', nulls: 'last' } }],
  nuevos: [{ createdAt: 'desc' }],
  nombre: [{ name: 'asc' }],
};

router.get('/products', validate(listQuery, 'query'), async (req, res) => {
  const { category, brand, audience, promo, q, sort, page, pageSize } = req.validQuery;
  const now = new Date();
  const categories = category?.split(',').filter(Boolean);
  const brands = brand?.split(',').map((b) => b.trim()).filter(Boolean);
  const audiences = audience?.split(',').filter((a) => ['MUJER', 'HOMBRE', 'NINOS', 'UNISEX'].includes(a));
  const where = {
    visible: true,
    ...(categories?.length ? { category: { slug: { in: categories } } } : {}),
    ...(brands?.length ? { brand: { in: brands } } : {}),
    ...(audiences?.length ? { audience: { in: [...audiences, 'UNISEX'] } } : {}),
    ...(promo ? { promotions: { some: activePromoWhere(now) } } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { brand: { contains: q, mode: 'insensitive' } },
            { category: { name: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude(now), orderBy: orderBy[sort], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.product.count({ where }),
  ]);
  res.json({ items: items.map(toPublicProduct), total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) });
});

router.get('/products/:slug', async (req, res) => {
  const now = new Date();
  const product = await prisma.product.findFirst({ where: { slug: req.params.slug, visible: true }, include: productInclude(now) });
  if (!product) throw new HttpError(404, 'Producto no encontrado');
  const related = await prisma.product.findMany({
    where: { visible: true, categoryId: product.categoryId, NOT: { id: product.id } },
    include: productInclude(now),
    orderBy: [{ featured: 'desc' }, { inStock: 'desc' }, { updatedAt: 'desc' }],
    take: 4,
  });
  res.json({ product: toPublicProduct(product), related: related.map(toPublicProduct) });
});

// Promociones libres vigentes (página de promociones y detalle)
router.get('/promotions', async (_req, res) => {
  const now = new Date();
  const promos = await prisma.promotion.findMany({ where: customPromoWhere(now), include: customPromoInclude, orderBy: { createdAt: 'desc' } });
  res.json(promos.map(toPublicPromo));
});

router.get('/promotions/:slug', async (req, res) => {
  const promo = await prisma.promotion.findFirst({ where: { ...customPromoWhere(new Date()), slug: req.params.slug }, include: customPromoInclude });
  if (!promo) throw new HttpError(404, 'Esta promoción ya no está disponible');
  res.json(toPublicPromo(promo));
});

router.get('/services', async (_req, res) => {
  res.json(await prisma.service.findMany({ where: { visible: true }, orderBy: { order: 'asc' } }));
});

router.get('/reviews', async (_req, res) => {
  const [reviews, summary] = await Promise.all([
    prisma.review.findMany({ where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'desc' }, take: 30 }),
    reviewSummary(),
  ]);
  res.json({ items: reviews.map(publicReview), ...summary });
});

// ---- Formulario de opinión (link de un solo uso) ----

async function getValidInvite(token) {
  const invite = await prisma.reviewInvite.findUnique({ where: { token } });
  if (!invite) throw new HttpError(404, 'Este link no es válido');
  if (invite.usedAt) throw new HttpError(410, 'Este link ya fue usado. ¡Gracias por tu opinión!');
  return invite;
}

router.get('/review-invites/:token', async (req, res) => {
  const invite = await getValidInvite(req.params.token);
  res.json({ customerName: invite.customerName });
});

/** "Laura González" -> "Laura G." */
export function toDisplayName(fullName) {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Elegí una puntuación').max(5),
  text: z.string().trim().min(3, 'Contanos un poco más').max(1000),
  fullName: z.string().trim().min(2, 'Ingresá tu nombre').max(80),
  consent: z.literal(true, { error: 'Necesitamos tu autorización para publicarla' }),
});

router.post('/review-invites/:token', validate(reviewSchema), async (req, res) => {
  const invite = await getValidInvite(req.params.token);
  await prisma.$transaction(async (tx) => {
    // updateMany con usedAt: null evita que dos envíos simultáneos usen el mismo link.
    const { count } = await tx.reviewInvite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (count === 0) throw new HttpError(410, 'Este link ya fue usado. ¡Gracias por tu opinión!');
    await tx.review.create({
      data: { ...req.body, displayName: toDisplayName(req.body.fullName), inviteId: invite.id, status: 'NEW' },
    });
  });
  res.status(201).json({ ok: true });
});

export default router;
