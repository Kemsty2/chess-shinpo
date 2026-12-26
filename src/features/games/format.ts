import type { GameOutcome, GameSource, TimeClass } from '../../db/database';

const TIME_CLASS_LABELS: Record<TimeClass, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  daily: 'Daily',
  unknown: 'Chess',
};

const GAME_SOURCE_LABELS: Record<GameSource, string> = {
  chesscom: 'Chess.com',
  lichess: 'Lichess',
  pgn: 'PGN import',
};

export function formatGameSource(source?: GameSource): string {
  return GAME_SOURCE_LABELS[source ?? 'chesscom'];
}

export function formatTimeClass(timeClass: TimeClass): string {
  return TIME_CLASS_LABELS[timeClass];
}

export function formatOutcomeLabel(outcome: GameOutcome): string {
  if (outcome === 'win') return 'Win';
  if (outcome === 'loss') return 'Loss';
  return 'Draw';
}

export function formatOutcomeLetter(outcome: GameOutcome): string {
  if (outcome === 'win') return 'W';
  if (outcome === 'loss') return 'L';
  return 'D';
}

export function formatGameDate(endTimeSeconds: number): string {
  if (!Number.isFinite(endTimeSeconds) || endTimeSeconds <= 0) return 'Unknown date';
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(endTimeSeconds * 1000));
}

export function formatTimeControl(timeControl: string): string {
  const value = timeControl.trim();
  if (value === '') return '';
  if (value.includes('/')) return 'Daily';

  const match = /^(\d+)(?:\+(\d+))?$/.exec(value);
  if (!match) return value;

  const base = Number(match[1]);
  const increment = match[2] === undefined ? 0 : Number(match[2]);

  if (increment > 0) {
    const minutes = base / 60;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}+${increment}`;
  }

  if (base < 60) return `${base} sec`;
  const minutes = base / 60;
  return `${Number.isInteger(minutes) ? minutes : Math.round(minutes)} min`;
}

export function formatDateTime(timestampMs: number): string {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestampMs));
}

export function formatLastSynced(timestampMs: number | null): string {
  return timestampMs ? `Last synced ${formatDateTime(timestampMs)}` : 'Not synced yet';
}

export function monthLabelFromArchiveUrl(archiveUrl: string): string {
  const parts = archiveUrl.split('/').filter(Boolean);
  const month = parts[parts.length - 1];
  const year = parts[parts.length - 2];
  if (!year || !month || !/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) return 'month';
  return `${year}-${month}`;
}
