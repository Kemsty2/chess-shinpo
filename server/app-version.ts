import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SHORT_SHA_LENGTH = 7;
const SHA_PATTERN = /^[0-9a-f]{7,40}$/i;
const FALLBACK_VERSION = '0.0.0';
const SHA_ENV_KEYS = ['VERCEL_GIT_COMMIT_SHA', 'GITHUB_SHA'] as const;

export type RunGit = (args: readonly string[]) => string | null;

export interface ReadAppVersionOptions {
  env?: Record<string, string | undefined>;
  runGit?: RunGit;
  readPackageVersion?: () => string | null;
}

function normalizeSha(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!SHA_PATTERN.test(trimmed)) return null;
  return trimmed.slice(0, SHORT_SHA_LENGTH).toLowerCase();
}

function defaultRunGit(args: readonly string[]): string | null {
  try {
    const output = execFileSync('git', [...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return output || null;
  } catch {
    return null;
  }
}

function defaultReadPackageVersion(): string | null {
  try {
    const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'version' in parsed &&
      typeof parsed.version === 'string' &&
      parsed.version.trim().length > 0
    ) {
      return parsed.version.trim();
    }
  } catch {
    // Fall back to a neutral version if package.json cannot be read.
  }
  return null;
}

/**
 * Resolves the app version from the latest `main` commit SHA.
 * On `main` that is HEAD; on other branches it prefers `origin/main`, then
 * the local `main` branch, CI/Vercel commit env vars, and finally HEAD.
 */
export function readAppVersion(options: ReadAppVersionOptions = {}): string {
  const env = options.env ?? process.env;
  const runGit = options.runGit ?? defaultRunGit;
  const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD'])?.trim();
  const refs = branch === 'main' ? ['HEAD'] : ['refs/remotes/origin/main', 'refs/heads/main'];

  for (const ref of refs) {
    const sha = normalizeSha(runGit(['rev-parse', '--short', ref]));
    if (sha) return sha;
  }

  for (const key of SHA_ENV_KEYS) {
    const sha = normalizeSha(env[key]);
    if (sha) return sha;
  }

  const headSha = normalizeSha(runGit(['rev-parse', '--short', 'HEAD']));
  if (headSha) return headSha;

  const readPackageVersion = options.readPackageVersion ?? defaultReadPackageVersion;
  const fallback = readPackageVersion()?.trim();
  return fallback || FALLBACK_VERSION;
}
