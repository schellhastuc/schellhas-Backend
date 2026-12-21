/**
 * Cambia la contraseña del admin desde la terminal (por si no se puede entrar al panel).
 *   Base de prueba:  npm run admin:password -- "NuevaClave123"
 *   Base real:       npm run prod:admin:password -- "NuevaClave123"
 * Cambia la del usuario ADMIN_USERNAME; para otro usuario: npm run admin:password -- "NuevaClave123" otrousuario
 * Si ese usuario no existe, lo crea.
 */
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error('Pasá la contraseña nueva (mínimo 8 caracteres): npm run admin:password -- "NuevaClave123"');
  process.exit(1);
}

const username = (process.argv[3] || process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
  console.error('Usuario inválido: de 3 a 30 caracteres, solo letras, números, punto, guion o guion bajo (sin espacios)');
  process.exit(1);
}
const prisma = new PrismaClient();
const passwordHash = await bcrypt.hash(password, 12);
const existing = await prisma.admin.findUnique({ where: { username } });
await prisma.admin.upsert({ where: { username }, update: { passwordHash }, create: { username, passwordHash } });
console.log(existing ? `Contraseña actualizada para: ${username}` : `Admin creado: ${username}`);

await prisma.$disconnect();
