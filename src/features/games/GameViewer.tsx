import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Board,
  type BoardArrow,
  type BoardClassificationMarker,
} from '../../components/chess/Board';
import { Chip } from '../../components/ui/Chip';
import { cx } from '../../components/ui/cx';
import { EmptyState, ErrorState } from '../../components/ui/Feedback';
import { IconButton } from '../../components/ui/IconButton';
import { LinkButton } from '../../components/ui/LinkButton';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FirstIcon,
  LastIcon,
  PauseIcon,
  PlayIcon,
} from '../../components/ui/icons';
import { Pill } from '../../components/ui/Pill';
import type {
  AnalysisEntity,
  GameEntity,
  GameOutcome,
  GamePlayer,
  MoveEvalEntity,
} from '../../db/database';
import type { AdjacentGames } from '../../db/repositories';
import { useI18n, type TranslationKey, type TranslationParams } from '../../i18n';
import { buildAnalysisHref } from '../analysis/live/liveParams';
import { GameAiPuzzles } from '../coach/GameAiPuzzles';
import { isCompleteAnalysis } from '../analysis/status';
import { parseUciMove } from '../analysis/uci';
import type { EngineClient } from '../analysis/types';
import { EvalBar } from '../review/EvalBar';
import { LineViewer } from '../review/LineViewer';
import { MistakeCard } from '../review/MistakeCard';
import { ReviewPanel } from '../review/ReviewPanel';
import {
  bestLineUci,
  buildBestLine,
  formatMoveLabel,
  getMistakeMoves,
  getPositionEvaluation,
  isSevereClassification,
} from '../review/review';
import { useGameAnalysis } from '../review/useGameAnalysis';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/model';
import {
  formatGameDate,
  formatGameSource,
  formatOutcomeLabel,
  formatTimeClass,
  formatTimeControl,
} from './format';
import { GameNav } from './GameNav';
import { MoveList } from './MoveList';
import { formatPlyLabel, getFenAtPly, parsePgn, type ParsedGame } from './pgn';
import { PositionExport } from './PositionExport';
import { gameFileBase, positionFileBase } from './boardExport';
import styles from './GameViewer.module.css';

const AUTOPLAY_INTERVAL_MS = 700;

type Translate = (key: TranslationKey, params?: TranslationParams) => string;
type ReviewTab = 'review' | 'moves' | 'mistakes';
type RunAnalysis = NonNullable<Parameters<typeof useGameAnalysis>[0]['runAnalysis']>;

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
  const { t } = useI18n();
  return (
    <div className={styles.playerStrip}>
      <span className={cx(styles.avatar, isUser && styles.avatarUser)} aria-hidden="true">
        {player.username.slice(0, 1).toUpperCase()}
      </span>
      <span className={styles.playerName}>
        {player.username}
        {isUser && <span className={styles.youTag}>{t('games.viewer.you')}</span>}
      </span>
      <span className={styles.playerMeta}>
        {colorLabel}
        {player.rating !== null ? ` · ${player.rating}` : ''}
      </span>
    </div>
  );
}

function statusFor(
  analysis: AnalysisEntity | null,
  running: boolean,
  cancelling: boolean,
  progress: { completedMoves: number; totalMoves: number } | null,
  totalMoves: number,
  failedError: string | null,
  t: Translate,
): { label: string; tone: 'neutral' | 'green' | 'coral' } {
  if (running) {
    const completed = progress?.completedMoves ?? 0;
    const total = progress?.totalMoves ?? totalMoves;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      label: cancelling
        ? t('games.common.cancelling')
        : t('games.analysisStatus.analyzing', { percent }),
      tone: 'coral',
    };
  }
  if (failedError !== null || analysis?.status === 'failed') {
    return { label: t('games.analysisStatus.failed'), tone: 'neutral' };
  }
  if (
    analysis &&
    analysis.status === 'done' &&
    analysis.totalMoves === totalMoves &&
    analysis.analyzedMoves >= analysis.totalMoves
  ) {
    return {
      label: t('games.analysisStatus.analyzed', { depth: analysis.depth }),
      tone: 'green',
    };
  }
  if (analysis) {
    const percent =
      analysis.totalMoves > 0
        ? Math.round((analysis.analyzedMoves / analysis.totalMoves) * 100)
        : 0;
    return { label: t('games.analysisStatus.paused', { percent }), tone: 'neutral' };
  }
  return { label: t('games.analysisStatus.notAnalyzed'), tone: 'neutral' };
}

