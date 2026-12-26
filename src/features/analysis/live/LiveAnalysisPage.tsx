import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow } from '../../../components/chess/Board';
import type { Orientation } from '../../../components/chess/board-utils';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { IconButton } from '../../../components/ui/IconButton';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FirstIcon,
  LastIcon,
} from '../../../components/ui/icons';
import { Pill } from '../../../components/ui/Pill';
import { SeverityBadge } from '../../../components/ui/SeverityBadge';
import { EvalBar } from '../../review/EvalBar';
import { LineViewer } from '../../review/LineViewer';
import { buildBestLine, formatMoveLabel } from '../../review/review';
import { useSettings } from '../../settings/useSettings';
import { getTerminalEvaluation } from '../fen';
import { computeBookMoves } from '../openingBook';
import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  type EngineClient,
  type EngineEvaluation,
} from '../types';
import { parseUciMove } from '../uci';
import { classifyLiveMove, type LiveMoveClassification } from './liveClassification';
import {
  applyLiveMove,
  getLiveMoveNumber,
  getLivePositionStatus,
  legalLiveDestinations,
  type LiveMove,
} from './liveChess';
import { parseLiveAnalysisQuery, type LiveAnalysisLocation } from './liveParams';
import { LiveSuggestions } from './LiveSuggestions';
import { useLiveAnalysis } from './useLiveAnalysis';
import styles from './LiveAnalysis.module.css';

const CLASSIFICATION_TOAST_MS = 2400;

interface TimelineEntry {
  fen: string;
  lastMove: { from: string; to: string } | null;
  label: string;
  move: LiveMove | null;
  evalBefore: EngineEvaluation | null;
  evaluation: EngineEvaluation | null;
}

function initialTimeline(fen: string): TimelineEntry[] {
  return [
    {
      fen,
      lastMove: null,
      label: 'Starting position',
      move: null,
      evalBefore: null,
      evaluation: getTerminalEvaluation(fen),
    },
  ];
}

export interface LiveAnalysisPageProps {
  createEngine?: () => EngineClient;
}

