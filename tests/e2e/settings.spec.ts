import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('settings page saves analysis defaults and appearance preferences', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page).toHaveTitle('Settings · Chess Shinpo');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Analysis defaults' })).toBeVisible();

  await page.getByRole('button', { name: 'Deep · depth 18' }).click();
  await expect(page.getByRole('button', { name: 'Deep · depth 18' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Analysis defaults saved.')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Deep · depth 18' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByLabel('Inaccuracy').fill('30');
  await page.getByLabel('Mistake').fill('20');
  await page.getByLabel('Blunder').fill('10');
  await page.getByRole('button', { name: 'Save thresholds' }).click();
  await expect(page.getByRole('alert')).toContainText('Thresholds must increase');

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('backup export, import confirmation and clear local data work end to end', async ({
  page,
}) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Backup & restore' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^chess-shinpo-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const filePath = await download.path();
  const exported = JSON.parse(await readFile(filePath, 'utf8')) as {
    app: string;
    schemaVersion: number;
    data: { games: unknown[] };
  };
  expect(exported.app).toBe('chess-shinpo');
  expect(exported.schemaVersion).toBe(1);
  expect(exported.data.games).toEqual([]);
  await expect(page.getByText('Backup exported — 0 games, 0 puzzles.')).toBeVisible();

  await page.getByLabel('Choose backup file').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('not json'),
  });
  await expect(page.getByRole('alert')).toContainText('That file is not valid JSON.');

  const backup = {
    app: 'chess-shinpo',
    schemaVersion: 1,
    exportedAt: '2026-12-25T10:00:00.000Z',
    data: {
      profile: [],
      games: [],
      syncMonths: [],
      analyses: [],
      moveEvals: [],
      puzzles: [],
      reviewEvents: [],
      settings: [],
    },
  };
  const backupPayload = {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  };

  await page.getByLabel('Choose backup file').setInputFiles(backupPayload);
  await expect(page.getByRole('dialog', { name: 'Import backup?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.getByLabel('Choose backup file').setInputFiles(backupPayload);
  await page.getByRole('button', { name: 'Replace local data' }).click();
  await expect(page.getByText('Backup imported — 0 games, 0 puzzles.')).toBeVisible();

  await page.getByRole('button', { name: 'Clear all local data' }).click();
  const clearDialog = page.getByRole('dialog', { name: 'Clear all local data?' });
  await expect(clearDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(clearDialog).toBeHidden();

  await page.getByRole('button', { name: 'Clear all local data' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('All local data cleared.')).toBeVisible();
});
