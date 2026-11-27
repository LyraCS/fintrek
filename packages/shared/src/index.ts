import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(8).max(128);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/** The same rule used by the PDF parser, so DB and API fingerprints agree. */
export function normalizeDescription(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export type Fingerprint = {
  accountId: string;
  date: string;
  amount: bigint;
  normalizedDescription: string;
};

/** Key for an in-memory count map; the DB index uses the individual columns. */
export function fingerprintKey(value: Fingerprint): string {
  return [value.accountId, value.date, value.amount.toString(), value.normalizedDescription].join(
    '|',
  );
}

// Phase 3 CRUD contracts. Query objects are allowlists: Zod strips unknown keys,
// so an arbitrary sort/filter field can never reach a Prisma `where` or `orderBy`.
export const idSchema = z.string().uuid();
export const accountTypeSchema = z.enum(['BANK', 'EWALLET', 'CASH']);
export const categoryKindSchema = z.enum(['INCOME', 'EXPENSE']);
export const transactionTypeSchema = z.enum(['INCOME', 'EXPENSE', 'TRANSFER']);

/** Money crosses JSON as a decimal string; BigInt never reaches JSON.stringify. */
export const amountSchema = z
  .string()
  .regex(/^\d+$/, 'Amount must be whole rupiah')
  .transform((value) => BigInt(value))
  .refine((value) => value > BigInt(0), 'Amount must be positive');

export const nonNegativeAmountSchema = z
  .string()
  .regex(/^\d+$/, 'Amount must be non-negative whole rupiah')
  .transform((value) => BigInt(value));

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  });

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM');

/** Current YYYY-MM in Asia/Jakarta without local-TZ drift. */
export function currentJakartaMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')!.value;
  const month = parts.find((part) => part.type === 'month')!.value;
  return `${year}-${month}`;
}

/** UTC midnight DATE bounds [start, endExclusive) for a YYYY-MM month. */
export function monthBounds(month: string): { start: Date; endExclusive: Date } {
  const [year, m] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, m - 1, 1));
  const endExclusive = new Date(Date.UTC(year, m, 1));
  return { start, endExclusive };
}

const nameSchema = z.string().trim().min(1).max(80);

export const createAccountSchema = z.object({ name: nameSchema, type: accountTypeSchema });
export const updateAccountSchema = createAccountSchema.partial();

export const createCategorySchema = z.object({
  name: nameSchema,
  kind: categoryKindSchema,
  color: z.string().max(7).nullish(),
});
export const updateCategorySchema = z.object({
  name: nameSchema.optional(),
  color: z.string().max(7).nullish(),
});

export const createTransactionSchema = z
  .object({
    type: transactionTypeSchema,
    amount: amountSchema,
    date: dateSchema,
    description: nameSchema,
    accountId: idSchema,
    destinationAccountId: idSchema.nullish(),
    categoryId: idSchema.nullish(),
  })
  .refine(
    (value) =>
      value.type === 'TRANSFER'
        ? Boolean(value.destinationAccountId) && value.destinationAccountId !== value.accountId
        : value.destinationAccountId == null,
    { message: 'Transfers need a different destination account; other types need none' },
  );
export const updateTransactionSchema = z.object({
  type: transactionTypeSchema.optional(),
  amount: amountSchema.optional(),
  date: dateSchema.optional(),
  description: nameSchema.optional(),
  accountId: idSchema.optional(),
  destinationAccountId: idSchema.nullish(),
  categoryId: idSchema.nullish(),
});

export const createRuleSchema = z.object({ keyword: nameSchema, categoryId: idSchema });
export const updateRuleSchema = createRuleSchema.partial();

// Phase 5 budget & dashboard contracts.
export const upsertBudgetSchema = z.object({
  categoryId: idSchema,
  month: monthSchema,
  amount: amountSchema,
});
export const budgetQuerySchema = z.object({
  month: monthSchema.optional(),
});
export const dashboardMonthQuerySchema = z.object({
  month: monthSchema.optional(),
});
export const dashboardTrendQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
  month: monthSchema.optional(),
});

