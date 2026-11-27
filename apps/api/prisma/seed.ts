import bcrypt from 'bcryptjs';
import {
  currentJakartaMonth,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  normalizeDescription,
} from '@fintrack/shared';
import { prisma } from '../src/db.js';

/**
 * Public demo data. Every value is fictional; the password is deliberately
 * published in HOW_TO.md and README.md because the demo is public.
 * Dates are computed relative to the current Asia/Jakarta month so the demo
 * never looks empty as time passes.
 */
const DEMO_EMAIL = 'demo@fintrack.local';
const DEMO_PASSWORD = 'Demo1234!';

function shiftMonth(ym: string, delta: number): string {
  const [year, month] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function main() {
  const refresh = process.env.SEED_REFRESH === '1';
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing && !refresh) {
    console.log('Demo user already exists; seed skipped. Set SEED_REFRESH=1 to refresh relative dates.');
    return;
  }
  if (existing && refresh) {
    await prisma.user.delete({ where: { id: existing.id } });
  }

  const m0 = currentJakartaMonth();
  const m1 = shiftMonth(m0, -1);
  const m2 = shiftMonth(m0, -2);
  const m3 = shiftMonth(m0, -3);
  const m4 = shiftMonth(m0, -4);

  const user = await prisma.user.create({
    data: { email: DEMO_EMAIL, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12) },
  });

  await prisma.category.createMany({
    data: [
      ...DEFAULT_EXPENSE_CATEGORIES.map((name) => ({
        userId: user.id,
        name,
        kind: 'EXPENSE' as const,
        isDefault: true,
      })),
      ...DEFAULT_INCOME_CATEGORIES.map((name) => ({
        userId: user.id,
        name,
        kind: 'INCOME' as const,
        isDefault: true,
      })),
    ],
  });

  const categories = await prisma.category.findMany({ where: { userId: user.id } });
  const categoryId = (name: string) => categories.find((item) => item.name === name)!.id;

  const wallet = await prisma.account.create({
    data: { userId: user.id, name: 'Dompet Harian', type: 'EWALLET' },
  });
  const bank = await prisma.account.create({
    data: { userId: user.id, name: 'Rekening Melati', type: 'BANK' },
  });
  await prisma.account.create({ data: { userId: user.id, name: 'Kas Rumah', type: 'CASH' } });

  const sample = async (
    description: string,
    amount: bigint,
    type: 'INCOME' | 'EXPENSE',
    date: string,
    categoryName: string,
  ) =>
    prisma.transaction.create({
      data: {
        userId: user.id,
        type,
        amount,
        date: new Date(date),
        description,
        normalizedDescription: normalizeDescription(description),
        accountId: wallet.id,
        categoryId: categoryId(categoryName),
      },
    });

  // Last 5 months of fictional data relative to today (m4..m0) for dashboard trends & budgets.
  await sample('GAJI PT ANGIN RIBU', 8_000_000n, 'INCOME', `${m4}-01`, 'Salary');
  await sample('BELANJA BULANAN PASAR MAWAR', 950_000n, 'EXPENSE', `${m4}-08`, 'Groceries');
  await sample('TAGIHAN INTERNET', 380_000n, 'EXPENSE', `${m4}-15`, 'Bills');

  await sample('GAJI PT ANGIN RIBU', 8_200_000n, 'INCOME', `${m3}-01`, 'Salary');
  await sample('BELANJA BULANAN PASAR MAWAR', 1_150_000n, 'EXPENSE', `${m3}-05`, 'Groceries');
  await sample('KEDAI KOPI AWAN', 45_000n, 'EXPENSE', `${m3}-14`, 'Food & Drink');
  await sample('TAGIHAN LISTRIK', 420_000n, 'EXPENSE', `${m3}-20`, 'Bills');

  // m2 intentionally has no expense rows to exercise sparse months.
  await sample('GAJI PT ANGIN RIBU', 8_200_000n, 'INCOME', `${m2}-01`, 'Salary');

  await sample('GAJI PT ANGIN RIBU', 8_500_000n, 'INCOME', `${m1}-01`, 'Salary');
  await sample('TRANSPORTASI KOTA', 310_000n, 'EXPENSE', `${m1}-10`, 'Transport');
  await sample('BELANJA BULANAN PASAR MAWAR', 980_000n, 'EXPENSE', `${m1}-15`, 'Groceries');
  await sample('APOTEK SEHAT SELALU', 175_000n, 'EXPENSE', `${m1}-22`, 'Health');

  await sample('GAJI PT ANGIN RIBU', 8_500_000n, 'INCOME', `${m0}-01`, 'Salary');
  await sample('KEDAI KOPI AWAN', 28_000n, 'EXPENSE', `${m0}-02`, 'Food & Drink');
  await sample('TOKO BUKU LINTAS', 85_000n, 'EXPENSE', `${m0}-03`, 'Shopping');
  await sample('PASAR MAWAR', 120_000n, 'EXPENSE', `${m0}-04`, 'Groceries');
  await sample('WARUNG NASI MAWAR', 240_000n, 'EXPENSE', `${m0}-18`, 'Food & Drink');

  // One transfer: excluded from all income/expense totals by its type.
  await prisma.transaction.create({
    data: {
      userId: user.id,
      type: 'TRANSFER',
      amount: 500_000n,
      date: new Date(`${m0}-05`),
      description: 'PINDAH KE REKENING MELATI',
      normalizedDescription: normalizeDescription('PINDAH KE REKENING MELATI'),
      accountId: wallet.id,
      destinationAccountId: bank.id,
    },
  });

  await prisma.budget.create({
    data: {
      userId: user.id,
      categoryId: categoryId('Groceries'),
      month: new Date(`${m0}-01`),
      amount: 600_000n,
    },
  });
  // Over-100% budget example for Food & Drink in current month (268,000 / 200,000 = 134%).
  await prisma.budget.create({
    data: {
      userId: user.id,
      categoryId: categoryId('Food & Drink'),
      month: new Date(`${m0}-01`),
      amount: 200_000n,
    },
  });

  await prisma.keywordRule.create({
    data: { userId: user.id, keyword: 'AWAN', categoryId: categoryId('Food & Drink') },
  });

  console.log(`Seeded fictional demo user ${DEMO_EMAIL}.`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error instanceof Error ? error.name : 'unknown error');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
