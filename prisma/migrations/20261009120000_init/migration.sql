-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('submitted', 'proposed', 'confirmed', 'customer_rejected', 'expired', 'declined', 'cancelled');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('open', 'chosen', 'void');

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "line_user_id" TEXT NOT NULL,
    "display_name" TEXT,
    "picture_url" TEXT,
    "last_name" TEXT,
    "last_phone" TEXT,
    "is_following" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "line_user_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "service_target" TEXT NOT NULL,
    "services" TEXT[],
    "designer" TEXT,
    "preferred_dates" TEXT[],
    "preferred_slots" TEXT[],
    "status" "BookingStatus" NOT NULL DEFAULT 'submitted',
    "chat_message_received_at" TIMESTAMP(3),
    "summary_sent_at" TIMESTAMP(3),
    "confirmed_date" TEXT,
    "confirmed_start_time" TEXT,
    "confirmed_designer" TEXT,
    "store_note" TEXT,
    "decline_reason" TEXT,
    "proposal_expires_at" TIMESTAMP(3),
    "reminder_sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_proposals" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "start_time" TEXT NOT NULL,
    "designer" TEXT,
    "status" "ProposalStatus" NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_events" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "webhook_event_id" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("webhook_event_id")
);

-- CreateTable
CREATE TABLE "message_log" (
    "id" SERIAL NOT NULL,
    "kind" TEXT NOT NULL,
    "to_user_id" TEXT NOT NULL,
    "booking_id" INTEGER,
    "template" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_line_user_id_key" ON "customers"("line_user_id");

-- CreateIndex
CREATE INDEX "bookings_status_created_at_idx" ON "bookings"("status", "created_at");

-- CreateIndex
CREATE INDEX "bookings_confirmed_date_idx" ON "bookings"("confirmed_date");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_line_user_id_idempotency_key_key" ON "bookings"("line_user_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "booking_proposals_booking_id_seq_key" ON "booking_proposals"("booking_id", "seq");

-- CreateIndex
CREATE INDEX "booking_events_booking_id_idx" ON "booking_events"("booking_id");

-- CreateIndex
CREATE INDEX "message_log_created_at_idx" ON "message_log"("created_at");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_proposals" ADD CONSTRAINT "booking_proposals_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 預約編號（bookings.id）從 1001 起，顯示為 #1001
ALTER SEQUENCE "bookings_id_seq" RESTART WITH 1001;
