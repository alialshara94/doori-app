-- CreateEnum
CREATE TYPE "event_type" AS ENUM ('scanned', 'enabled', 'push_permission', 'push_sent', 'push_shown', 'telegram_linked', 'telegram_sent', 'customer_heard', 'collected', 'ring_started');

-- CreateTable
CREATE TABLE "events" (
    "id" SERIAL NOT NULL,
    "order_id" UUID NOT NULL,
    "type" "event_type" NOT NULL,
    "channel" VARCHAR(16),
    "user_agent" VARCHAR(512),
    "ok" BOOLEAN NOT NULL DEFAULT true,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "events_order_id_idx" ON "events"("order_id");

-- CreateIndex
CREATE INDEX "events_type_created_at_idx" ON "events"("type", "created_at");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
