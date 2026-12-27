-- CreateEnum
CREATE TYPE "PromotionKind" AS ENUM ('PRODUCT', 'CUSTOM');

-- AlterTable
ALTER TABLE "Promotion" ADD COLUMN     "description" TEXT,
ADD COLUMN     "kind" "PromotionKind" NOT NULL DEFAULT 'PRODUCT',
ADD COLUMN     "price" DECIMAL(12,2),
ADD COLUMN     "priceMode" "PriceMode" NOT NULL DEFAULT 'VISIBLE',
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "title" TEXT,
ALTER COLUMN "productId" DROP NOT NULL,
ALTER COLUMN "value" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PromotionImage" (
    "id" SERIAL NOT NULL,
    "promotionId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "publicId" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PromotionImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PromotionImage_promotionId_idx" ON "PromotionImage"("promotionId");

-- CreateIndex
CREATE UNIQUE INDEX "Promotion_slug_key" ON "Promotion"("slug");

-- AddForeignKey
ALTER TABLE "PromotionImage" ADD CONSTRAINT "PromotionImage_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

