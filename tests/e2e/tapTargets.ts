import type { Page } from '@playwright/test';

export interface SmallTapTarget {
  tag: string;
  label: string;
  width: number;
  height: number;
}

/** Lists visible interactive controls whose rendered box is smaller than 44x44. */
export async function findSmallTapTargets(page: Page): Promise<SmallTapTarget[]> {
  return page.evaluate(() => {
    const items: SmallTapTarget[] = [];
    const selector = 'a[href], button, input, select, textarea, [role="button"]';
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      if (element.closest('.sr-only')) continue;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width >= 44 && rect.height >= 44) continue;

      const label = (
        element.getAttribute('aria-label') ??
        element.textContent ??
        element.getAttribute('placeholder') ??
        element.getAttribute('name') ??
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 50);
      items.push({
        tag: element.tagName,
        label,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
      });
    }
    return items;
  });
}
