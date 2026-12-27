/**
 * Datos iniciales: admin, sucursales y el banner inicial de la Portada.
 * Se puede correr varias veces: no duplica nada.
 */
// Variables: las carga el script (npm run db:seed → .env.test · npm run prod:seed → .env)
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // --- Admin ---
  const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Error('ADMIN_USERNAME: de 3 a 30 caracteres, solo letras, números, punto, guion o guion bajo (sin espacios)');
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('Definí ADMIN_PASSWORD en .env.test (o .env para producción) antes de correr el seed');
  if (password.length < 8) throw new Error('ADMIN_PASSWORD: mínimo 8 caracteres');
  const existing = await prisma.admin.findUnique({ where: { username } });
  if (!existing) {
    await prisma.admin.create({ data: { username, passwordHash: await bcrypt.hash(password, 12) } });
    console.log(`Admin creado: ${username}`);
  }

  // --- Sucursales ---
  const branches = [
    { key: 'centro', name: 'San Miguel de Tucumán', address: '24 de Septiembre 680', mapsUrl: 'https://maps.app.goo.gl/73yzEunKDhd3f2Wi8', whatsapp: process.env.WHATSAPP_CENTRO || '5493810000000', order: 0 },
    { key: 'yerba-buena', name: 'Yerba Buena', address: 'Av. Solano Vera 25', mapsUrl: 'https://maps.app.goo.gl/C78hBzC2PSL8bQk1A', whatsapp: process.env.WHATSAPP_YERBA_BUENA || '5493810000001', order: 1 },
  ];
  for (const b of branches) {
    // Solo crea los locales que faltan: si ya existen, no toca lo que se cargó desde el panel (Ajustes).
    await prisma.branch.upsert({ where: { key: b.key }, update: {}, create: b });
  }

  // Portada inicial: un solo banner (editable desde el panel). Solo se carga si la portada está vacía.
  // Servicios, productos, categorías, promociones y opiniones NO se cargan: se crean desde el panel con datos reales.
  if ((await prisma.banner.count()) === 0) {
    await prisma.banner.create({
      data: {
        kicker: '140 años en Tucumán',
        title: 'Anteojos para ver bien y verte mejor',
        text: 'Mirá todos nuestros armazones, anteojos de sol y lentes de contacto. Consultanos directo por WhatsApp.',
        buttonText: 'Ver catálogo',
        buttonTarget: 'catalogo',
        order: 0,
      },
    });
  }

  console.log('Listo.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
