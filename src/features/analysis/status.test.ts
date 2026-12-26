import { describe, expect, it } from 'vitest';
import { makeAnalysis } from '../../test/fixtures/puzzles';
import { analysisStatusLabel, isAnalysisCompleteAtDepth, isCompleteAnalysis } from './status';
import { DEFAULT_CLASSIFICATION_THRESHOLDS } from './types';

describe('analysis status helpers', () => {
  it('recognizes only complete matching analyses', () => {
    const done = makeAnalysis({ totalMoves: 10, analyzedMoves: 10 });
    expect(isCompleteAnalysis(done, 10)).toBe(true);
    expect(isCompleteAnalysis(done, 12)).toBe(false);
    expect(isCompleteAnalysis(null, 10)).toBe(false);
    expect(isCompleteAnalysis({ ...done, status: 'cancelled' }, 10)).toBe(false);
    expect(isCompleteAnalysis({ ...done, analyzedMoves: 9 }, 10)).toBe(false);
  });

  it('checks completion at a depth and with optional thresholds', () => {
    const done = makeAnalysis({ depth: 12, totalMoves: 8, analyzedMoves: 8 });
    expect(isAnalysisCompleteAtDepth(done, 12)).toBe(true);
    expect(isAnalysisCompleteAtDepth(done, 18)).toBe(false);
    expect(isAnalysisCompleteAtDepth(null, 12)).toBe(false);
    expect(isAnalysisCompleteAtDepth(done, 12, DEFAULT_CLASSIFICATION_THRESHOLDS)).toBe(true);
    expect(
      isAnalysisCompleteAtDepth(done, 12, {
        excellent: 2,
        inaccuracy: 5,
        mistake: 20,
        miss: 25,
        blunder: 30,
      }),
    ).toBe(false);
    expect(isAnalysisCompleteAtDepth({ ...done, status: 'failed' }, 12)).toBe(false);
  });

  it('formats library status labels for every analysis state', () => {
    expect(analysisStatusLabel(null)).toBe('Not analyzed');
    expect(analysisStatusLabel(makeAnalysis())).toBe('Analyzed · depth 12');
    expect(analysisStatusLabel({ ...makeAnalysis({ status: 'failed' }), error: 'x' })).toBe(
      'Analysis failed',
    );
    expect(
      analysisStatusLabel(makeAnalysis({ status: 'running', totalMoves: 10, analyzedMoves: 4 })),
    ).toBe('Paused · 40%');
    expect(
      analysisStatusLabel(makeAnalysis({ status: 'running', totalMoves: 10, analyzedMoves: 4 }), {
        active: true,
      }),
    ).toBe('Analyzing 40%');
    expect(
      analysisStatusLabel(makeAnalysis({ status: 'cancelled', totalMoves: 10, analyzedMoves: 4 })),
    ).toBe('Paused · 40%');
    expect(
      analysisStatusLabel(makeAnalysis({ status: 'pending', totalMoves: 10, analyzedMoves: 0 })),
    ).toBe('Not analyzed');
    expect(
      analysisStatusLabel(makeAnalysis({ status: 'running', totalMoves: 0, analyzedMoves: 0 }), {
        active: true,
      }),
    ).toBe('Analyzing 0%');
  });
});
