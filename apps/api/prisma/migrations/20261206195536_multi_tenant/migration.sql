/* Hand-edited: existing orders are moved into a default venue before venue_id becomes required. */
-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('admin', 'owner');

-- CreateEnum
CREATE TYPE "access_request_status" AS ENUM ('pending', 'approved', 'rejected');

-- DropIndex
DROP INDEX "orders_status_created_at_idx";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "venue_id" UUID;

-- CreateTable
CREATE TABLE "venues" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "logo_url" VARCHAR(500),
    "welcome" VARCHAR(280),
    "website_url" VARCHAR(500),
    "review_url" VARCHAR(500),
    "instagram_url" VARCHAR(500),
    "phone" VARCHAR(32),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" VARCHAR(200) NOT NULL,
    "role" "user_role" NOT NULL,
    "venue_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_requests" (
    "id" UUID NOT NULL,
    "venue_name" VARCHAR(80) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(32),
    "note" VARCHAR(500),
    "status" "access_request_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),

    CONSTRAINT "access_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "venues_slug_key" ON "venues"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_venue_id_idx" ON "users"("venue_id");

-- CreateIndex
CREATE INDEX "access_requests_status_created_at_idx" ON "access_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "orders_venue_id_status_created_at_idx" ON "orders"("venue_id", "status", "created_at");

-- Backfill: every existing order belongs to the pilot venue.
INSERT INTO "venues" ("id", "slug", "name") VALUES (gen_random_uuid(), 'doori-pilot', 'Doori');
UPDATE "orders" SET "venue_id" = (SELECT "id" FROM "venues" WHERE "slug" = 'doori-pilot');
ALTER TABLE "orders" ALTER COLUMN "venue_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE CASCADE;