export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
};
export const idParamSchema = z.object({ id: idSchema });
export const listQuerySchema = z.object(pagination);
export const categoryQuerySchema = listQuerySchema.extend({ kind: categoryKindSchema.optional() });
export const transactionQuerySchema = listQuerySchema.extend({
  accountId: idSchema.optional(),
  categoryId: idSchema.optional(),
  type: transactionTypeSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  sort: z.enum(['date', 'amount', 'createdAt']).default('date'),
  order: z.enum(['asc', 'desc']).default('desc'),
  // Boolean filters are optional for import-review flags.
  possibleDuplicate: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export type AccountInput = z.infer<typeof createAccountSchema>;
export type CategoryInput = z.infer<typeof createCategorySchema>;
export type TransactionInput = z.infer<typeof createTransactionSchema>;
export type TransactionUpdateInput = z.infer<typeof updateTransactionSchema>;
export type RuleInput = z.infer<typeof createRuleSchema>;

// Phase 4 import contracts. Parse output and confirm input are both validated
// here so the browser can never hand the API a row shape it did not expect.
const importRowBase = {
  clientId: z.string().min(1).max(64),
  type: transactionTypeSchema,
  date: dateSchema,
  description: z.string().trim().min(1).max(300),
  accountId: idSchema,
  destinationAccountId: idSchema.nullable(),
  categoryId: idSchema.nullable(),
  selected: z.boolean(),
  possibleDuplicate: z.boolean(),
  needsAttention: z.boolean(),
  needsReview: z.boolean(),
  issue: z.string().max(300).nullable(),
  sourceLine: z.number().int().nonnegative(),
  suggestedCategoryId: idSchema.nullable(),
  parsedExistingCount: z.number().int().nonnegative().default(0),
};

export const parsedRowSchema = z.object({
  ...importRowBase,
  amount: z.string().nullable(),
  direction: z.enum(['DB', 'CR']),
  balance: z.string().nullable(),
});

export const parsedImportSchema = z.object({
  accountId: idSchema,
  period: z.object({ month: z.number().int(), year: z.number().int() }).nullable(),
  openingBalance: z.string().nullable(),
  closingBalance: z.string().nullable(),
  creditTotal: z.string().nullable().default(null),
  creditCount: z.number().int().nonnegative().nullable().default(null),
  debitTotal: z.string().nullable().default(null),
  debitCount: z.number().int().nonnegative().nullable().default(null),
  warnings: z.array(
    z.object({
      kind: z.enum(['parse', 'reconciliation']),
      message: z.string(),
    }),
  ),
  unparsedCount: z.number().int().nonnegative(),
  rows: z.array(parsedRowSchema),
});

export const statementSummaryInputSchema = z.object({
  month: monthSchema,
  openingBalance: nonNegativeAmountSchema,
  closingBalance: nonNegativeAmountSchema,
  creditTotal: nonNegativeAmountSchema.default(BigInt(0)),
  creditCount: z.number().int().nonnegative().default(0),
  debitTotal: nonNegativeAmountSchema.default(BigInt(0)),
  debitCount: z.number().int().nonnegative().default(0),
});

// A null amount (non-integer rupiah) can never be confirmed; the UI must fix it.
export const confirmRowSchema = z
  .object({ ...importRowBase, amount: amountSchema })
  .refine(
    (row) =>
      row.type === 'TRANSFER'
        ? row.destinationAccountId !== null &&
          row.destinationAccountId !== row.accountId &&
          row.categoryId === null
        : row.destinationAccountId === null,
    { message: 'Transfer needs a different destination; other types need none' },
  );

export const confirmImportSchema = z.object({
  accountId: idSchema,
  rows: z.array(confirmRowSchema).max(500),
  statementSummary: statementSummaryInputSchema.optional(),
});

export type ParsedRow = z.infer<typeof parsedRowSchema>;
export type ParsedImport = z.infer<typeof parsedImportSchema>;

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Groceries',
  'Transport',
  'Food & Drink',
  'Shopping',
  'Bills',
  'Health',
  'Other Expense',
] as const;

export const DEFAULT_INCOME_CATEGORIES = ['Salary', 'Other Income'] as const;
