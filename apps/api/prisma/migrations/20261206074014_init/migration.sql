-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('created', 'ready', 'collected');

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "display_number" VARCHAR(16) NOT NULL,
    "token" VARCHAR(32) NOT NULL,
    "status" "order_status" NOT NULL DEFAULT 'created',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ready_at" TIMESTAMPTZ(3),
    "collected_at" TIMESTAMPTZ(3),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_token_key" ON "orders"("token");

-- CreateIndex
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at");
