-- AlterTable
ALTER TABLE "product" ADD COLUMN     "averageRating" DECIMAL(3,2) NOT NULL DEFAULT 0.00,
ADD COLUMN     "reviewCount" INTEGER NOT NULL DEFAULT 0;
