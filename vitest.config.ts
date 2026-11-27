import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'apps/api/src/**/*.test.ts',
      'apps/web/src/**/*.test.ts',
      'apps/web/src/**/*.test.tsx',
      'packages/shared/src/**/*.test.ts',
    ],
    // Test-only placeholders. No real database or secret is ever used here.
    env: {
      DATABASE_URL: 'postgresql://placeholder:placeholder@localhost:5432/fintrack',
      JWT_SECRET: 'test-only-secret-at-least-32-characters-long',
    },
  },
});
