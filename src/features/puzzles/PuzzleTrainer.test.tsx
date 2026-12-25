import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makePuzzle } from '../../test/fixtures/puzzles';
import { PuzzleTrainer } from './PuzzleTrainer';

describe('PuzzleTrainer', () => {
  it('handles selection changes and clearing without submitting', async () => {
    const user = userEvent.setup();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'e7, black pawn' }));
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'a4, empty' }));
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.queryByRole('heading', { name: 'Correct' })).not.toBeInTheDocument();
  });

  it('surfaces save failures and lets the learner retry', async () => {
    const user = userEvent.setup();
    const onReview = vi
      .fn()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue(undefined);
    const onNext = vi.fn();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle({ moveNumber: 5 })}
        index={1}
        total={3}
        onReview={onReview}
        onNext={onNext}
      />,
    );

    expect(screen.getByText('Puzzle 2 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save this review. Your progress was not recorded.',
    );
    expect(onReview).toHaveBeenCalledWith('solved');
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry save' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(onReview).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: 'Next puzzle' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('saves failures for unknown moves and shows the right next label', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const onNext = vi.fn();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={onReview}
        onNext={onNext}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show best move' }));
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('failed'));
    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(onNext).toHaveBeenCalledTimes(1);

    expect(screen.getByText('Best move: 5. d4')).toBeInTheDocument();
  });
});
