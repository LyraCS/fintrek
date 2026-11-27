export type AuthUser = { id: string; email: string; createdAt?: string };

export type Account = { id: string; name: string; type: 'BANK' | 'EWALLET' | 'CASH'; createdAt: string };
export type Category = {
  id: string;
  name: string;
  kind: 'INCOME' | 'EXPENSE';
  isDefault: boolean;
  color: string | null;
  createdAt: string;
};
export type Transaction = {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: string;
  date: string;
  description: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  possibleDuplicate: boolean;
  createdAt: string;
};
export type KeywordRule = { id: string; keyword: string; categoryId: string; createdAt: string };
export type ListResponse<T> = { items: T[]; limit: number; offset: number };

export type BudgetProgressItem = {
  id: string;
  categoryId: string;
  categoryName: string;
  month: string;
  limit: string;
  spent: string;
  remaining: string;
  percent: number;
  overBudget: boolean;
};

export type DashboardSummary = {
  month: string;
  income: string;
  expense: string;
  net: string;
};

export type DashboardTrend = {
  months: number;
  endMonth: string;
  items: Array<{
    month: string;
    income: string;
    expense: string;
    net: string;
  }>;
};

export type DashboardCategories = {
  month: string;
  totalExpense: string;
  items: Array<{
    categoryId: string | null;
    categoryName: string;
    color: string | null;
    total: string;
    percent: number;
  }>;
};

export type StatementSummaryItem = {
  id: string;
  accountId: string;
  accountName: string;
  month: string;
  openingBalance: string;
  closingBalance: string;
  creditTotal: string;
  creditCount: number;
  debitTotal: string;
  debitCount: number;
};

export type ParsedImport = {
  accountId: string;
  period: { month: number; year: number } | null;
  openingBalance: string | null;
  closingBalance: string | null;
  creditTotal: string | null;
  creditCount: number | null;
  debitTotal: string | null;
  debitCount: number | null;
  warnings: Array<{ kind: 'parse' | 'reconciliation'; message: string }>;
  unparsedCount: number;
  rows: Array<{
    clientId: string;
    type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    amount: string | null;
    date: string;
    description: string;
    accountId: string;
    destinationAccountId: string | null;
    categoryId: string | null;
    selected: boolean;
    possibleDuplicate: boolean;
    needsAttention: boolean;
    needsReview: boolean;
    issue: string | null;
    sourceLine: number;
    suggestedCategoryId: string | null;
    parsedExistingCount: number;
    direction: 'DB' | 'CR';
    balance: string | null;
  }>;
};

async function failure(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
  return new ApiError(response.status, body.error ?? 'UNKNOWN_ERROR', body.message);
}

/** Multipart and blob responses bypass the JSON helper; the caller sets no Content-Type. */
export async function apiForm<T>(path: string, form: FormData): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method: 'POST', body: form, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }
  if (!response.ok) throw await failure(response);
  return response.json() as Promise<T>;
}

export async function apiBlob(path: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }
  if (!response.ok) throw await failure(response);
  return response.blob();
}

const FRIENDLY_ERRORS: Record<string, string> = {
  PDF_PASSWORD_REQUIRED: 'PDF ini dilindungi kata sandi. Masukkan kata sandinya.',
  PDF_PASSWORD_INVALID: 'Kata sandi PDF salah. Periksa kembali lalu coba lagi.',
  PDF_UNREADABLE: 'Berkas PDF rusak atau tidak dapat dibaca.',
  FORMAT_NOT_RECOGNIZED: 'Format PDF tidak dikenali sebagai e-Statement BCA berbasis teks.',
  INVALID_PDF: 'Berkas bukan PDF. Pilih e-Statement PDF berbasis teks.',
  INVALID_UPLOAD: 'Berkas tidak valid atau melebihi batas ukuran.',
  VALIDATION_ERROR: 'Data yang dikirim tidak valid. Periksa kembali isian Anda.',
  TOO_MANY_REQUESTS: 'Terlalu banyak percobaan. Coba lagi beberapa menit.',
  NETWORK_ERROR: 'Tidak dapat terhubung ke server. Periksa koneksi Anda.',
  NOT_FOUND: 'Data tidak ditemukan.',
  UNAUTHORIZED: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail ?? FRIENDLY_ERRORS[error.code] ?? 'Terjadi kesalahan. Coba lagi.';
  }
  return 'Terjadi kesalahan. Coba lagi.';
}

/** A response from a different API can otherwise crash the dashboard render. */
export function parseAuthUser(value: unknown): AuthUser {
  const candidate = value as Partial<AuthUser> | null;
  if (
    typeof candidate !== 'object' ||
    candidate === null ||
    typeof candidate.id !== 'string' ||
    typeof candidate.email !== 'string'
  ) {
    throw new ApiError(0, 'INVALID_AUTH_RESPONSE');
  }
  return candidate as AuthUser;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public detail?: string,
  ) {
    super(detail ?? code);
    this.name = 'ApiError';
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new ApiError(response.status, body.error ?? 'UNKNOWN_ERROR', body.message);
  }
  return response.json() as Promise<T>;
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'INVALID_CREDENTIALS':
        return 'Email atau kata sandi salah.';
      case 'EMAIL_TAKEN':
        return 'Email sudah terdaftar. Gunakan email lain atau masuk.';
      case 'VALIDATION_ERROR':
        return 'Periksa kembali email dan kata sandi Anda.';
      case 'TOO_MANY_REQUESTS':
        return 'Terlalu banyak percobaan. Coba lagi beberapa menit.';
      case 'NETWORK_ERROR':
        return 'Tidak dapat terhubung ke server. Periksa koneksi Anda.';
      case 'INVALID_AUTH_RESPONSE':
        return 'Data akun tidak dikenali. Periksa server API lalu coba lagi.';
      default:
        return 'Terjadi kesalahan. Coba lagi.';
    }
  }
  return 'Terjadi kesalahan. Coba lagi.';
}
