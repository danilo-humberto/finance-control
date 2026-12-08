-- DropForeignKey
ALTER TABLE "installments" DROP CONSTRAINT "installments_credit_card_id_fkey";

-- DropForeignKey
ALTER TABLE "recurring_transactions" DROP CONSTRAINT "recurring_transactions_credit_card_id_fkey";

-- DropForeignKey
ALTER TABLE "recurring_transactions" DROP CONSTRAINT "recurring_transactions_subcategory_id_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_credit_card_id_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_subcategory_id_fkey";

-- DropIndex
DROP INDEX "categories_user_id_idx";

-- DropIndex
DROP INDEX "installments_transaction_id_idx";

-- DropIndex
DROP INDEX "installments_user_id_idx";

-- DropIndex
DROP INDEX "installments_user_id_invoice_year_invoice_month_idx";

-- DropIndex
DROP INDEX "recurring_transactions_user_id_idx";

-- DropIndex
DROP INDEX "transactions_recurring_transaction_id_idx";

-- DropIndex
DROP INDEX "transactions_user_id_idx";

-- CreateIndex
CREATE INDEX "installments_user_id_invoice_year_invoice_month_status_idx" ON "installments"("user_id", "invoice_year", "invoice_month", "status");

-- CreateIndex
CREATE INDEX "installments_user_id_credit_card_id_invoice_year_invoice_mo_idx" ON "installments"("user_id", "credit_card_id", "invoice_year", "invoice_month", "status");

-- CreateIndex
CREATE UNIQUE INDEX "installments_transaction_id_installment_number_key" ON "installments"("transaction_id", "installment_number");

-- CreateIndex
CREATE INDEX "transactions_user_id_transaction_type_payment_method_purcha_idx" ON "transactions"("user_id", "transaction_type", "payment_method", "purchase_date");

-- AddForeignKey
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_subcategory_id_fkey" FOREIGN KEY ("subcategory_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_subcategory_id_fkey" FOREIGN KEY ("subcategory_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installments" ADD CONSTRAINT "installments_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ensure recurring transactions always carry invoice_start_year and invoice_start_month
-- so the composite unique index cannot be bypassed by PostgreSQL NULL distinctness.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'transactions_recurring_requires_period_check'
      AND conrelid = 'public.transactions'::regclass
  ) THEN
    ALTER TABLE "transactions"
      ADD CONSTRAINT "transactions_recurring_requires_period_check"
      CHECK (
        "recurring_transaction_id" IS NULL
        OR ("invoice_start_year" IS NOT NULL AND "invoice_start_month" IS NOT NULL)
      );
  END IF;
END $$;