function LiveAnalysisBoard({
  location,
  createEngine,
}: {
  location: LiveAnalysisLocation;
  createEngine?: () => EngineClient;
}) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [depthChoice, setDepthChoice] = useState<number | null>(null);
  const depth = depthChoice ?? settings.analysisDepth;

  const [timeline, setTimeline] = useState<TimelineEntry[]>(() =>
    initialTimeline(location.initialFen),
  );
  const [cursor, setCursor] = useState(0);
  const [orientation, setOrientation] = useState<Orientation>(location.orientation);
  const [selected, setSelected] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [dismissedToastKey, setDismissedToastKey] = useState<string | null>(null);

  const current = timeline[cursor] ??
    timeline[timeline.length - 1] ?? {
      fen: location.initialFen,
      lastMove: null,
      label: 'Starting position',
      move: null,
      evalBefore: null,
      evaluation: null,
    };
  const fen = current.fen;
  const positionStatus = useMemo(() => getLivePositionStatus(fen), [fen]);
  const moveNumber = getLiveMoveNumber(fen);
  const handleEvaluation = useCallback(
    (evaluatedFen: string, _depth: number, evaluated: EngineEvaluation) => {
      setTimeline((previous) => {
        let changed = false;
        const next = previous.map((entry) => {
          if (entry.fen !== evaluatedFen || entry.evaluation === evaluated) return entry;
          changed = true;
          return { ...entry, evaluation: evaluated };
        });
        return changed ? next : previous;
      });
    },
    [],
  );
  const {
    status: analysisStatus,
    evaluation,
    error,
    retry,
  } = useLiveAnalysis({
    fen,
    depth,
    createEngine,
    onEvaluation: handleEvaluation,
  });
  const terminalEvaluation = useMemo(() => getTerminalEvaluation(fen), [fen]);
  const liveEvaluation = evaluation ?? terminalEvaluation ?? current.evaluation;

  const bestLine = useMemo(
    () => (evaluation ? buildBestLine(fen, evaluation.pv) : []),
    [evaluation, fen],
  );
  const previewMove =
    previewIndex !== null && previewIndex < bestLine.length ? bestLine[previewIndex] : undefined;
  const previewActive = previewMove !== undefined;
  const displayedFen = previewMove ? previewMove.fenAfter : fen;
  const displayedLastMove = previewMove
    ? { from: previewMove.from, to: previewMove.to }
    : current.lastMove;
  const displayedLabel = previewMove
    ? `Best line · ${formatMoveLabel(previewMove)}`
    : current.label;

  const legalSquares = useMemo(
    () => (selected && !positionStatus.isOver ? legalLiveDestinations(fen, selected) : []),
    [fen, selected, positionStatus.isOver],
  );

  const arrows = useMemo<BoardArrow[]>(() => {
    if (previewActive || positionStatus.isOver || !evaluation?.bestMove) return [];
    const parsed = parseUciMove(evaluation.bestMove);
    return parsed ? [{ from: parsed.from, to: parsed.to, tone: 'best' }] : [];
  }, [evaluation, positionStatus.isOver, previewActive]);

  const appendMove = (move: LiveMove) => {
    setTimeline((previous) => [
      ...previous.slice(0, cursor + 1),
      {
        fen: move.fenAfter,
        lastMove: { from: move.from, to: move.to },
        label: formatMoveLabel(move),
        move,
        evalBefore: liveEvaluation,
        evaluation: getTerminalEvaluation(move.fenAfter),
      },
    ]);
    setCursor(cursor + 1);
    setSelected(null);
    setPreviewIndex(null);
    setDismissedToastKey(null);
  };

  const goToMove = (index: number) => {
    const next = Math.min(timeline.length - 1, Math.max(0, index));
    setCursor(next);
    setSelected(null);
    setPreviewIndex(null);
    setDismissedToastKey(null);
  };

  const handleSquareClick = (square: string) => {
    if (previewActive || positionStatus.isOver) return;
    if (selected === square) {
      setSelected(null);
      return;
    }
    if (selected && legalSquares.includes(square)) {
      const move = applyLiveMove(fen, selected, square);
      if (move) {
        appendMove(move);
        return;
      }
    }
    const canSelect = legalLiveDestinations(fen, square).length > 0;
    setSelected(canSelect ? square : null);
  };

  const handleDrop = (from: string, to: string) => {
    if (previewActive || positionStatus.isOver || from === to) return;
    const move = applyLiveMove(fen, from, to);
    if (move) {
      appendMove(move);
      return;
    }
    const canSelect = legalLiveDestinations(fen, from).length > 0;
    setSelected(canSelect ? from : null);
  };

  const undoMove = () => {
    if (timeline.length <= 1) return;
    const nextLength = timeline.length - 1;
    setTimeline((previous) => previous.slice(0, -1));
    setCursor((previous) => Math.min(previous, nextLength - 1));
    setSelected(null);
    setPreviewIndex(null);
    setDismissedToastKey(null);
  };

  const resetPosition = () => {
    setTimeline(initialTimeline(location.initialFen));
    setCursor(0);
    setSelected(null);
    setPreviewIndex(null);
    setDismissedToastKey(null);
  };

  const flipBoard = () => {
    setOrientation((previous) => (previous === 'white' ? 'black' : 'white'));
  };

  const chooseDepth = (nextDepth: number) => {
    setDepthChoice(nextDepth);
    setSelected(null);
    setPreviewIndex(null);
  };

  const handleRetry = () => {
    setPreviewIndex(null);
    retry();
  };

  const bookFlags = useMemo(() => {
    const sanMoves = timeline.slice(1).map((entry) => entry.move?.san ?? '');
    return computeBookMoves(sanMoves, location.initialFen);
  }, [timeline, location.initialFen]);

  const classifications = useMemo<Array<LiveMoveClassification | null>>(() => {
    return timeline.map((entry, index) => {
      if (index === 0 || !entry.move) return null;
      const previous = timeline[index - 1];
      if (!previous) return null;
      const evalBefore = entry.evalBefore ?? previous.evaluation ?? null;
      const evalAfter =
        index === cursor ? liveEvaluation : (entry.evaluation ?? getTerminalEvaluation(entry.fen));
      return classifyLiveMove({
        fenBefore: previous.fen,
        fenAfter: entry.fen,
        playedUci: entry.move.uci,
        evalBefore,
        evalAfter,
        thresholds: settings.thresholds,
        isBook: bookFlags[index - 1] === true,
      });
    });
  }, [timeline, cursor, liveEvaluation, settings.thresholds, bookFlags]);

  const currentClassification =
    !previewActive && cursor > 0 ? (classifications[cursor] ?? null) : null;
  const classificationMarker =
    !previewActive && currentClassification && current.lastMove
      ? { square: current.lastMove.to, classification: currentClassification.classification }
      : null;
  const currentClassificationType = currentClassification?.classification ?? null;
  const toastKey =
    currentClassificationType && current.fen
      ? `${cursor}:${current.fen}:${currentClassificationType}`
      : null;

  useEffect(() => {
    if (!toastKey) return;
    const hideTimer = window.setTimeout(() => {
      setDismissedToastKey(toastKey);
    }, CLASSIFICATION_TOAST_MS);
    return () => window.clearTimeout(hideTimer);
  }, [toastKey]);

  const showBoardToast =
    !previewActive &&
    currentClassificationType !== null &&
    toastKey !== null &&
    dismissedToastKey !== toastKey;

  const playedCount = timeline.length - 1;
  const boardLabel = `Chess analysis board at ${displayedLabel}`;
  const canUndo = timeline.length > 1;
  const canReset = timeline.length > 1;
  const atStart = cursor <= 0;
  const atEnd = cursor >= timeline.length - 1;

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <IconButton label={location.backLabel} onClick={() => navigate(location.backHref)}>
          <ChevronLeftIcon />
        </IconButton>
        <div className={styles.titleBlock}>
          <span className={styles.overline}>Analysis board</span>
          <h1 className={styles.title}>Live analysis</h1>
          <p className={styles.subtitle}>
            Play moves for either side and see Stockfish&apos;s best move, ideas, and main line.
          </p>
        </div>
        <div className={styles.headerChips}>
          <Chip tone={positionStatus.isOver || positionStatus.inCheck ? 'coral' : 'green'}>
            {positionStatus.label}
          </Chip>
        </div>
      </header>

      {location.fenWasInvalid && (
        <p className={styles.invalidNotice} role="status">
          That position could not be read. Showing the starting position instead.
        </p>
      )}

      <div className={styles.layout}>
        <section className={styles.boardColumn} aria-label="Analysis board and controls">
          <div className={styles.boardArea}>
            <EvalBar score={evaluation?.score ?? null} sideToMove={positionStatus.sideToMove} />
            <div className={styles.boardFrame}>
              <Board
                fen={displayedFen}
                orientation={orientation}
                lastMove={displayedLastMove}
                arrows={arrows}
                classificationMarker={classificationMarker}
                interactive={!previewActive && !positionStatus.isOver}
                selectedSquare={selected}
                legalSquares={legalSquares}
                onSquareClick={handleSquareClick}
                onSquareDrop={handleDrop}
                ariaLabel={boardLabel}
              />
              {showBoardToast && currentClassificationType && (
                <div
                  className={styles.classificationToast}
                  role="status"
                  data-testid="board-classification-toast"
                >
                  <SeverityBadge
                    severity={currentClassificationType}
                    className={styles.classificationToastBadge}
                  />
                </div>
              )}
            </div>
          </div>

          <div className={styles.controls}>
            <div className={styles.controlButtons} role="group" aria-label="Move navigation">
              <IconButton label="First move" disabled={atStart} onClick={() => goToMove(0)}>
                <FirstIcon />
              </IconButton>
              <IconButton
                label="Previous move"
                disabled={atStart}
                onClick={() => goToMove(cursor - 1)}
              >
                <ChevronLeftIcon />
              </IconButton>
              <IconButton label="Next move" disabled={atEnd} onClick={() => goToMove(cursor + 1)}>
                <ChevronRightIcon />
              </IconButton>
              <IconButton
                label="Last move"
                disabled={atEnd}
                onClick={() => goToMove(timeline.length - 1)}
              >
                <LastIcon />
              </IconButton>
            </div>
            <div className={styles.controlButtons} role="group" aria-label="Board controls">
              <Button variant="secondary" size="sm" disabled={!canUndo} onClick={undoMove}>
                Undo move
              </Button>
              <Button variant="secondary" size="sm" onClick={flipBoard}>
                Flip board
              </Button>
              <Button variant="secondary" size="sm" disabled={!canReset} onClick={resetPosition}>
                Reset position
              </Button>
            </div>
            <span className={styles.currentMove} aria-live="polite">
              {displayedLabel}
            </span>
          </div>

          <p className={styles.keyboardHint}>
            Tap or drag a piece to play a move for either side. The engine updates as you explore.
          </p>
        </section>

        <aside className={styles.sidePanel} aria-label="Live analysis suggestions">
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Suggestions</h2>
            <span className={styles.panelMeta}>
              {playedCount === 0
                ? 'No moves'
                : `${playedCount} ${playedCount === 1 ? 'move' : 'moves'}`}
            </span>
          </div>

          <div className={styles.depthGroup} role="group" aria-label="Analysis depth">
            <Pill
              active={depth === ANALYSIS_DEPTH_QUICK}
              onClick={() => chooseDepth(ANALYSIS_DEPTH_QUICK)}
            >
              Quick · depth {ANALYSIS_DEPTH_QUICK}
            </Pill>
            <Pill
              active={depth === ANALYSIS_DEPTH_DEEP}
              onClick={() => chooseDepth(ANALYSIS_DEPTH_DEEP)}
            >
              Deep · depth {ANALYSIS_DEPTH_DEEP}
            </Pill>
          </div>

          <LiveSuggestions
            fen={fen}
            turn={positionStatus.sideToMove}
            moveNumber={moveNumber}
            status={analysisStatus}
            evaluation={evaluation}
            error={error}
            depth={depth}
            positionStatus={positionStatus}
            onRetry={handleRetry}
          />

          {evaluation && evaluation.pv.length > 0 && !positionStatus.isOver && (
            <LineViewer
              fenBefore={fen}
              line={evaluation.pv}
              activeIndex={previewIndex}
              onSelect={(index) => setPreviewIndex(index)}
              onClear={() => setPreviewIndex(null)}
              clearLabel="Back to position"
            />
          )}

          <section className={styles.historySection} aria-label="Move history">
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Moves</h2>
              <span className={styles.panelMeta}>
                {playedCount} {playedCount === 1 ? 'move' : 'moves'}
              </span>
            </div>
            {playedCount === 0 ? (
              <p className={styles.historyEmpty}>
                No moves played yet. Play a move on the board to explore a line.
              </p>
            ) : (
              <ol className={styles.historyList}>
                {timeline.slice(1).map((entry, index) => {
                  const timelineIndex = index + 1;
                  const result = classifications[timelineIndex] ?? null;
                  const pending =
                    result === null && timelineIndex === cursor && analysisStatus === 'analyzing';
                  return (
                    <li
                      key={`${entry.fen}-${index}`}
                      className={
                        timelineIndex === cursor
                          ? `${styles.historyItem} ${styles.historyItemCurrent}`
                          : styles.historyItem
                      }
                      aria-current={timelineIndex === cursor ? 'step' : undefined}
                      data-classification={result?.classification}
                    >
                      <span className={styles.historyMove}>{entry.label}</span>
                      {result ? (
                        <SeverityBadge severity={result.classification} />
                      ) : pending ? (
                        <span className={styles.historyPending} role="status">
                          Classifying…
                        </span>
                      ) : (
                        <span className={styles.historyPending} title="Classification unavailable">
                          —
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

export function LiveAnalysisPage({ createEngine }: LiveAnalysisPageProps = {}) {
  const [searchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const location = useMemo(
    () => parseLiveAnalysisQuery(new URLSearchParams(queryString)),
    [queryString],
  );
  const boardKey = `${location.initialFen}|${location.orientation}`;
  return <LiveAnalysisBoard key={boardKey} location={location} createEngine={createEngine} />;
}
