-- Ordering: the first-round confirmation switch, and the idempotency ledger.

-- Design decision 5: the first order of a QR session needs staff confirmation by
-- default. A branch can switch that off once it trusts its floor.
ALTER TABLE "branch" ADD COLUMN "auto_confirm_orders" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "idempotency_key" (
    "id" UUID NOT NULL,
    "scope" VARCHAR(120) NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "response" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_key_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "idempotency_key_scope_key_key" ON "idempotency_key"("scope", "key");
CREATE INDEX "idempotency_key_created_at_idx" ON "idempotency_key"("created_at");
