import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface ThemeTokens {
  color: Record<string, string>;
  semantic: Record<string, string>;
}

interface DesignTokens {
  themes: Record<string, ThemeTokens>;
}

const root = process.cwd();
const tokens = JSON.parse(
  readFileSync(resolve(root, 'docs/design/design-tokens.json'), 'utf8'),
) as DesignTokens;

function luminance(hex: string): number {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`Expected a hex color, received ${hex}`);
  const channels = match.slice(1).map((part) => {
    const value = Number.parseInt(part, 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrastRatio(foreground: string, background: string): number {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe('design tokens', () => {
  it.each(Object.entries(tokens.themes))(
    '%s semantic text colors meet WCAG AA on tints and surface-2',
    (_themeName, theme) => {
      const surface2 = theme.color['surface-2'];
      expect(surface2).toBeDefined();
      for (const [key, color] of Object.entries(theme.semantic)) {
        if (key.endsWith('-tint') || key.endsWith('-border')) continue;
        const tint = theme.semantic[`${key}-tint`];
        expect(tint, `${key} needs a matching tint token`).toBeDefined();
        expect(contrastRatio(color, tint!), `${key} on ${key}-tint`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(color, surface2!), `${key} on surface-2`).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('keeps the design and app token stylesheets in sync', () => {
    const design = readFileSync(resolve(root, 'docs/design/tokens.css'), 'utf8');
    const app = readFileSync(resolve(root, 'src/styles/tokens.css'), 'utf8');
    expect(design.replace(/\r\n/g, '\n')).toBe(app.replace(/\r\n/g, '\n'));
  });
});
