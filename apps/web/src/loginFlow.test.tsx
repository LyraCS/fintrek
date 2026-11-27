// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

let root: Root | null = null;

afterEach(() => {
  root?.unmount();
  root = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('login flow', () => {
  it('shows the dashboard after a successful login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/auth/me') && !init?.method) {
          return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/auth/login')) {
          return new Response(JSON.stringify({ id: 'u1', email: 'demo@fintrack.local' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/dashboard/summary')) {
          return new Response(JSON.stringify({ month: '2026-11', income: '0', expense: '0', net: '0' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/dashboard/trend')) {
          return new Response(JSON.stringify({ months: 6, endMonth: '2026-11', items: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/dashboard/categories')) {
          return new Response(JSON.stringify({ month: '2026-11', totalExpense: '0', items: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/dashboard/budgets')) {
          return new Response(JSON.stringify({ month: '2026-11', items: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/api/dashboard/statements')) {
          return new Response(JSON.stringify({ month: '2026-11', items: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>,
      );
    });

    await act(async () => {
      setInput(container.querySelector('input[name="email"]')!, 'demo@fintrack.local');
      setInput(container.querySelector('input[name="password"]')!, 'Demo1234!');
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
      expect(container.textContent).toContain('Halo, demo');
    });

    expect(container.textContent).toContain('Halo, demo');
    expect(container.textContent).toContain('Belum ada transaksi');
  });

  it('shows an error instead of a blank page when login returns an unknown shape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/auth/me') && !init?.method) {
          return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/auth/login')) {
          return new Response(JSON.stringify({ id: 'u1' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>,
      );
    });
    await act(async () => {
      setInput(container.querySelector('input[name="email"]')!, 'demo@fintrack.local');
      setInput(container.querySelector('input[name="password"]')!, 'Demo1234!');
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    });

    expect(container.textContent).toContain('Data akun tidak dikenali');
    expect(container.textContent).toContain('Masuk');
  });
});
