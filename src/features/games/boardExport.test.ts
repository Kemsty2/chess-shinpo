import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_EXPORT_SIZE,
  FALLBACK_BOARD_PALETTE,
  boardPngBlob,
  gameFileBase,
  positionFileBase,
  renderBoardCanvas,
  resolveBoardExportPalette,
  type BoardExportPalette,
} from './boardExport';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const TEST_PALETTE: BoardExportPalette = {
  light: '#eeeeee',
  dark: '#333333',
  lastMove: 'rgba(244, 215, 116, 0.55)',
  whitePiece: '#ffffff',
  blackPiece: '#111111',
  arrowBest: '#2f5d49',
  arrowMistake: '#a32626',
};

const PIECE_GLYPHS = new Set(['\u265F', '\u265E', '\u265D', '\u265C', '\u265B', '\u265A']);

interface FakeCall {
  name: string;
  args: unknown[];
  fillStyle: unknown;
  strokeStyle: unknown;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  lineWidth: number;
}

interface FakeContext {
  calls: FakeCall[];
  fillStyle: unknown;
  strokeStyle: unknown;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  fillRect: (...args: unknown[]) => void;
  fillText: (...args: unknown[]) => void;
  strokeText: (...args: unknown[]) => void;
  beginPath: () => void;
  moveTo: (...args: unknown[]) => void;
  lineTo: (...args: unknown[]) => void;
  closePath: () => void;
  stroke: () => void;
  fill: () => void;
}

function createFakeContext(): FakeContext {
  const calls: FakeCall[] = [];
  const ctx: FakeContext = {
    calls,
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    fillRect: (...args) => push('fillRect', args),
    fillText: (...args) => push('fillText', args),
    strokeText: (...args) => push('strokeText', args),
    beginPath: () => push('beginPath', []),
    moveTo: (...args) => push('moveTo', args),
    lineTo: (...args) => push('lineTo', args),
    closePath: () => push('closePath', []),
    stroke: () => push('stroke', []),
    fill: () => push('fill', []),
  };

  function push(name: string, args: unknown[]) {
    calls.push({
      name,
      args,
      fillStyle: ctx.fillStyle,
      strokeStyle: ctx.strokeStyle,
      globalAlpha: ctx.globalAlpha,
      font: ctx.font,
      textAlign: ctx.textAlign,
      textBaseline: ctx.textBaseline,
      lineWidth: ctx.lineWidth,
    });
  }

  return ctx;
}

const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalToBlob = HTMLCanvasElement.prototype.toBlob;

afterEach(() => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: originalGetContext,
  });
  Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
    configurable: true,
    writable: true,
    value: originalToBlob,
  });
  vi.restoreAllMocks();
});

function stubContext(context: FakeContext | null) {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: vi.fn(() => context),
  });
}

function stubToBlob(impl: (callback: BlobCallback, type?: string) => void) {
  Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
    configurable: true,
    writable: true,
    value: impl,
  });
}

describe('positionFileBase', () => {
  it('builds a sanitized game filename base without a position suffix', () => {
    expect(gameFileBase('Alex Morgan!', 'danielk')).toBe('alex-morgan-vs-danielk');
    expect(gameFileBase('???', '   ')).toBe('player-vs-player');
  });

  it('builds a sanitized filename base for start, move and best-line positions', () => {
    expect(
      positionFileBase({
        whiteUsername: 'Alex Morgan!',
        blackUsername: 'danielk',
        ply: 0,
      }),
    ).toBe('alex-morgan-vs-danielk-start');

    expect(
      positionFileBase({
        whiteUsername: 'Alex Morgan!',
        blackUsername: 'danielk',
        ply: 5,
      }),
    ).toBe('alex-morgan-vs-danielk-move-5');

    expect(
      positionFileBase({
        whiteUsername: 'Alex Morgan!',
        blackUsername: 'danielk',
        ply: 5,
        previewIndex: 1,
      }),
    ).toBe('alex-morgan-vs-danielk-line-2');
  });

  it('falls back to player when a username has no usable filename characters', () => {
    expect(positionFileBase({ whiteUsername: '???', blackUsername: '   ', ply: 12 })).toBe(
      'player-vs-player-move-12',
    );
  });
});

describe('resolveBoardExportPalette', () => {
  it('reads theme tokens from the root element and falls back when missing', () => {
    const root = document.createElement('div');
    root.style.setProperty('--board-light', '#abcdef');
    root.style.setProperty('--arrow-best', '#123456');
    document.body.appendChild(root);
    try {
      const palette = resolveBoardExportPalette(root);
      expect(palette.light).toBe('#abcdef');
      expect(palette.arrowBest).toBe('#123456');
      expect(palette.dark).toBe(FALLBACK_BOARD_PALETTE.dark);
    } finally {
      root.remove();
    }

    expect(resolveBoardExportPalette(null)).toEqual(FALLBACK_BOARD_PALETTE);
  });
});

