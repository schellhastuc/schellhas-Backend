import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { upload } from '../../middlewares/upload.js';
import { deleteImage, uploadImage } from '../../lib/cloudinary.js';
import { uniqueSlug } from '../../utils/slug.js';
import { zId, zOptText } from '../../utils/zod.js';
import { activePromoWhere } from '../../utils/pricing.js';
import { HttpError } from '../../utils/httpError.js';

const router = Router();

const productSchema = z.object({
  name: z.string().trim().min(1, 'Ingresá un nombre').max(120),
  categoryId: zId,
  brand: zOptText(80),
  audience: z.enum(['MUJER', 'HOMBRE', 'NINOS', 'UNISEX']).nullable().optional(),
  description: zOptText(4000),
  price: z.coerce.number().nonnegative('El precio no puede ser negativo').nullable().optional(),
  priceMode: z.enum(['VISIBLE', 'OCULTO', 'CONSULTAR']).optional(),
  inStock: z.boolean().optional(),
  visible: z.boolean().optional(),
  featured: z.boolean().optional(),
});

const listQuery = z.object({
  status: z.enum(['todos', 'visibles', 'ocultos', 'sin-stock']).default('todos'),
  q: z.string().trim().optional(),
  categoryId: zId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

const statusWhere = {
  todos: {},
  visibles: { visible: true, inStock: true },
  ocultos: { visible: false },
  'sin-stock': { inStock: false },
};

router.get('/', validate(listQuery, 'query'), async (req, res) => {
  const { status, q, categoryId, page, pageSize } = req.validQuery;
  const search = {
    ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { brand: { contains: q, mode: 'insensitive' } }] } : {}),
    ...(categoryId ? { categoryId } : {}),
  };
  const where = { ...search, ...statusWhere[status] };
  const now = new Date();
  const [items, total, counts] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        category: { select: { id: true, name: true } },
        images: { orderBy: { order: 'asc' }, take: 1 },
        promotions: { where: activePromoWhere(now), select: { id: true }, take: 1 },
      },
    }),
    prisma.product.count({ where }),
    Promise.all(Object.entries(statusWhere).map(async ([k, w]) => [k, await prisma.product.count({ where: { ...search, ...w } })])),
  ]);
  res.json({
    items: items.map(({ promotions, images, ...p }) => ({
      ...p,
      price: p.price != null ? Number(p.price) : null,
      image: images[0]?.url ?? null,
      onPromotion: promotions.length > 0,
    })),
    total,
    page,
    pageSize,
    counts: Object.fromEntries(counts),
  });
});

// Lista mínima para selects (promociones, etc.)
router.get('/options', async (_req, res) => {
  const items = await prisma.product.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, price: true, priceMode: true, category: { select: { name: true } }, images: { orderBy: { order: 'asc' }, take: 1, select: { url: true } } },
  });
  res.json(items.map((p) => ({ id: p.id, name: p.name, price: p.price != null ? Number(p.price) : null, priceMode: p.priceMode, category: p.category.name, image: p.images[0]?.url ?? null })));
});

router.get('/:id', async (req, res) => {
  const product = await prisma.product.findUniqueOrThrow({
    where: { id: Number(req.params.id) },
    include: { images: { orderBy: { order: 'asc' } }, category: true },
  });
  res.json({ ...product, price: product.price != null ? Number(product.price) : null });
});

router.post('/', validate(productSchema), async (req, res) => {
  const product = await prisma.product.create({
    data: { ...req.body, slug: await uniqueSlug(prisma.product, req.body.name) },
  });
  res.status(201).json(product);
});

router.patch('/:id', validate(productSchema.partial()), async (req, res) => {
  const id = Number(req.params.id);
  const data = { ...req.body };
  if (data.name) {
    const current = await prisma.product.findUniqueOrThrow({ where: { id }, select: { name: true } });
    if (current.name !== data.name) data.slug = await uniqueSlug(prisma.product, data.name, id);
  }
  res.json(await prisma.product.update({ where: { id }, data }));
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const images = await prisma.productImage.findMany({ where: { productId: id } });
  await prisma.product.delete({ where: { id } });
  await Promise.all(images.map((i) => deleteImage(i.publicId)));
  res.json({ ok: true });
});

// ---- Fotos ----
router.post('/:id/images', upload.array('images', 10), async (req, res) => {
  const productId = Number(req.params.id);
  await prisma.product.findUniqueOrThrow({ where: { id: productId }, select: { id: true } });
  if (!req.files?.length) throw new HttpError(400, 'No se recibió ninguna foto');
  const last = await prisma.productImage.aggregate({ where: { productId }, _max: { order: true } });
  let order = (last._max.order ?? -1) + 1;
  const uploaded = await Promise.all(req.files.map((f) => uploadImage(f.buffer, 'productos')));
  await prisma.productImage.createMany({
    data: uploaded.map((u) => ({ productId, url: u.url, publicId: u.publicId, order: order++ })),
  });
  res.status(201).json(await prisma.productImage.findMany({ where: { productId }, orderBy: { order: 'asc' } }));
});

router.patch('/:id/images/order', validate(z.object({ ids: z.array(zId) })), async (req, res) => {
  const productId = Number(req.params.id);
  await prisma.$transaction(
    req.body.ids.map((id, order) => prisma.productImage.updateMany({ where: { id, productId }, data: { order } })),
  );
  res.json(await prisma.productImage.findMany({ where: { productId }, orderBy: { order: 'asc' } }));
});

router.delete('/:id/images/:imageId', async (req, res) => {
  const productId = Number(req.params.id);
  const image = await prisma.productImage.findFirst({ where: { id: Number(req.params.imageId), productId } });
  if (!image) throw new HttpError(404, 'Foto no encontrada');
  await prisma.productImage.delete({ where: { id: image.id } });
  await deleteImage(image.publicId);
  res.json({ ok: true });
});

export default router;
