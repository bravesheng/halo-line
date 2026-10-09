-- CreateTable
CREATE TABLE "store_admins" (
    "id" SERIAL NOT NULL,
    "line_user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notify_new_booking" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_admins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "store_admins_line_user_id_key" ON "store_admins"("line_user_id");

