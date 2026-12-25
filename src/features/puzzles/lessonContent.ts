import type { PuzzleTheme } from './types';

export interface ThemeLesson {
  overline: string;
  concept: string;
  tips: string[];
}

export const THEME_LESSONS: Record<PuzzleTheme, ThemeLesson> = {
  missed_mate: {
    overline: 'Finish the attack',
    concept:
      'When a forced mate is on the board, forcing moves usually finish the job. Before choosing a quiet move, scan every check, capture, and threat in the position and calculate the shortest forced line.',
    tips: [
      'List every check and capture first — forcing moves narrow the opponent replies.',
      'If a mate exists, verify the opponent has no escape square, block, or capture.',
    ],
  },
  allowed_mate: {
    overline: 'King safety first',
    concept:
      'One unchecked threat can end the game before your own plan matters. After choosing a candidate move, switch sides for a moment and ask how the opponent would attack your king.',
    tips: [
      'Check whether your king has breathing room before pushing pawns near it.',
      'When the opponent has a forcing check or sacrifice, calculate that reply first.',
    ],
  },
  missed_capture: {
    overline: 'Take the material',
    concept:
      'Free material rarely stays free. Before committing to a plan, check every capture on the board and confirm whether the recapture is real or whether the piece is defended.',
    tips: [
      'Scan all captures after every opponent move — especially pawns and loose pieces.',
      'Before capturing, check for an in-between check or counter-capture.',
    ],
  },
  allowed_capture: {
    overline: 'Mind loose pieces',
    concept:
      'Loose pieces drop off. After each candidate move, ask what your opponent can capture and whether any piece is left undefended or overloaded.',
    tips: [
      'Before moving, check that every piece you leave behind is defended or safe.',
      'Watch for overloaded defenders that are guarding two valuable targets at once.',
    ],
  },
  missed_fork: {
    overline: 'Create double threats',
    concept:
      'A fork wins material by attacking two valuable targets at once. Look for knight jumps and pawn pushes that hit the king and another piece, or two undefended pieces together.',
    tips: [
      'Check knight moves that land on a square attacking two enemy pieces.',
      'Forks are strongest when one target is the king and the other is a queen or rook.',
    ],
  },
  positional: {
    overline: 'Compare candidate moves',
    concept:
      'Strong moves improve pieces, create threats, or fix a weakness. Slow down and compare two or three candidate moves instead of playing the first plausible one.',
    tips: [
      'Ask what each candidate move improves: piece activity, king safety, or pawn structure.',
      'Check the opponent’s best reply before committing to the move.',
    ],
  },
};
