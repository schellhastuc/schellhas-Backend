-- El login pasa de email a nombre de usuario. Se conserva el admin existente:
-- su usuario queda como la parte del email antes de la @ (ej: admin@schellhas.com.ar -> admin).
ALTER TABLE "Admin" RENAME COLUMN "email" TO "username";
ALTER INDEX "Admin_email_key" RENAME TO "Admin_username_key";
UPDATE "Admin" SET "username" = lower(split_part("username", '@', 1));
