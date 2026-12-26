import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatGameDate,
  formatGameSource,
  formatLastSynced,
  formatOutcomeLabel,
  formatOutcomeLetter,
  formatTimeClass,
  formatTimeControl,
  monthLabelFromArchiveUrl,
} from './format';

describe('format helpers', () => {
  it('formats time classes', () => {
    expect(formatTimeClass('bullet')).toBe('Bullet');
    expect(formatTimeClass('blitz')).toBe('Blitz');
    expect(formatTimeClass('rapid')).toBe('Rapid');
    expect(formatTimeClass('daily')).toBe('Daily');
    expect(formatTimeClass('unknown')).toBe('Chess');
  });

  it('formats game source labels with a chess.com fallback for legacy rows', () => {
    expect(formatGameSource('chesscom')).toBe('Chess.com');
    expect(formatGameSource('lichess')).toBe('Lichess');
    expect(formatGameSource('pgn')).toBe('PGN import');
    expect(formatGameSource(undefined)).toBe('Chess.com');
  });

  it('formats outcome labels and letters', () => {
    expect(formatOutcomeLabel('win')).toBe('Win');
    expect(formatOutcomeLabel('loss')).toBe('Loss');
    expect(formatOutcomeLabel('draw')).toBe('Draw');
    expect(formatOutcomeLetter('win')).toBe('W');
    expect(formatOutcomeLetter('loss')).toBe('L');
    expect(formatOutcomeLetter('draw')).toBe('D');
  });

  it('formats game dates', () => {
    expect(formatGameDate(0)).toBe('Unknown date');
    expect(formatGameDate(Number.NaN)).toBe('Unknown date');
    expect(formatGameDate(-10)).toBe('Unknown date');
    const ts = 1767225600;
    expect(formatGameDate(ts)).toBe(
      new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(ts * 1000),
      ),
    );
  });

  it('formats time controls', () => {
    expect(formatTimeControl('')).toBe('');
    expect(formatTimeControl('   ')).toBe('');
    expect(formatTimeControl('600')).toBe('10 min');
    expect(formatTimeControl('60')).toBe('1 min');
    expect(formatTimeControl('30')).toBe('30 sec');
    expect(formatTimeControl('90')).toBe('2 min');
    expect(formatTimeControl('180+2')).toBe('3+2');
    expect(formatTimeControl('90+1')).toBe('1.5+1');
    expect(formatTimeControl('180+0')).toBe('3 min');
    expect(formatTimeControl('1/259200')).toBe('Daily');
    expect(formatTimeControl('custom')).toBe('custom');
  });

  it('formats date times and last synced labels', () => {
    const ts = Date.UTC(2026, 11, 25, 10, 30);
    expect(formatDateTime(ts)).toBe(
      new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(ts)),
    );
    expect(formatLastSynced(null)).toBe('Not synced yet');
    expect(formatLastSynced(ts)).toContain('Last synced ');
  });

  it('extracts month labels from archive URLs', () => {
    expect(monthLabelFromArchiveUrl('https://api.chess.com/pub/player/a/games/2026/12')).toBe(
      '2026-12',
    );
    expect(monthLabelFromArchiveUrl('https://api.chess.com/pub/player/a/games/abc/12')).toBe(
      'month',
    );
    expect(monthLabelFromArchiveUrl('https://api.chess.com')).toBe('month');
  });
});
