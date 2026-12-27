import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { parsePgn } from '../games/pgn';
import { makeGame, makeGeneratedPuzzle, makePuzzle, START_FEN } from '../../test/fixtures/puzzles';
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
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();
  });

  it('links the current puzzle position to live analysis', () => {
    const puzzle = makePuzzle();
    const props = {
      puzzle,
      index: 0,
      total: 1,
      onReview: vi.fn(),
      onNext: vi.fn(),
    };
    const { unmount } = render(<PuzzleTrainer {...props} />);
    const href = screen.getByRole('link', { name: 'Live analysis' }).getAttribute('href') ?? '';
    const params = new URLSearchParams(href.split('?')[1]);
    expect(href).toMatch(/^\/analysis\?/);
    expect(params.get('fen')).toBe(puzzle.fen);
    expect(params.get('orientation')).toBe('white');
    expect(params.get('from')).toBe('puzzle');
    unmount();

    render(
      <MemoryRouter>
        <PuzzleTrainer {...props} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Live analysis' })).toHaveAttribute('href', href);
  });

  it('simulates the game move before the puzzle position', async () => {
    const game = makeGame();
    const parsed = parsePgn(game.pgn);
    const previous = parsed.moves[7];
    if (!previous) throw new Error('fixture PGN is missing the previous move');
    const { container } = render(
      <PuzzleTrainer
        puzzle={makePuzzle({ ply: 9, fen: previous.fenAfter, moveNumber: 5 })}
        game={game}
        index={0}
        total={1}
        onReview={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Watch the previous move' })).toBeInTheDocument();
    expect(screen.getByText('Opponent plays 4... Nf6.')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Puzzle board before the previous move' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /white pawn/ })).not.toBeInTheDocument();
    expect(container.querySelector('[data-square="g8"]')?.textContent).not.toBe('');
    expect(container.querySelector('[data-square="f6"]')?.textContent).toBe('');

    expect(
      await screen.findByRole('heading', { name: 'White to play' }, { timeout: 2000 }),
    ).toBeInTheDocument();
    expect(container.querySelector('[data-square="g8"]')?.textContent).toBe('');
    expect(container.querySelector('[data-square="f6"]')?.textContent).not.toBe('');
    expect(screen.getByRole('group', { name: 'Puzzle board at 4... Nf6' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toBeInTheDocument();

    const moves = screen.getByRole('group', { name: 'Puzzle moves' });
    expect(within(moves).getByText('4... Nf6')).toBeInTheDocument();
    expect(within(moves).getByRole('button', { name: 'Previous move' })).toBeEnabled();
    expect(within(moves).getByRole('button', { name: 'Next move' })).toBeDisabled();

    await userEvent.setup().click(within(moves).getByRole('button', { name: 'Previous move' }));
    expect(within(moves).getByText('Starting position')).toBeInTheDocument();
    expect(container.querySelector('[data-square="g8"]')?.textContent).not.toBe('');
    expect(container.querySelector('[data-square="f6"]')?.textContent).toBe('');
    expect(within(moves).getByRole('button', { name: 'Next move' })).toBeEnabled();

    await userEvent.setup().click(within(moves).getByRole('button', { name: 'Next move' }));
    expect(within(moves).getByText('4... Nf6')).toBeInTheDocument();
    expect(container.querySelector('[data-square="f6"]')?.textContent).not.toBe('');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Replay previous move' }));
    expect(screen.getByRole('heading', { name: 'Watch the previous move' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'White to play' }, { timeout: 2500 }),
    ).toBeInTheDocument();
  });

  it('announces legal destinations after selecting a piece', async () => {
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
    expect(screen.getByText('Legal moves: d3, d4.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    expect(screen.queryByText('Legal moves: d3, d4.')).not.toBeInTheDocument();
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

    const next = screen.getByRole('button', { name: 'Next puzzle' });
    await waitFor(() => expect(next).toBeEnabled());
    await user.click(next);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('reveals the best move as a failed attempt with the right next label', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const onNext = vi.fn();
    const { container } = render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={onReview}
        onNext={onNext}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show solution' }));
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('failed'));
    expect(document.querySelector('[data-arrow="d2-d4"]')).toHaveAttribute('data-tone', 'best');
    expect(container.querySelector('[data-square="d2"]')?.textContent).toBe('');
    expect(container.querySelector('[data-square="d4"]')?.textContent).not.toBe('');
    expect(screen.getByRole('button', { name: 'Retry puzzle' })).toBeInTheDocument();
    const seeResults = screen.getByRole('button', { name: 'See results' });
    await waitFor(() => expect(seeResults).toBeEnabled());
    await user.click(seeResults);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('shows the solution move on the board after a failed attempt', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={onReview}
        onNext={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'c4, empty' }));
    expect(screen.getByRole('button', { name: 'Show solution' })).toBeInTheDocument();
    expect(container.querySelector('[data-square="c4"]')?.textContent).not.toBe('');

    await user.click(screen.getByRole('button', { name: 'Show solution' }));
    expect(container.querySelector('[data-square="c4"]')?.textContent).toBe('');
    expect(container.querySelector('[data-square="c2"]')?.textContent).not.toBe('');
    expect(container.querySelector('[data-square="d2"]')?.textContent).toBe('');
    expect(container.querySelector('[data-square="d4"]')?.textContent).not.toBe('');
    expect(document.querySelector('[data-arrow="d2-d4"]')).toHaveAttribute('data-tone', 'best');
    expect(screen.getByRole('button', { name: 'Retry puzzle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show solution' })).not.toBeInTheDocument();
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('failed'));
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

  it('moves the piece on a drag and shows success when it is the solution', async () => {
    const onReview = vi.fn().mockResolvedValue(undefined);
    const onNext = vi.fn();
    const { container } = render(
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

    const next = await screen.findByRole('button', { name: 'See results' });
    expect(next).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(container.querySelector('[data-square="d2"]')?.textContent).toBe('');
    expect(container.querySelector('[data-square="d4"]')?.textContent).not.toBe('');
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
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();
    if (originalElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', originalElementFromPoint);
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('wires previous and next puzzle navigation controls', async () => {
    const user = userEvent.setup();
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={1}
        total={3}
        onReview={vi.fn().mockResolvedValue(undefined)}
        onNext={onNext}
        onPrevious={onPrevious}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous puzzle' }));
    expect(onPrevious).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    const next = await screen.findByRole('button', { name: 'Next puzzle' });
    await waitFor(() => expect(next).toBeEnabled());
    await user.click(next);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('shows Retry puzzle on a wrong move, moves the piece, resets and shows Next puzzle on solve', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={onReview}
        onNext={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'c4, empty' }));

    expect(screen.getByRole('button', { name: 'Retry puzzle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show solution' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Puzzle board after your move' })).toBeInTheDocument();
    expect(container.querySelector('[data-square="c4"]')?.textContent).not.toBe('');
    expect(container.querySelector('[data-arrow]')).toBeNull();
    const actions = screen.getByRole('group', { name: 'Puzzle actions' });
    expect(within(actions).getByRole('button', { name: 'Retry puzzle' })).toBeInTheDocument();
    expect(within(actions).getByRole('button', { name: 'Show solution' })).toBeInTheDocument();
    const feedbackHeading = screen.getByRole('heading', { name: 'Not quite — try again' });
    expect(feedbackHeading).toHaveFocus();
    expect(screen.getByText('You played 5. c4. That is not the best move.')).toBeInTheDocument();
    const failedBoard = screen.getByRole('img', { name: 'Puzzle board after your move' });
    // Feedback follows the board in flow so mobile layouts never push the
    // interactive board under fixed controls when feedback appears.
    expect(
      failedBoard.compareDocumentPosition(feedbackHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(onReview).not.toHaveBeenCalled();

    // The board stays on the failed position until the learner retries.
    await user.click(screen.getByRole('button', { name: 'Retry puzzle' }));
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(container.querySelector('[data-square="c4"]')?.textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Show solution' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'See results' })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Correct!' })).toHaveFocus();
    expect(screen.getByText('A capture was available. Best was 5. d4.')).toBeInTheDocument();
    expect(onReview).toHaveBeenCalledTimes(1);
    expect(onReview).toHaveBeenCalledWith('solved');
  });

  it('keeps a revealed puzzle marked as missed when retried and solved', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const onAnswer = vi.fn();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={2}
        onAnswer={onAnswer}
        onReview={onReview}
        onNext={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show solution' }));
    expect(await screen.findByRole('heading', { name: 'Best move: 5. d4' })).toHaveFocus();
    expect(screen.getByText('A capture was available. Best was 5. d4.')).toBeInTheDocument();
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('failed'));
    expect(onAnswer).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Retry puzzle' }));
    expect(screen.getByRole('heading', { name: 'White to play' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));

    expect(screen.getByRole('heading', { name: 'Solved on retry' })).toBeInTheDocument();
    expect(
      screen.getByText(/stays marked as missed and will return for review/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next puzzle' })).toBeInTheDocument();
    expect(onReview).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it('navigates the moves played on the puzzle', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={1}
        onReview={onReview}
        onNext={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'See results' })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();

    const nav = screen.getByRole('group', { name: 'Puzzle moves' });
    expect(within(nav).getByText('5. d4')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(nav).getByRole('button', { name: 'Previous move' })).toBeEnabled(),
    );
    expect(within(nav).getByRole('button', { name: 'Next move' })).toBeDisabled();
    expect(screen.getByRole('img', { name: 'Puzzle board at 5. d4' })).toBeInTheDocument();
    expect(container.querySelector('[data-square="d4"]')?.textContent).not.toBe('');

    await user.click(within(nav).getByRole('button', { name: 'Previous move' }));
    expect(within(nav).getByText('Starting position')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Puzzle board' })).toBeInTheDocument();
    expect(container.querySelector('[data-square="d4"]')?.textContent).toBe('');
    expect(within(nav).getByRole('button', { name: 'Next move' })).toBeEnabled();

    await user.click(within(nav).getByRole('button', { name: 'Next move' }));
    expect(within(nav).getByText('5. d4')).toBeInTheDocument();

    fireEvent.keyDown(within(nav).getByRole('button', { name: 'Previous move' }), {
      key: 'ArrowLeft',
    });
    expect(within(nav).getByText('Starting position')).toBeInTheDocument();
    fireEvent.keyDown(within(nav).getByRole('button', { name: 'Next move' }), {
      key: 'ArrowRight',
    });
    expect(within(nav).getByText('5. d4')).toBeInTheDocument();
  });

  it('shows Retry puzzle after a failure and hides it when clicked', async () => {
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

    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'c4, empty' }));
    const retry = screen.getByRole('button', { name: 'Retry puzzle' });
    await user.click(retry);
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show solution' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'White to play' })).toHaveFocus();
  });

  it('keeps the failed position displayed until Retry puzzle is clicked', async () => {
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

    await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'c4, empty' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry puzzle' })).toBeEnabled());
    // No automatic reset: the board stays on the failed position.
    expect(screen.getByRole('img', { name: 'Puzzle board after your move' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry puzzle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'd2, white pawn' })).not.toBeInTheDocument();
  });

  it('hides Retry puzzle immediately when clicked while the wrong move is shown', async () => {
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

    await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'c4, empty' }));
    expect(screen.getByRole('img', { name: 'Puzzle board after your move' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry puzzle' }));
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Puzzle board' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toBeInTheDocument();
  });

  it('scrolls the board into view when Retry puzzle is clicked', async () => {
    const user = userEvent.setup();
    const originalScrollIntoView = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollIntoView',
    );
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    try {
      render(
        <PuzzleTrainer
          puzzle={makePuzzle()}
          index={0}
          total={1}
          onReview={vi.fn()}
          onNext={vi.fn()}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
      await user.click(screen.getByRole('button', { name: 'c4, empty' }));
      await user.click(screen.getByRole('button', { name: 'Retry puzzle' }));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
    } finally {
      if (originalScrollIntoView) {
        Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
      } else {
        Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
      }
    }
  });

  it('hides Retry puzzle when retrying after revealing the best move', async () => {
    const user = userEvent.setup();
    render(
      <PuzzleTrainer
        puzzle={makePuzzle()}
        index={0}
        total={2}
        onReview={vi.fn().mockResolvedValue(undefined)}
        onNext={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Show solution' }));
    const retry = await screen.findByRole('button', { name: 'Retry puzzle' });
    await waitFor(() => expect(retry).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Next puzzle' })).toBeInTheDocument();

    await user.click(retry);
    expect(screen.queryByRole('button', { name: 'Retry puzzle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-arrow]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show solution' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'd2, white pawn' })).toBeInTheDocument();
  });

  it('moves focus to the next puzzle prompt', async () => {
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

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Next puzzle' })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'd2, white pawn' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Puzzle board at 5. d4' })).toBeInTheDocument();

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

  it('plays a multi-move generated puzzle with automatic opponent replies', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const onAnswer = vi.fn();
    const puzzle = makeGeneratedPuzzle({
      id: 'generated:multi',
      fen: START_FEN,
      bestMove: 'e2e4',
      bestMoveSan: 'e4',
      bestLine: ['e2e4', 'e7e5', 'd1h5'],
      theme: 'positional',
      themes: ['positional'],
      tags: [],
      title: 'Open and attack',
      explanation: 'Play e4, then Qh5.',
    });
    const { container } = render(
      <PuzzleTrainer
        puzzle={puzzle}
        index={0}
        total={1}
        onAnswer={onAnswer}
        onReview={onReview}
        onNext={vi.fn()}
      />,
    );

    expect(screen.getByText('AI coach')).toBeInTheDocument();
    expect(screen.getByText('Find move 1 of 2. Tap or drag a piece.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'e2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'e4, empty' }));

    expect(onReview).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Next puzzle' })).not.toBeInTheDocument();
    expect(screen.getByText('Opponent replied 1... e5. Find move 2 of 2.')).toBeInTheDocument();
    expect(container.querySelector('[data-square="e5"]')?.textContent).not.toBe('');
    const moves = screen.getByRole('group', { name: 'Puzzle moves' });
    expect(within(moves).getByText('1... e5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'd1, white queen' }));
    await user.click(screen.getByRole('button', { name: 'h5, empty' }));

    expect(screen.getByRole('heading', { name: 'Correct!' })).toBeInTheDocument();
    expect(screen.getByText('Play e4, then Qh5.')).toBeInTheDocument();
    expect(within(moves).getByText('2. Qh5')).toBeInTheDocument();
    expect(screen.getByText('Best line: e4 e5 Qh5')).toBeInTheDocument();
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('solved'));
    expect(onReview).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it('keeps progress on retry after a wrong second move', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const puzzle = makeGeneratedPuzzle({
      id: 'generated:multi-retry',
      fen: START_FEN,
      bestMove: 'e2e4',
      bestMoveSan: 'e4',
      bestLine: ['e2e4', 'e7e5', 'd1h5'],
      theme: 'positional',
      themes: ['positional'],
      tags: [],
    });
    render(
      <PuzzleTrainer puzzle={puzzle} index={0} total={1} onReview={onReview} onNext={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'e2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'e4, empty' }));
    await user.click(screen.getByRole('button', { name: 'g1, white knight' }));
    await user.click(screen.getByRole('button', { name: 'f3, empty' }));

    expect(screen.getByRole('heading', { name: 'Not quite — try again' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry puzzle' }));
    expect(screen.getByText('Opponent replied 1... e5. Find move 2 of 2.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'd1, white queen' }));
    await user.click(screen.getByRole('button', { name: 'h5, empty' }));
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('solved'));
  });

  it('plays a revealed solution move by move before showing the final position', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const puzzle = makeGeneratedPuzzle({
      id: 'generated:step-by-step',
      fen: START_FEN,
      bestMove: 'e2e4',
      bestMoveSan: 'e4',
      bestLine: ['e2e4', 'e7e5', 'd1h5'],
      theme: 'positional',
      themes: ['positional'],
      tags: [],
    });
    const { container } = render(
      <PuzzleTrainer puzzle={puzzle} index={0} total={1} onReview={onReview} onNext={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'Show solution' }));
    expect(screen.getByRole('heading', { name: 'Solution revealed' })).toBeInTheDocument();
    expect(container.querySelector('[data-square="e4"]')?.textContent).not.toBe('');
    expect(container.querySelector('[data-square="e5"]')?.textContent).toBe('');
    expect(screen.getByText('1. e4')).toBeInTheDocument();
    expect(document.querySelector('[data-arrow="e2-e4"]')).not.toBeInTheDocument();

    await waitFor(
      () => expect(container.querySelector('[data-square="e5"]')?.textContent).not.toBe(''),
      { timeout: 2500 },
    );
    expect(screen.getByText('1... e5')).toBeInTheDocument();
    expect(container.querySelector('[data-square="h5"]')?.textContent).toBe('');
    expect(document.querySelector('[data-arrow="e2-e4"]')).not.toBeInTheDocument();

    await waitFor(
      () => expect(container.querySelector('[data-square="h5"]')?.textContent).not.toBe(''),
      { timeout: 2500 },
    );
    expect(screen.getByText('2. Qh5')).toBeInTheDocument();
    expect(document.querySelector('[data-arrow="e2-e4"]')).toHaveAttribute('data-tone', 'best');
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('failed'));
  });

  it('reveals a five-move solution, then restarts from the first move on retry', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn().mockResolvedValue(undefined);
    const puzzle = makeGeneratedPuzzle({
      id: 'generated:five',
      fen: START_FEN,
      bestMove: 'e2e4',
      bestMoveSan: 'e4',
      bestLine: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1'],
      theme: 'positional',
      themes: ['positional'],
      tags: [],
    });
    render(
      <PuzzleTrainer puzzle={puzzle} index={0} total={1} onReview={onReview} onNext={vi.fn()} />,
    );

    expect(screen.getByText('Find move 1 of 5. Tap or drag a piece.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show solution' }));
    expect(screen.getByRole('heading', { name: 'Solution revealed' })).toBeInTheDocument();
    expect(screen.getByText('Best line: e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O')).toBeInTheDocument();
    await waitFor(() => expect(onReview).toHaveBeenCalledWith('failed'));
    expect(onReview).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Retry puzzle' }));
    expect(screen.getByText('Find move 1 of 5. Tap or drag a piece.')).toBeInTheDocument();
  });
});
