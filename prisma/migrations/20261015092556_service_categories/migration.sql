-- AlterTable
ALTER TABLE "services" ADD COLUMN     "category_id" INTEGER;

-- CreateTable
CREATE TABLE "service_categories" (
    "id" SERIAL NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "services_category_id_idx" ON "services"("category_id");

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 既有的服務各自變成一個「大項」，底下先不放細項；舊的服務列停用、不屬於任何大項，只用來顯示歷史預約的名稱
INSERT INTO "service_categories" ("label", "sort_order", "is_active", "updated_at")
SELECT "label", "sort_order", true, CURRENT_TIMESTAMP FROM "services" ORDER BY "sort_order", "id";

UPDATE "services" SET "is_active" = false, "category_id" = NULL;
