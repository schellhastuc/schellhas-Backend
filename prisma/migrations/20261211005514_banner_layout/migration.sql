-- CreateEnum
CREATE TYPE "BannerLayout" AS ENUM ('SPLIT', 'IMAGE');

-- AlterTable
ALTER TABLE "Banner" ADD COLUMN     "layout" "BannerLayout" NOT NULL DEFAULT 'SPLIT';
