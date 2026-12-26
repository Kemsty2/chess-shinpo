import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

describe('document metadata and PWA shortcuts', () => {
  it('includes Open Graph and Twitter preview tags', () => {
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    for (const tag of [
      'property="og:type"',
      'property="og:title"',
      'property="og:description"',
      'name="twitter:card"',
      'name="twitter:title"',
      'name="twitter:description"',
    ]) {
      expect(html).toContain(tag);
    }
  });

  it('registers the Lessons PWA shortcut', () => {
    const config = readFileSync(resolve(root, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(/name:\s*'Lessons'[\s\S]*?url:\s*'\/lessons'/);
  });
});
