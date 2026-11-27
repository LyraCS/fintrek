import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from './App.js';

describe('App entry', () => {
  it('renders content without an externally supplied auth provider', () => {
    const html = renderToString(
      createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(App)),
    );
    expect(html).toContain('Memuat sesi');
  });
});
