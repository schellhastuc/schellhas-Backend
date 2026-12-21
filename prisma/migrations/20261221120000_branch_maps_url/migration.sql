-- AlterTable
ALTER TABLE "Branch" ADD COLUMN "mapsUrl" TEXT;

-- Precarga los links de Google Maps que ya usaba la web
UPDATE "Branch" SET "mapsUrl" = 'https://maps.app.goo.gl/73yzEunKDhd3f2Wi8' WHERE "key" = 'centro';
UPDATE "Branch" SET "mapsUrl" = 'https://maps.app.goo.gl/C78hBzC2PSL8bQk1A' WHERE "key" = 'yerba-buena';
