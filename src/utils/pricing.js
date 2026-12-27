/**
 * Lógica de precios compartida: promociones vigentes y precio final.
 * El precio base del producto nunca se modifica por una promo; el precio
 * final se calcula al leer, así cuando la promo vence vuelve solo a su precio.
 */

export const activePromoWhere = (now = new Date()) => ({
  active: true,
  startsAt: { lte: now },
  endsAt: { gte: now },
});

export function promoStatus(promo, now = new Date()) {
  if (new Date(promo.startsAt) > now) return 'PROGRAMADA';
  if (new Date(promo.endsAt) < now) return 'VENCIDA';
  return 'ACTIVA';
}

export function applyDiscount(price, promo) {
  const base = Number(price);
  if (!promo || !base) return null;
  const value = Number(promo.value);
  const final = promo.type === 'PERCENT' ? base * (1 - value / 100) : value;
  return Math.max(0, Math.round(final));
}

export function discountPercent(price, finalPrice) {
  const base = Number(price);
  if (!base || finalPrice == null) return null;
  return Math.round((1 - finalPrice / base) * 100);
}

/**
 * Transforma un producto (con images, category y promotions activas incluidas)
 * en el formato público.
 */
export function toPublicProduct(p) {
  const promo = p.promotions?.[0] ?? null;
  const showPrice = p.priceMode === 'VISIBLE' && p.price != null;
  const price = showPrice ? Number(p.price) : null;
  const finalPrice = showPrice && promo ? applyDiscount(p.price, promo) : null;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    brand: p.brand,
    audience: p.audience,
    description: p.description,
    priceMode: p.priceMode,
    price,
    finalPrice: finalPrice ?? price,
    oldPrice: finalPrice != null ? price : null,
    discount: finalPrice != null ? discountPercent(price, finalPrice) : null,
    inStock: p.inStock,
    featured: p.featured,
    category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
    images: (p.images || []).map((i) => ({ id: i.id, url: i.url })),
  };
}
