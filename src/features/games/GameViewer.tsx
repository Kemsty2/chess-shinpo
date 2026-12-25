import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Board } from '../../components/chess/Board';
import { cx } from '../../components/ui/cx';
import { ErrorState } from '../../components/ui/Feedback';
import { IconButton } from '../../components/ui/IconButton';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FirstIcon,
  LastIcon,
  PauseIcon,
  PlayIcon,
} from '../../components/ui/icons';
import type { GameEntity, GameOutcome, GamePlayer } from '../../db/database';
import { formatGameDate, formatOutcomeLabel, formatTimeClass, formatTimeControl } from './format';
import { formatPlyLabel, getFenAtPly, parsePgn, type ParsedGame, type ParsedMove } from './pgn';
import styles from './GameViewer.module.css';

const AUTOPLAY_INTERVAL_MS = 700;

const OUTCOME_CLASS: Record<GameOutcome, string | undefined> = {
  win: styles.resultWin,
  loss: styles.resultLoss,
  draw: styles.resultDraw,
};

function PlayerStrip({
  player,
  colorLabel,
  isUser = false,
}: {
  player: GamePlayer;
  colorLabel: string;
  isUser?: boolean;
}) {
  return (
    <div className={styles.playerStrip}>
      <span className={cx(styles.avatar, isUser && styles.avatarUser)} aria-hidden="true">
        {player.username.slice(0, 1).toUpperCase()}
      </span>
      <span className={styles.playerName}>
        {player.username}
        {isUser && <span className={styles.youTag}>You</span>}
      </span>
      <span className={styles.playerMeta}>
        {colorLabel}
        {player.rating !== null ? ` · ${player.rating}` : ''}
      </span>
    </div>
  );
}

