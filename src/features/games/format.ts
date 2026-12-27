import type { GameOutcome, GameSource, TimeClass } from '../../db/database';
import { getLocale, t } from '../../i18n';

export function formatGameSource(source?: GameSource): string {
  switch (source) {
    case 'lichess':
      return t('games.format.source.lichess');
    case 'pgn':
      return t('games.format.source.pgn');
    case 'chesscom':
    default:
      return t('games.format.source.chesscom');
  }
}

export function formatTimeClass(timeClass: TimeClass): string {
  switch (timeClass) {
    case 'bullet':
      return t('games.format.timeClass.bullet');
    case 'blitz':
      return t('games.format.timeClass.blitz');
    case 'rapid':
      return t('games.format.timeClass.rapid');
    case 'daily':
      return t('games.format.timeClass.daily');
    case 'unknown':
    default:
      return t('games.format.timeClass.unknown');
  }
}

export function formatOutcomeLabel(outcome: GameOutcome): string {
  if (outcome === 'win') return t('games.format.outcome.label.win');
  if (outcome === 'loss') return t('games.format.outcome.label.loss');
  return t('games.format.outcome.label.draw');
}

export function formatOutcomeLetter(outcome: GameOutcome): string {
  if (outcome === 'win') return t('games.format.outcome.letter.win');
  if (outcome === 'loss') return t('games.format.outcome.letter.loss');
  return t('games.format.outcome.letter.draw');
}

function dateLocale(): string {
  return getLocale() === 'fr' ? 'fr-FR' : 'en';
}

export function formatGameDate(endTimeSeconds: number): string {
  if (!Number.isFinite(endTimeSeconds) || endTimeSeconds <= 0) {
    return t('games.format.unknownDate');
  }
  return new Intl.DateTimeFormat(dateLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(endTimeSeconds * 1000));
}

export function formatTimeControl(timeControl: string): string {
  const value = timeControl.trim();
  if (value === '') return '';
  if (value.includes('/')) return t('games.format.daily');

  const match = /^(\d+)(?:\+(\d+))?$/.exec(value);
  if (!match) return value;

  const base = Number(match[1]);
  const increment = match[2] === undefined ? 0 : Number(match[2]);

  if (increment > 0) {
    const minutes = base / 60;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}+${increment}`;
  }

  if (base < 60) return t('games.format.seconds', { value: base });
  const minutes = base / 60;
  return t('games.format.minutes', {
    value: Number.isInteger(minutes) ? minutes : Math.round(minutes),
  });
}

export function formatDateTime(timestampMs: number): string {
  return new Intl.DateTimeFormat(dateLocale(), {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestampMs));
}

export function formatLastSynced(timestampMs: number | null): string {
  return timestampMs
    ? t('games.format.lastSynced', { date: formatDateTime(timestampMs) })
    : t('games.format.notSyncedYet');
}

export function monthLabelFromArchiveUrl(archiveUrl: string): string {
  const parts = archiveUrl.split('/').filter(Boolean);
  const month = parts[parts.length - 1];
  const year = parts[parts.length - 2];
  if (!year || !month || !/^\d{4}$/.test(year) || !/^\d{2}$/.test(month)) {
    return t('games.format.archiveMonth');
  }
  return `${year}-${month}`;
}
