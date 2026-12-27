import { describe, expect, it } from 'vitest';
import { readAppVersion } from './app-version.ts';

const HEAD_SHA = '9bb9f848773ba39fbd6231a5c7edbef597a7bbbf';
const MAIN_SHA = '1234567890abcdef1234567890abcdef12345678';

function gitStub(responses: Record<string, string | null>) {
  return (args: readonly string[]): string | null => responses[args.join(' ')] ?? null;
}

describe('readAppVersion', () => {
  it('uses the current commit when building on main', () => {
    const version = readAppVersion({
      env: {},
      runGit: gitStub({
        'rev-parse --abbrev-ref HEAD': 'main',
        'rev-parse --short HEAD': HEAD_SHA,
      }),
      readPackageVersion: () => '0.1.0',
    });

    expect(version).toBe('9bb9f84');
  });

  it('uses the latest main commit when building another branch', () => {
    const version = readAppVersion({
      env: {},
      runGit: gitStub({
        'rev-parse --abbrev-ref HEAD': 'feat/something',
        'rev-parse --short refs/remotes/origin/main': MAIN_SHA,
        'rev-parse --short refs/heads/main': MAIN_SHA,
        'rev-parse --short HEAD': HEAD_SHA,
      }),
      readPackageVersion: () => '0.1.0',
    });

    expect(version).toBe('1234567');
  });

  it('falls back to the local main branch when origin/main is unavailable', () => {
    const version = readAppVersion({
      env: {},
      runGit: gitStub({
        'rev-parse --abbrev-ref HEAD': 'feat/something',
        'rev-parse --short refs/heads/main': MAIN_SHA,
        'rev-parse --short HEAD': HEAD_SHA,
      }),
      readPackageVersion: () => '0.1.0',
    });

    expect(version).toBe('1234567');
  });

  it('uses CI or Vercel commit shas when git refs are unavailable', () => {
    const vercelVersion = readAppVersion({
      env: { VERCEL_GIT_COMMIT_SHA: MAIN_SHA.toUpperCase() },
      runGit: gitStub({}),
      readPackageVersion: () => '0.1.0',
    });
    const githubVersion = readAppVersion({
      env: { GITHUB_SHA: HEAD_SHA },
      runGit: gitStub({}),
      readPackageVersion: () => '0.1.0',
    });

    expect(vercelVersion).toBe('1234567');
    expect(githubVersion).toBe('9bb9f84');
  });

  it('ignores invalid shas and falls back to the package version', () => {
    const version = readAppVersion({
      env: { VERCEL_GIT_COMMIT_SHA: 'not-a-sha', GITHUB_SHA: '123' },
      runGit: gitStub({ 'rev-parse --short HEAD': 'not-a-sha' }),
      readPackageVersion: () => '0.1.0',
    });

    expect(version).toBe('0.1.0');
  });

  it('returns 0.0.0 when no sha or package version is available', () => {
    const version = readAppVersion({
      env: {},
      runGit: gitStub({}),
      readPackageVersion: () => null,
    });

    expect(version).toBe('0.0.0');
  });
});
