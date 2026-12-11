/**
 * Cambia la contraseña del admin desde la terminal (por si no se puede entrar al panel).
 *   Base de prueba:  npm run admin:password -- "NuevaClave123"
 *   Base real:       npm run prod:admin:password -- "NuevaClave123"
 * Cambia la del email ADMIN_EMAIL; para otro usuario: npm run admin:password -- "NuevaClave123" otro@email.com
 * Si ese usuario no existe, lo crea.
 */
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error('Pasá la contraseña nueva (mínimo 8 caracteres): npm run admin:password -- "NuevaClave123"');
  process.exit(1);
}

const email = (process.argv[3] || process.env.ADMIN_EMAIL || 'admin@schellhas.com.ar').trim().toLowerCase();
const prisma = new PrismaClient();
const passwordHash = await bcrypt.hash(password, 12);
const existing = await prisma.admin.findUnique({ where: { email } });
await prisma.admin.upsert({ where: { email }, update: { passwordHash }, create: { email, passwordHash } });
console.log(existing ? `Contraseña actualizada para: ${email}` : `Admin creado: ${email}`);

await prisma.$disconnect();
