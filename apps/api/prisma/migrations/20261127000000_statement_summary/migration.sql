-- CreateTable
CREATE TABLE "StatementSummary" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "month" DATE NOT NULL,
    "openingBalance" BIGINT NOT NULL,
    "closingBalance" BIGINT NOT NULL,
    "creditTotal" BIGINT NOT NULL DEFAULT 0,
    "creditCount" INTEGER NOT NULL DEFAULT 0,
    "debitTotal" BIGINT NOT NULL DEFAULT 0,
    "debitCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StatementSummary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StatementSummary_userId_month_idx" ON "StatementSummary"("userId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "StatementSummary_userId_accountId_month_key" ON "StatementSummary"("userId", "accountId", "month");

-- AddForeignKey
ALTER TABLE "StatementSummary" ADD CONSTRAINT "StatementSummary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatementSummary" ADD CONSTRAINT "StatementSummary_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written CHECK constraint (Prisma schema cannot express this).
ALTER TABLE "StatementSummary" ADD CONSTRAINT "StatementSummary_non_negative_check" CHECK (
  "openingBalance" >= 0
  AND "closingBalance" >= 0
  AND "creditTotal" >= 0
  AND "debitTotal" >= 0
  AND "creditCount" >= 0
  AND "debitCount" >= 0
);
