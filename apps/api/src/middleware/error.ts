import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'HttpError';
  }
}

export const notFound = () => new HttpError(404, 'NOT_FOUND', 'Data tidak ditemukan.');

export const conflict = (code: string, message: string) => new HttpError(409, code, message);

/** Prisma's generic unique error becomes a specific, friendly 409. */
export function uniqueConflict(error: unknown, code: string, message: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw conflict(code, message);
  }
  throw error;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.code, message: error.message });
    return;
  }
  console.error('Request failed:', error instanceof Error ? error.name : 'unknown error');
  res.status(500).json({ error: 'INTERNAL_ERROR' });
};
