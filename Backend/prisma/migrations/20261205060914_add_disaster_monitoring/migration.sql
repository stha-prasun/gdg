-- CreateEnum
CREATE TYPE "disaster_type" AS ENUM ('earthquake', 'flood', 'cyclone', 'storm', 'landslide', 'wildfire', 'heatwave', 'cold_wave', 'drought', 'avalanche', 'glacial_lake_outburst', 'tsunami', 'volcanic_eruption', 'lightning', 'other_natural');

-- CreateEnum
CREATE TYPE "disaster_country" AS ENUM ('NEPAL', 'INDIA', 'CHINA');

-- CreateEnum
CREATE TYPE "urgency_level" AS ENUM ('MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "disaster_status" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'HELD');

-- CreateEnum
CREATE TYPE "mail_kind" AS ENUM ('ADMIN_ALERT', 'CITIZEN_ALERT', 'SUBSCRIBE_CONFIRM');

-- CreateEnum
CREATE TYPE "mail_status" AS ENUM ('QUEUED', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "disasters" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "disaster_type" NOT NULL,
    "country" "disaster_country" NOT NULL,
    "location" TEXT NOT NULL,
    "event_date" TIMESTAMP(3),
    "summary" TEXT NOT NULL,
    "sources" JSONB NOT NULL,
    "verification" JSONB NOT NULL,
    "urgency" JSONB NOT NULL,
    "urgency_level" "urgency_level" NOT NULL,
    "status" "disaster_status" NOT NULL DEFAULT 'PENDING_REVIEW',
    "fingerprint" TEXT NOT NULL,
    "decided_at" TIMESTAMP(3),
    "decided_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disasters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disaster_subscribers" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "confirm_token" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "unsubscribe_token" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disaster_subscribers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disaster_alert_emails" (
    "id" TEXT NOT NULL,
    "disaster_id" TEXT NOT NULL,
    "subscriber_id" TEXT,
    "recipient_email" TEXT NOT NULL,
    "kind" "mail_kind" NOT NULL,
    "provider" TEXT NOT NULL,
    "status" "mail_status" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "message_id" TEXT,
    "last_error" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disaster_alert_emails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "disasters_fingerprint_key" ON "disasters"("fingerprint");

-- CreateIndex
CREATE INDEX "disasters_status_urgency_level_idx" ON "disasters"("status", "urgency_level");

-- CreateIndex
CREATE INDEX "disasters_country_event_date_idx" ON "disasters"("country", "event_date");

-- CreateIndex
CREATE UNIQUE INDEX "disaster_subscribers_email_key" ON "disaster_subscribers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "disaster_subscribers_confirm_token_key" ON "disaster_subscribers"("confirm_token");

-- CreateIndex
CREATE UNIQUE INDEX "disaster_subscribers_unsubscribe_token_key" ON "disaster_subscribers"("unsubscribe_token");

-- CreateIndex
CREATE INDEX "disaster_alert_emails_status_idx" ON "disaster_alert_emails"("status");

-- CreateIndex
CREATE INDEX "disaster_alert_emails_disaster_id_idx" ON "disaster_alert_emails"("disaster_id");

-- CreateIndex
CREATE UNIQUE INDEX "disaster_alert_emails_disaster_id_recipient_email_kind_key" ON "disaster_alert_emails"("disaster_id", "recipient_email", "kind");

-- AddForeignKey
ALTER TABLE "disaster_alert_emails" ADD CONSTRAINT "disaster_alert_emails_disaster_id_fkey" FOREIGN KEY ("disaster_id") REFERENCES "disasters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disaster_alert_emails" ADD CONSTRAINT "disaster_alert_emails_subscriber_id_fkey" FOREIGN KEY ("subscriber_id") REFERENCES "disaster_subscribers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