function LoadedViewer({
  game,
  parsed,
  analysis,
  moveEvals,
  createEngine,
  runAnalysis,
  settings,
  autoAnalyzeDepth,
  neighbors,
}: {
  game: GameEntity;
  parsed: ParsedGame;
  analysis: AnalysisEntity | null;
  moveEvals: MoveEvalEntity[];
  createEngine?: () => EngineClient;
  runAnalysis?: RunAnalysis;
  settings: AppSettings;
  autoAnalyzeDepth?: number;
  neighbors?: AdjacentGames | null;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const moves = parsed.moves;
  const lastPly = moves.length;
  const userSide: 'w' | 'b' = game.userColor === 'white' ? 'w' : 'b';
  const [ply, setPly] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTab, setActiveTab] = useState<ReviewTab>('review');
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const moveListRef = useRef<HTMLDivElement>(null);
  const tabId = useId();
  const {
    state: runState,
    analyze,
    cancel,
  } = useGameAnalysis({
    gameId: game.id,
    createEngine,
    runAnalysis,
    thresholds: settings.thresholds,
  });

  // `?analyze=quick` deep links start or resume analysis unless a complete
  // result already exists. The one-shot ref stops a failing auto-run (which
  // writes a failed/cancelled row) from immediately re-triggering itself.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!autoAnalyzeDepth || autoStartedRef.current) return;
    if (isCompleteAnalysis(analysis, moves.length)) return;
    autoStartedRef.current = true;
    void analyze(analysis?.depth ?? autoAnalyzeDepth);
  }, [analysis, analyze, autoAnalyzeDepth, moves.length]);

  const moveEvalsByPly = useMemo(
    () => new Map(moveEvals.map((row) => [row.ply, row])),
    [moveEvals],
  );
  const mistakes = useMemo(() => getMistakeMoves(moveEvals, userSide), [moveEvals, userSide]);
  const currentRow = ply > 0 ? moveEvalsByPly.get(ply) : undefined;
  const currentLineUci = useMemo(() => (currentRow ? bestLineUci(currentRow) : []), [currentRow]);
  const currentLine = useMemo(
    () => (currentRow ? buildBestLine(currentRow.fenBefore, currentLineUci) : []),
    [currentRow, currentLineUci],
  );
  const previewMove = previewIndex !== null ? currentLine[previewIndex] : undefined;
  const evalInfo = useMemo(() => getPositionEvaluation(moveEvals, ply), [moveEvals, ply]);

  useEffect(() => {
    if (!isPlaying || ply >= lastPly) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(ply + 1, lastPly);
      setPreviewIndex(null);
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
    setPreviewIndex(null);
    setPly(Math.min(lastPly, Math.max(0, target)));
  };

  const togglePlay = () => {
    if (lastPly === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (ply >= lastPly) setPly(0);
    setPreviewIndex(null);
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

  const handleAnalyze = (depth: number) => {
    setActiveTab('review');
    void analyze(depth);
  };

  const goBack = () => navigate('/games');

  const currentMove = ply > 0 ? (moves[ply - 1] ?? null) : null;
  const currentLabel = currentMove
    ? formatPlyLabel(currentMove)
    : t('games.viewer.startingPosition');
  const displayedFen = previewMove ? previewMove.fenAfter : getFenAtPly(parsed, ply);
  const displayedLabel = previewMove
    ? t('games.viewer.bestLine', { move: formatMoveLabel(previewMove) })
    : currentLabel;
  const lastMove = previewMove
    ? { from: previewMove.from, to: previewMove.to }
    : currentMove
      ? { from: currentMove.from, to: currentMove.to }
      : null;
  const orientation = game.userColor === 'black' ? 'black' : 'white';
  const analysisHref = buildAnalysisHref({
    fen: displayedFen,
    orientation,
    from: 'game',
    gameId: game.id,
  });
  const exportGameBase = gameFileBase(game.white.username, game.black.username);
  const exportFileBase = positionFileBase({
    whiteUsername: game.white.username,
    blackUsername: game.black.username,
    ply,
    previewIndex,
  });
  const topPlayer = orientation === 'white' ? game.black : game.white;
  const bottomPlayer = orientation === 'white' ? game.white : game.black;
  const topColor = orientation === 'white' ? t('common.colors.black') : t('common.colors.white');
  const bottomColor = orientation === 'white' ? t('common.colors.white') : t('common.colors.black');
  const metaItems = [
    game.opening ?? t('games.common.openingUnknown'),
    formatTimeClass(game.timeClass),
    formatTimeControl(game.timeControl),
    formatGameDate(game.endTime),
    game.rated ? t('games.common.rated') : t('games.common.casual'),
  ].filter((item) => item.length > 0);
  const tabPanelId = (tab: ReviewTab) => `${tabId}-${tab}-panel`;

  const arrows = useMemo<BoardArrow[]>(() => {
    if (previewMove || !currentRow) return [];
    const list: BoardArrow[] = [];
    const best = currentRow.bestMove ? parseUciMove(currentRow.bestMove) : null;
    if (best) {
      list.push({ from: best.from, to: best.to, tone: 'best' });
    }
    if (
      currentRow.color === userSide &&
      isSevereClassification(currentRow.classification) &&
      currentRow.uci !== currentRow.bestMove
    ) {
      list.push({ from: currentRow.from, to: currentRow.to, tone: 'mistake' });
    }
    return list;
  }, [currentRow, previewMove, userSide]);
  const classificationMarker = useMemo<BoardClassificationMarker | null>(() => {
    if (previewMove || !currentRow) return null;
    return { square: currentRow.to, classification: currentRow.classification };
  }, [currentRow, previewMove]);

  const status = statusFor(
    analysis,
    runState.running,
    runState.cancelling,
    runState.progress,
    lastPly,
    runState.error,
    t,
  );
  const analysisComplete = isCompleteAnalysis(analysis, lastPly);
  const prioritizeReview = !analysisComplete && !runState.running;

  return (
    <div
      className={styles.viewer}
      role="group"
      aria-label={t('games.viewer.viewerLabel', {
        white: game.white.username,
        black: game.black.username,
      })}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <header className={styles.topBar}>
        <IconButton label={t('games.common.backToGames')} onClick={goBack}>
          <ChevronLeftIcon />
        </IconButton>
        <div className={styles.titleBlock}>
          <span className={styles.overline}>{t('common.routes.gameReview.title')}</span>
          <h1 className={styles.title}>
            {t('games.viewer.title', {
              white: game.white.username,
              black: game.black.username,
            })}
          </h1>
          <ul className={styles.meta} aria-label={t('games.viewer.metadataLabel')}>
            {metaItems.map((item, index) => (
              <li key={`${item}-${index}`} className={styles.metaItem}>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.headerChips}>
          <Chip tone={status.tone}>{status.label}</Chip>
          <span className={cx(styles.resultChip, OUTCOME_CLASS[game.userOutcome])}>
            {formatOutcomeLabel(game.userOutcome)}
          </span>
          <LinkButton to={analysisHref} variant="secondary" size="sm">
            {t('common.routes.liveAnalysis.title')}
          </LinkButton>
        </div>
      </header>

      {neighbors && (
        <GameNav
          neighbors={neighbors}
          onNavigate={(targetId) => navigate(`/games/${encodeURIComponent(targetId)}`)}
        />
      )}

      <div className={cx(styles.layout, prioritizeReview && styles.layoutReviewFirst)}>
        <section className={styles.boardColumn} aria-label={t('games.viewer.boardControlsLabel')}>
          <PlayerStrip player={topPlayer} colorLabel={topColor} />
          <div className={styles.boardArea}>
            <EvalBar score={evalInfo?.score ?? null} sideToMove={evalInfo?.sideToMove ?? 'w'} />
            <div className={styles.boardFrame}>
              <Board
                fen={displayedFen}
                orientation={orientation}
                lastMove={lastMove}
                arrows={arrows}
                classificationMarker={classificationMarker}
                ariaLabel={t('games.viewer.boardAt', { label: displayedLabel })}
              />
            </div>
          </div>
          <PlayerStrip player={bottomPlayer} colorLabel={bottomColor} isUser />

          <div className={styles.controls}>
            <div className={styles.controlButtons}>
              <IconButton
                label={t('games.viewer.firstMove')}
                disabled={ply === 0}
                onClick={() => jumpTo(0)}
              >
                <FirstIcon />
              </IconButton>
              <IconButton
                label={t('games.viewer.previousMove')}
                disabled={ply === 0}
                onClick={() => jumpTo(ply - 1)}
              >
                <ChevronLeftIcon />
              </IconButton>
              <IconButton
                label={isPlaying ? t('games.viewer.pauseMoves') : t('games.viewer.playMoves')}
                variant="coral"
                disabled={lastPly === 0}
                onClick={togglePlay}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </IconButton>
              <IconButton
                label={t('games.viewer.nextMove')}
                disabled={ply >= lastPly}
                onClick={() => jumpTo(ply + 1)}
              >
                <ChevronRightIcon />
              </IconButton>
              <IconButton
                label={t('games.viewer.lastMove')}
                disabled={ply >= lastPly}
                onClick={() => jumpTo(lastPly)}
              >
                <LastIcon />
              </IconButton>
            </div>
            <span className={styles.currentMove} aria-live="polite">
              {displayedLabel}
            </span>
          </div>

          {currentRow && currentLineUci.length > 0 && (
            <LineViewer
              fenBefore={currentRow.fenBefore}
              line={currentLineUci}
              activeIndex={previewIndex}
              onSelect={(index) => {
                setIsPlaying(false);
                setPreviewIndex(index);
              }}
              onClear={() => setPreviewIndex(null)}
            />
          )}

          <p className={styles.keyboardHint}>{t('games.viewer.keyboardHint')}</p>
        </section>

        <aside className={styles.sidePanel} aria-label={t('common.routes.gameReview.title')}>
          <div
            className={styles.tabRow}
            role="group"
            aria-label={t('games.viewer.reviewSectionsLabel')}
          >
            <Pill
              className={styles.tabPill}
              active={activeTab === 'review'}
              aria-controls={tabPanelId('review')}
              onClick={() => setActiveTab('review')}
            >
              {t('games.viewer.reviewTab')}
            </Pill>
            <Pill
              className={styles.tabPill}
              active={activeTab === 'moves'}
              aria-controls={tabPanelId('moves')}
              onClick={() => setActiveTab('moves')}
            >
              {t('games.viewer.movesTab')}
            </Pill>
            <Pill
              className={styles.tabPill}
              active={activeTab === 'mistakes'}
              aria-controls={tabPanelId('mistakes')}
              onClick={() => setActiveTab('mistakes')}
            >
              {mistakes.length > 0
                ? t('games.viewer.mistakesWithCount', { count: mistakes.length })
                : t('games.viewer.mistakesTab')}
            </Pill>
          </div>

          {activeTab === 'review' && (
            <div id={tabPanelId('review')} className={styles.tabPanel}>
              <ReviewPanel
                parsed={parsed}
                userColor={userSide}
                analysis={analysis}
                moveEvals={moveEvals}
                runState={runState}
                currentPly={ply}
                onSelectPly={jumpTo}
                onAnalyze={handleAnalyze}
                onCancel={cancel}
                onOpenMistakes={() => setActiveTab('mistakes')}
                onOpenMoves={() => setActiveTab('moves')}
                onPractice={() => navigate('/puzzles/play')}
                onAnalyzeAnother={() => navigate('/games')}
                defaultDepth={settings.analysisDepth}
                aiPuzzles={
                  analysis ? (
                    <GameAiPuzzles game={game} analysis={analysis} moveEvals={moveEvals} />
                  ) : null
                }
              />
            </div>
          )}

          {activeTab === 'moves' && (
            <div id={tabPanelId('moves')} className={styles.tabPanel}>
              <div className={styles.panelHeader}>
                <span className={styles.panelTitle}>{t('games.viewer.movesTab')}</span>
                <span className={styles.panelMeta}>
                  {t('games.viewer.movesMeta', {
                    moves: t('games.viewer.movesCount', { count: Math.ceil(lastPly / 2) }),
                    plies: t('games.viewer.pliesCount', { count: lastPly }),
                  })}
                </span>
              </div>
              <MoveList
                moves={moves}
                moveEvalsByPly={moveEvalsByPly}
                currentPly={ply}
                userColor={userSide}
                onSelectPly={jumpTo}
                listRef={moveListRef}
              />
            </div>
          )}

          {activeTab === 'mistakes' && (
            <div id={tabPanelId('mistakes')} className={styles.tabPanel}>
              <div className={styles.panelHeader}>
                <span className={styles.panelTitle}>{t('games.viewer.yourMistakes')}</span>
                <span className={styles.panelMeta}>
                  {mistakes.length === 0
                    ? t('games.viewer.noMistakes')
                    : t('games.viewer.movesToReview', { count: mistakes.length })}
                </span>
              </div>
              {mistakes.length === 0 ? (
                <EmptyState
                  title={
                    analysisComplete
                      ? t('games.viewer.cleanTitle')
                      : t('games.viewer.noMistakesTitle')
                  }
                  description={
                    analysisComplete
                      ? t('games.viewer.cleanDescription')
                      : t('games.viewer.noMistakesDescription')
                  }
                />
              ) : (
                <div className={styles.mistakeList}>
                  {mistakes.map((move) => (
                    <MistakeCard
                      key={move.ply}
                      move={move}
                      selected={ply === move.ply}
                      onShowOnBoard={(entry) => jumpTo(entry.ply)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <dl className={styles.infoBox}>
            <div className={styles.infoRow}>
              <dt>{t('games.viewer.result')}</dt>
              <dd>{game.result}</dd>
            </div>
            <div className={styles.infoRow}>
              <dt>{t('games.viewer.youPlayed')}</dt>
              <dd>
                {game.userColor === 'white' ? t('common.colors.white') : t('common.colors.black')}
              </dd>
            </div>
            {game.eco && (
              <div className={styles.infoRow}>
                <dt>{t('games.viewer.eco')}</dt>
                <dd>{game.eco}</dd>
              </div>
            )}
            <div className={styles.infoRow}>
              <dt>{t('games.viewer.source')}</dt>
              <dd>{formatGameSource(game.source)}</dd>
            </div>
          </dl>
        </aside>

        <div className={styles.exportRow}>
          <PositionExport
            fen={displayedFen}
            pgn={game.pgn}
            orientation={orientation}
            lastMove={lastMove}
            arrows={arrows}
            fileBase={exportFileBase}
            gameFileBase={exportGameBase}
          />
        </div>
      </div>
    </div>
  );
}

export interface GameViewerProps {
  game: GameEntity;
  analysis?: AnalysisEntity | null;
  moveEvals?: MoveEvalEntity[];
  createEngine?: () => EngineClient;
  runAnalysis?: RunAnalysis;
  settings?: AppSettings;
  autoAnalyzeDepth?: number;
  neighbors?: AdjacentGames | null;
}

export function GameViewer({
  game,
  analysis = null,
  moveEvals = [],
  createEngine,
  runAnalysis,
  settings = DEFAULT_SETTINGS,
  autoAnalyzeDepth,
  neighbors = null,
}: GameViewerProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const parsedResult = useMemo(() => {
    try {
      return { parsed: parsePgn(game.pgn), error: null as string | null };
    } catch (error) {
      return {
        parsed: null,
        error: error instanceof Error ? error.message : t('common.engineErrors.couldNotReadPgn'),
      };
    }
  }, [game.pgn, t]);

  if (!parsedResult.parsed) {
    return (
      <ErrorState
        title={t('games.viewer.loadErrorTitle')}
        description={t('games.viewer.loadErrorDescription', {
          error: parsedResult.error ?? '',
        }).trim()}
        retryLabel={t('games.common.backToGames')}
        onRetry={() => navigate('/games')}
      />
    );
  }

  return (
    <LoadedViewer
      game={game}
      parsed={parsedResult.parsed}
      analysis={analysis}
      moveEvals={moveEvals}
      createEngine={createEngine}
      runAnalysis={runAnalysis}
      settings={settings}
      autoAnalyzeDepth={autoAnalyzeDepth}
      neighbors={neighbors}
    />
  );
}
