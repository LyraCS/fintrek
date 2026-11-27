import type { Account, Budget, Category, KeywordRule, Transaction } from '@prisma/client';
import { prisma } from '../db.js';
import { notFound } from '../middleware/error.js';

// Every lookup carries userId. A row owned by someone else is indistinguishable
// from a missing row, so the API cannot leak its existence.
export async function ownedAccount(userId: string, id: string): Promise<Account> {
  const row = await prisma.account.findFirst({ where: { id, userId } });
  if (!row) throw notFound();
  return row;
}

export async function ownedCategory(userId: string, id: string): Promise<Category> {
  const row = await prisma.category.findFirst({ where: { id, userId } });
  if (!row) throw notFound();
  return row;
}

export async function ownedTransaction(userId: string, id: string): Promise<Transaction> {
  const row = await prisma.transaction.findFirst({ where: { id, userId } });
  if (!row) throw notFound();
  return row;
}

export async function ownedRule(userId: string, id: string): Promise<KeywordRule> {
  const row = await prisma.keywordRule.findFirst({ where: { id, userId } });
  if (!row) throw notFound();
  return row;
}

export async function ownedBudget(userId: string, id: string): Promise<Budget> {
  const row = await prisma.budget.findFirst({ where: { id, userId } });
  if (!row) throw notFound();
  return row;
}

export const accountDTO = (row: Account) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  createdAt: row.createdAt.toISOString(),
});

export const categoryDTO = (row: Category) => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  isDefault: row.isDefault,
  color: row.color,
  createdAt: row.createdAt.toISOString(),
});

export const transactionDTO = (row: Transaction) => ({
  id: row.id,
  type: row.type,
  amount: row.amount.toString(),
  date: row.date.toISOString().slice(0, 10),
  description: row.description,
  accountId: row.accountId,
  destinationAccountId: row.destinationAccountId,
  categoryId: row.categoryId,
  possibleDuplicate: row.possibleDuplicate,
  createdAt: row.createdAt.toISOString(),
});

export const ruleDTO = (row: KeywordRule) => ({
  id: row.id,
  keyword: row.keyword,
  categoryId: row.categoryId,
  createdAt: row.createdAt.toISOString(),
});
