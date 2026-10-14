-- CreateTable
CREATE TABLE "services" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designers" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "designers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "services_code_key" ON "services"("code");

-- CreateIndex
CREATE UNIQUE INDEX "designers_code_key" ON "designers"("code");

-- Seed：原本寫在 config/salon.ts 的清單，code 與既有預約資料一致
INSERT INTO "services" ("code", "label", "sort_order", "updated_at") VALUES
    ('wash', '洗髮', 1, CURRENT_TIMESTAMP),
    ('cut', '剪髮', 2, CURRENT_TIMESTAMP),
    ('color', '染髮', 3, CURRENT_TIMESTAMP),
    ('treatment', '護髮', 4, CURRENT_TIMESTAMP),
    ('scalp', '頭皮護理', 5, CURRENT_TIMESTAMP);

INSERT INTO "designers" ("code", "label", "sort_order", "updated_at") VALUES
    ('gavin', 'Gavin', 1, CURRENT_TIMESTAMP),
    ('yoco', 'Yoco', 2, CURRENT_TIMESTAMP);