function LoadedViewer({ game, parsed }: { game: GameEntity; parsed: ParsedGame }) {
  const navigate = useNavigate();
  const moves = parsed.moves;
  const lastPly = moves.length;
  const [ply, setPly] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const moveListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPlaying || ply >= lastPly) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(ply + 1, lastPly);
      setPly(next);
      if (next >= lastPly) setIsPlaying(false);
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [isPlaying, ply, lastPly]);

  useEffect(() => {
    const container = moveListRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>('[aria-current="step"]');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest' });
    }
  }, [ply]);

  const jumpTo = (target: number) => {
    setIsPlaying(false);
    setPly(Math.min(lastPly, Math.max(0, target)));
  };

  const togglePlay = () => {
    if (lastPly === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (ply >= lastPly) setPly(0);
    setIsPlaying(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        jumpTo(ply - 1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        jumpTo(ply + 1);
        break;
      case 'Home':
        event.preventDefault();
        jumpTo(0);
        break;
      case 'End':
        event.preventDefault();
        jumpTo(lastPly);
        break;
      default:
        break;
    }
  };

  const goBack = () => navigate('/games');

  const currentMove = ply > 0 ? (moves[ply - 1] ?? null) : null;
  const currentLabel = currentMove ? formatPlyLabel(currentMove) : 'Starting position';
  const currentFen = getFenAtPly(parsed, ply);
  const lastMove = currentMove ? { from: currentMove.from, to: currentMove.to } : null;
  const orientation = game.userColor === 'black' ? 'black' : 'white';
  const topPlayer = orientation === 'white' ? game.black : game.white;
  const bottomPlayer = orientation === 'white' ? game.white : game.black;
  const topColor = orientation === 'white' ? 'Black' : 'White';
  const bottomColor = orientation === 'white' ? 'White' : 'Black';

  const rows: Array<{ number: number; white: ParsedMove | null; black: ParsedMove | null }> = [];
  for (let index = 0; index < moves.length; index += 2) {
    rows.push({
      number: index / 2 + 1,
      white: moves[index] ?? null,
      black: moves[index + 1] ?? null,
    });
  }

  return (
    <div
      className={styles.viewer}
      role="group"
      aria-label={`Game viewer: ${game.white.username} vs. ${game.black.username}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <header className={styles.topBar}>
        <IconButton label="Back to games" onClick={goBack}>
          <ChevronLeftIcon />
        </IconButton>
        <div className={styles.titleBlock}>
          <span className={styles.overline}>Game review</span>
          <h1 className={styles.title}>
            {game.white.username} vs. {game.black.username}
          </h1>
          <p className={styles.meta}>
            {[
              game.opening ?? 'Opening unknown',
              formatTimeClass(game.timeClass),
              formatTimeControl(game.timeControl),
              formatGameDate(game.endTime),
              game.rated ? 'Rated' : 'Casual',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className={styles.headerChips}>
          <span className={cx(styles.resultChip, OUTCOME_CLASS[game.userOutcome])}>
            {formatOutcomeLabel(game.userOutcome)}
          </span>
        </div>
      </header>

      <div className={styles.layout}>
        <section className={styles.boardColumn} aria-label="Board and move controls">
          <PlayerStrip player={topPlayer} colorLabel={topColor} />
          <div className={styles.boardFrame}>
            <Board
              fen={currentFen}
              orientation={orientation}
              lastMove={lastMove}
              ariaLabel={`Chess board at ${currentLabel}`}
            />
          </div>
          <PlayerStrip player={bottomPlayer} colorLabel={bottomColor} isUser />

          <div className={styles.controls}>
            <div className={styles.controlButtons}>
              <IconButton
                label="First move"
                size="sm"
                disabled={ply === 0}
                onClick={() => jumpTo(0)}
              >
                <FirstIcon />
              </IconButton>
              <IconButton
                label="Previous move"
                size="sm"
                disabled={ply === 0}
                onClick={() => jumpTo(ply - 1)}
              >
                <ChevronLeftIcon />
              </IconButton>
              <IconButton
                label={isPlaying ? 'Pause moves' : 'Play moves'}
                variant="coral"
                size="sm"
                disabled={lastPly === 0}
                onClick={togglePlay}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </IconButton>
              <IconButton
                label="Next move"
                size="sm"
                disabled={ply >= lastPly}
                onClick={() => jumpTo(ply + 1)}
              >
                <ChevronRightIcon />
              </IconButton>
              <IconButton
                label="Last move"
                size="sm"
                disabled={ply >= lastPly}
                onClick={() => jumpTo(lastPly)}
              >
                <LastIcon />
              </IconButton>
            </div>
            <span className={styles.currentMove} aria-live="polite">
              {currentLabel}
            </span>
          </div>
          <p className={styles.keyboardHint}>Use ← → to step through moves, Home / End to jump.</p>
        </section>

        <aside className={styles.sidePanel} aria-label="Move list">
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>Moves</span>
            <span className={styles.panelMeta}>
              {Math.ceil(lastPly / 2)} {Math.ceil(lastPly / 2) === 1 ? 'move' : 'moves'} · {lastPly}{' '}
              {lastPly === 1 ? 'ply' : 'plies'}
            </span>
          </div>

          <div className={styles.moveList} ref={moveListRef} aria-label="Move navigation">
            {rows.length === 0 ? (
              <p className={styles.noMoves}>No moves in this game.</p>
            ) : (
              rows.map((row) => (
                <div key={row.number} className={styles.moveRow}>
                  <span className={styles.moveNumber}>{row.number}.</span>
                  {[row.white, row.black].map((move, index) =>
                    move ? (
                      <button
                        key={move.ply}
                        type="button"
                        className={cx(
                          styles.moveButton,
                          ply === move.ply && styles.moveButtonActive,
                        )}
                        aria-current={ply === move.ply ? 'step' : undefined}
                        onClick={() => jumpTo(move.ply)}
                      >
                        {move.san}
                      </button>
                    ) : (
                      <span key={`empty-${index}`} className={styles.moveEmpty} />
                    ),
                  )}
                </div>
              ))
            )}
          </div>

          <div className={styles.infoBox}>
            <div className={styles.infoRow}>
              <span>Result</span>
              <span>{game.result}</span>
            </div>
            <div className={styles.infoRow}>
              <span>You played</span>
              <span>{game.userColor === 'white' ? 'White' : 'Black'}</span>
            </div>
            <div className={styles.infoRow}>
              <span>Opening</span>
              <span>{game.opening ?? 'Unknown'}</span>
            </div>
            {game.eco && (
              <div className={styles.infoRow}>
                <span>ECO</span>
                <span>{game.eco}</span>
              </div>
            )}
            <div className={styles.infoRow}>
              <span>Source</span>
              <span>Chess.com</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function GameViewer({ game }: { game: GameEntity }) {
  const navigate = useNavigate();
  const parsedResult = useMemo(() => {
    try {
      return { parsed: parsePgn(game.pgn), error: null as string | null };
    } catch (error) {
      return {
        parsed: null,
        error: error instanceof Error ? error.message : 'Could not read PGN.',
      };
    }
  }, [game.pgn]);

  if (!parsedResult.parsed) {
    return (
      <ErrorState
        title="Couldn't load this game"
        description={`The game's PGN could not be read. ${parsedResult.error ?? ''}`.trim()}
        retryLabel="Back to games"
        onRetry={() => navigate('/games')}
      />
    );
  }

  return <LoadedViewer game={game} parsed={parsedResult.parsed} />;
}