describe('renderBoardCanvas', () => {
  it('draws 64 squares, coordinates, pieces, the last move and arrows at the requested size', () => {
    const context = createFakeContext();
    stubContext(context);

    const canvas = renderBoardCanvas({
      fen: START_FEN,
      orientation: 'white',
      lastMove: { from: 'e2', to: 'e4' },
      arrows: [{ from: 'g1', to: 'f3', tone: 'best' }],
      size: 800,
      palette: TEST_PALETTE,
    });

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(800);

    const squareCalls = context.calls.filter((call) => call.name === 'fillRect');
    const baseSquares = squareCalls.filter((call) => call.fillStyle !== TEST_PALETTE.lastMove);
    expect(baseSquares).toHaveLength(64);
    expect(baseSquares[0]).toMatchObject({
      args: [0, 0, 100, 100],
      fillStyle: TEST_PALETTE.light,
    });
    expect(baseSquares[1]).toMatchObject({
      args: [100, 0, 100, 100],
      fillStyle: TEST_PALETTE.dark,
    });
    expect(squareCalls.filter((call) => call.fillStyle === TEST_PALETTE.lastMove)).toHaveLength(2);
    expect(
      squareCalls.some(
        (call) =>
          call.fillStyle === TEST_PALETTE.lastMove && call.args[0] === 400 && call.args[1] === 600,
      ),
    ).toBe(true);

    const textCalls = context.calls.filter((call) => call.name === 'fillText');
    const pieces = textCalls.filter((call) => PIECE_GLYPHS.has(String(call.args[0])));
    expect(pieces).toHaveLength(32);
    const whitePieces = pieces.filter((call) => call.fillStyle === TEST_PALETTE.whitePiece);
    expect(whitePieces).toHaveLength(16);
    expect(context.calls.filter((call) => call.name === 'strokeText')).toHaveLength(16);

    const coords = textCalls.filter((call) => !PIECE_GLYPHS.has(String(call.args[0])));
    expect(coords).toHaveLength(16);
    expect(coords[0]?.args[0]).toBe('8');
    expect(coords[0]?.globalAlpha).toBeCloseTo(0.62);
    expect(coords.some((call) => call.args[0] === 'a')).toBe(true);

    const strokes = context.calls.filter((call) => call.name === 'stroke');
    expect(strokes).toHaveLength(1);
    expect(strokes[0]?.strokeStyle).toBe(TEST_PALETTE.arrowBest);
    expect(strokes[0]?.globalAlpha).toBeCloseTo(0.9);
    expect(context.calls.filter((call) => call.name === 'fill')).toHaveLength(1);
    expect(context.calls.filter((call) => call.name === 'moveTo')).toHaveLength(2);
    expect(context.calls.filter((call) => call.name === 'lineTo')).toHaveLength(3);
  });

  it('reverses the board and arrow geometry for black orientation with a mistake arrow', () => {
    const context = createFakeContext();
    stubContext(context);

    renderBoardCanvas({
      fen: START_FEN,
      orientation: 'black',
      arrows: [{ from: 'g1', to: 'f3', tone: 'mistake' }],
      size: 400,
      palette: TEST_PALETTE,
    });

    const textCalls = context.calls.filter((call) => call.name === 'fillText');
    const coords = textCalls.filter((call) => !PIECE_GLYPHS.has(String(call.args[0])));
    expect(coords[0]?.args[0]).toBe('1');

    const stroke = context.calls.find((call) => call.name === 'stroke');
    expect(stroke?.strokeStyle).toBe(TEST_PALETTE.arrowMistake);
    expect(stroke?.globalAlpha).toBeCloseTo(0.85);
  });

  it('defaults to the standard export size and resolved palette', () => {
    const context = createFakeContext();
    stubContext(context);

    const canvas = renderBoardCanvas({ fen: START_FEN });

    expect(canvas.width).toBe(BOARD_EXPORT_SIZE);
    expect(canvas.height).toBe(BOARD_EXPORT_SIZE);
    const firstSquare = context.calls.find((call) => call.name === 'fillRect');
    expect(firstSquare?.fillStyle).toBe(FALLBACK_BOARD_PALETTE.light);
  });

  it('throws a friendly error when a 2D canvas is unavailable', () => {
    stubContext(null);
    expect(() => renderBoardCanvas({ fen: START_FEN })).toThrow(
      'PNG export is not supported in this browser.',
    );
  });
});

describe('boardPngBlob', () => {
  it('renders a PNG blob from the board canvas', async () => {
    stubContext(createFakeContext());
    let requestedType: string | undefined;
    const blob = new Blob(['png'], { type: 'image/png' });
    stubToBlob((callback, type) => {
      requestedType = type;
      callback(blob);
    });

    await expect(boardPngBlob({ fen: START_FEN, size: 640 })).resolves.toBe(blob);
    expect(requestedType).toBe('image/png');
  });

  it('rejects when the browser cannot encode the PNG', async () => {
    stubContext(createFakeContext());
    stubToBlob((callback) => callback(null));

    await expect(boardPngBlob({ fen: START_FEN })).rejects.toThrow(
      'Could not create the PNG image.',
    );
  });

  it('rejects when the canvas context is unavailable', async () => {
    stubContext(null);
    await expect(boardPngBlob({ fen: START_FEN })).rejects.toThrow(
      'PNG export is not supported in this browser.',
    );
  });
});
