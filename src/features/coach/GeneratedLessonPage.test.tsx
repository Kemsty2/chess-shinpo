import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetI18n } from '../../i18n';
import { db } from '../../db/database';
import { makeCoachLesson, makeGeneratedPuzzle } from '../../test/fixtures/puzzles';
import { GeneratedLessonPage } from './GeneratedLessonPage';

function LocationMarker() {
  const location = useLocation();
  return <div>{`Location: ${location.pathname}${location.search}`}</div>;
}

async function clearDb() {
  await db.transaction('rw', [db.puzzles, db.coachLessons], async () => {
    await db.puzzles.clear();
    await db.coachLessons.clear();
  });
}

function renderLesson(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lessons/ai/:lessonId" element={<GeneratedLessonPage />} />
        <Route path="/lessons" element={<div>Lessons marker</div>} />
        <Route path="/puzzles/play" element={<LocationMarker />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('GeneratedLessonPage', () => {
  it('shows loading then the generated concept, puzzles and practice action', async () => {
    const user = userEvent.setup();
    await db.coachLessons.put(makeCoachLesson({ id: 'coach:lesson-1' }));
    await db.puzzles.put(
      makeGeneratedPuzzle({ id: 'generated:mate1', lessonId: 'coach:lesson-1' }),
    );
    renderLesson('/lessons/ai/coach%3Alesson-1');

    expect(screen.getByRole('status')).toHaveTextContent('Loading AI lesson…');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Finish the attack' }),
    ).toBeInTheDocument();
    expect(screen.getByText('You miss forced mates.')).toBeInTheDocument();
    expect(screen.getByText('Check every check first.')).toBeInTheDocument();
    expect(screen.getByText('Scan checks.')).toBeInTheDocument();
    expect(screen.getByText('The back rank is weak: Ra8 is checkmate.')).toBeInTheDocument();
    const examples = screen.getByRole('list', { name: 'AI lesson puzzles' });
    expect(within(examples).getByRole('img', { name: 'AI puzzle position 1' })).toBeInTheDocument();
    expect(within(examples).getByText('Back rank mate')).toBeInTheDocument();
    expect(within(examples).getByText('Solution: Ra8#')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Practice these puzzles' }));
    expect(screen.getByText('Location: /puzzles/play?lesson=coach%3Alesson-1')).toBeInTheDocument();
  });

  it('shows localized lesson and puzzle text for the active UI language', async () => {
    resetI18n('fr');
    await db.coachLessons.put(
      makeCoachLesson({
        id: 'coach:lesson-fr',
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
      }),
    );
    await db.puzzles.put(
      makeGeneratedPuzzle({
        id: 'generated:mate-fr',
        lessonId: 'coach:lesson-fr',
        title: 'Back rank mate',
        explanation: 'The back rank is weak: Ra8 is checkmate.',
        translations: {
          en: {
            title: 'Back rank mate',
            explanation: 'The back rank is weak: Ra8 is checkmate.',
          },
          fr: {
            title: 'Mat du couloir',
            explanation: 'La rangée du fond est faible : Ra8 est mat.',
          },
        },
      }),
    );
    renderLesson('/lessons/ai/coach%3Alesson-fr');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Terminer l’attaque' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Vous manquez les mats forcés.')).toBeInTheDocument();
    expect(screen.getByText('Vérifiez d’abord tous les échecs.')).toBeInTheDocument();
    expect(screen.getByText('Passez en revue les échecs.')).toBeInTheDocument();
    expect(screen.getByText('Mat du couloir')).toBeInTheDocument();
    expect(screen.getByText('La rangée du fond est faible : Ra8 est mat.')).toBeInTheDocument();
  });

  it('handles missing lessons and empty lessons', async () => {
    const user = userEvent.setup();
    const { unmount } = renderLesson('/lessons/ai/missing');
    expect(await screen.findByRole('heading', { name: 'Lesson not found' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Back to lessons' })[0]!);
    expect(screen.getByText('Lessons marker')).toBeInTheDocument();
    unmount();

    await db.coachLessons.put(makeCoachLesson({ id: 'empty', title: 'Empty lesson' }));
    renderLesson('/lessons/ai/empty');
    expect(
      await screen.findByRole('heading', { name: 'No puzzles in this lesson' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to lessons' }));
    expect(screen.getByText('Lessons marker')).toBeInTheDocument();
  });
});
