import { describe, expect, it } from 'vitest';
import { localizedLessonContent, localizedPuzzleContent } from './content';

const lesson = {
  title: 'Finish the attack',
  summary: 'You miss forced mates.',
  concept: 'Check every check first.',
  tips: ['Scan checks.', 'Verify escapes.'],
  translations: {
    en: {
      title: 'Finish the attack',
      summary: 'You miss forced mates.',
      concept: 'Check every check first.',
      tips: ['Scan checks.', 'Verify escapes.'],
    },
    fr: {
      title: 'Terminer l’attaque',
      summary: 'Vous manquez les mats forcés.',
      concept: 'Vérifiez d’abord tous les échecs.',
      tips: ['Passez en revue les échecs.', 'Vérifiez les cases de fuite.'],
    },
  },
};

describe('localized AI content helpers', () => {
  it('returns the stored translation for the active locale', () => {
    expect(localizedLessonContent(lesson, 'fr')).toMatchObject({
      title: 'Terminer l’attaque',
      tips: ['Passez en revue les échecs.', 'Vérifiez les cases de fuite.'],
    });
    expect(localizedLessonContent(lesson, 'en').title).toBe('Finish the attack');
  });

  it('falls back to primary fields for legacy single-language records', () => {
    const legacyLesson = {
      title: 'Ancienne leçon',
      summary: 'Résumé',
      concept: 'Notion',
      tips: ['Conseil'],
    };
    expect(localizedLessonContent(legacyLesson, 'en')).toEqual({
      title: 'Ancienne leçon',
      summary: 'Résumé',
      concept: 'Notion',
      tips: ['Conseil'],
    });
    expect(localizedPuzzleContent({ title: 'Titre', explanation: 'Explication' }, 'fr')).toEqual({
      title: 'Titre',
      explanation: 'Explication',
    });
  });

  it('localizes generated puzzle text and supports partial translation maps', () => {
    const puzzle = {
      title: 'Back rank mate',
      explanation: 'Ra8 is checkmate.',
      translations: {
        fr: { title: 'Mat du couloir', explanation: 'Ra8 est mat.' },
      },
    };
    expect(localizedPuzzleContent(puzzle, 'fr')).toEqual({
      title: 'Mat du couloir',
      explanation: 'Ra8 est mat.',
    });
    expect(localizedPuzzleContent(puzzle, 'en')).toEqual({
      title: 'Back rank mate',
      explanation: 'Ra8 is checkmate.',
    });
  });
});
