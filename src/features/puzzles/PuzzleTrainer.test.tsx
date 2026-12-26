import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('waits for the review save before allowing the next puzzle', async () => {
    const user = userEvent.setup();
    let resolveReview: () => void = () => {};
    const onReview = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveReview = resolve;
        }),
    );
    const onNext = vi.fn();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={2}
        onReview={onReview}
        onNext={onNext}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));

    const next = await screen.findByRole('button', { name: 'Next puzzle' });
    expect(next).toBeDisabled();
    expect(next).toHaveAttribute('aria-busy', 'true');
    await user.click(next);
    expect(onNext).not.toHaveBeenCalled();

    resolveReview();
    await waitFor(() => expect(next).toBeEnabled());
    await user.click(next);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('submits a move when a piece is dragged to a legal square', async () => {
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

    const d2 = screen.getByRole('button', { name: 'd2, white pawn' });
    const d4 = screen.getByRole('button', { name: 'd4, empty' });
    const originalElementFromPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: vi.fn(() => d4),
    });

    fireEvent.pointerDown(d2, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(d2, { pointerId: 1, clientX: 10, clientY: 40 });
    fireEvent.pointerUp(d2, { pointerId: 1, clientX: 10, clientY: 40 });

    expect(await screen.findByRole('heading', { name: 'Correct' })).toBeInTheDocument();
    expect(onReview).toHaveBeenCalledWith('solved');
    if (originalElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', originalElementFromPoint);
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('keeps the dragged piece selected after an illegal drop', () => {
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    const d2 = screen.getByRole('button', { name: 'd2, white pawn' });
    const a4 = screen.getByRole('button', { name: 'a4, empty' });
    const originalElementFromPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: vi.fn(() => a4),
    });

    fireEvent.pointerDown(d2, {
      pointerId: 2,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(d2, { pointerId: 2, clientX: 10, clientY: 40 });
    fireEvent.pointerUp(d2, { pointerId: 2, clientX: 10, clientY: 40 });

    expect(d2).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { name: 'Correct' })).not.toBeInTheDocument();
    if (originalElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', originalElementFromPoint);
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('wires previous and next navigation controls', async () => {
    const user = userEvent.setup();
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={1}
        total={3}
        onReview={vi.fn()}
        onNext={onNext}
        onPrevious={onPrevious}
      />,
    );

    const nav = screen.getByRole('group', { name: 'Puzzle navigation' });
    await user.click(within(nav).getByRole('button', { name: 'Previous' }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    await user.click(within(nav).getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('moves focus to feedback and then to the next puzzle prompt', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const onNext = vi.fn();
    const { rerender } = render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={2}
        onReview={onReview}
        onNext={onNext}
      />,
    );

    expect(screen.getByRole('heading', { name: 'White to play' })).not.toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));

    const feedback = await screen.findByRole('heading', { name: 'Correct' });
    await waitFor(() => expect(feedback).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'd2, white pawn' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Puzzle board with solution arrows' }),
    ).toBeInTheDocument();

    rerender(
      <PuzzleTrainer
        key="next-puzzle"
        puzzle={makePuzzle({ id: 'game-1:11' })}
        index={1}
        total={2}
        onReview={onReview}
        onNext={onNext}
      />,
    );
    expect(screen.getByRole('heading', { name: 'White to play' })).toHaveFocus();
  });
});
