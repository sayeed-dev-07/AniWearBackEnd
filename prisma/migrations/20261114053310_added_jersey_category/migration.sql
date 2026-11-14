/*
  Warnings:

  - Made the column `sku` on table `product_variant` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterEnum
ALTER TYPE "ProductCategory" ADD VALUE 'JERSEY';

-- AlterTable
ALTER TABLE "product_variant" ALTER COLUMN "sku" SET NOT NULL;
