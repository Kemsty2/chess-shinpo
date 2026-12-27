import type { BoardArrow } from '../../components/chess/Board';
import { t } from '../../i18n';
import {
  arrowSvgGeometry,
  fenToSquares,
  orientSquares,
  PIECE_GLYPHS,
  type Orientation,
} from '../../components/chess/board-utils';

export const BOARD_EXPORT_SIZE = 1024;

const PIECE_FONT =
  '"Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", "DejaVu Sans", serif';
const COORD_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export interface BoardExportPalette {
  light: string;
  dark: string;
  lastMove: string;
  whitePiece: string;
  blackPiece: string;
  arrowBest: string;
  arrowMistake: string;
}

/** Light-theme fallbacks mirroring tokens.css when computed styles are unavailable. */
export const FALLBACK_BOARD_PALETTE: BoardExportPalette = {
  light: '#eedfc5',
  dark: '#b0855b',
  lastMove: 'rgba(244, 215, 116, 0.55)',
  whitePiece: '#f7f4ee',
  blackPiece: '#1e3329',
  arrowBest: '#2f5d49',
  arrowMistake: '#a32626',
};

function readToken(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = styles.getPropertyValue(name).trim();
  return value || fallback;
}

export function resolveBoardExportPalette(root?: Element | null): BoardExportPalette {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return FALLBACK_BOARD_PALETTE;
  }
  const styles = window.getComputedStyle(target);
  return {
    light: readToken(styles, '--board-light', FALLBACK_BOARD_PALETTE.light),
    dark: readToken(styles, '--board-dark', FALLBACK_BOARD_PALETTE.dark),
    lastMove: readToken(styles, '--board-last-move', FALLBACK_BOARD_PALETTE.lastMove),
    whitePiece: readToken(styles, '--on-ink', FALLBACK_BOARD_PALETTE.whitePiece),
    blackPiece: readToken(styles, '--ink', FALLBACK_BOARD_PALETTE.blackPiece),
    arrowBest: readToken(styles, '--arrow-best', FALLBACK_BOARD_PALETTE.arrowBest),
    arrowMistake: readToken(styles, '--arrow-mistake', FALLBACK_BOARD_PALETTE.arrowMistake),
  };
}

export interface PositionFileBaseOptions {
  whiteUsername: string;
  blackUsername: string;
  ply: number;
  previewIndex?: number | null;
}

function sanitizeFilePart(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'player';
}

export function gameFileBase(whiteUsername: string, blackUsername: string): string {
  return `${sanitizeFilePart(whiteUsername)}-vs-${sanitizeFilePart(blackUsername)}`;
}

export function positionFileBase({
  whiteUsername,
  blackUsername,
  ply,
  previewIndex = null,
}: PositionFileBaseOptions): string {
  let position: string;
  if (previewIndex !== null) {
    position = `line-${previewIndex + 1}`;
  } else if (ply <= 0) {
    position = 'start';
  } else {
    position = `move-${ply}`;
  }
  return `${gameFileBase(whiteUsername, blackUsername)}-${position}`;
}

export interface PositionExportOptions {
  fen: string;
  orientation?: Orientation;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  size?: number;
  palette?: BoardExportPalette;
}

function drawBoard(
  context: CanvasRenderingContext2D,
  size: number,
  options: PositionExportOptions,
): void {
  const orientation = options.orientation ?? 'white';
  const palette = options.palette ?? resolveBoardExportPalette();
  const squares = orientSquares(fenToSquares(options.fen), orientation);
  const squareSize = size / 8;
  const lastMove = options.lastMove ?? null;
  const arrows = options.arrows ?? [];

  for (const [index, square] of squares.entries()) {
    const col = index % 8;
    const row = Math.floor(index / 8);
    const x = col * squareSize;
    const y = row * squareSize;
    context.fillStyle = square.dark ? palette.dark : palette.light;
    context.fillRect(x, y, squareSize, squareSize);
    if (lastMove && (square.square === lastMove.from || square.square === lastMove.to)) {
      context.fillStyle = palette.lastMove;
      context.fillRect(x, y, squareSize, squareSize);
    }
  }

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `${Math.round(squareSize * 0.78)}px ${PIECE_FONT}`;
  for (const [index, square] of squares.entries()) {
    if (!square.piece) continue;
    const glyph = PIECE_GLYPHS[square.piece.type];
    if (!glyph) continue;
    const col = index % 8;
    const row = Math.floor(index / 8);
    const cx = col * squareSize + squareSize / 2;
    const cy = row * squareSize + squareSize / 2 - squareSize * 0.02;
    if (square.piece.color === 'w') {
      context.lineWidth = Math.max(2, Math.round(size * 0.0022));
      context.lineJoin = 'round';
      context.strokeStyle = palette.blackPiece;
      context.strokeText(glyph, cx, cy);
      context.fillStyle = palette.whitePiece;
      context.fillText(glyph, cx, cy);
    } else {
      context.fillStyle = palette.blackPiece;
      context.fillText(glyph, cx, cy);
    }
  }

  context.font = `700 ${Math.max(10, Math.round(size * 0.022))}px ${COORD_FONT}`;
  context.globalAlpha = 0.62;
  for (const [index, square] of squares.entries()) {
    const col = index % 8;
    const row = Math.floor(index / 8);
    context.fillStyle = square.dark ? palette.light : palette.dark;
    if (col === 0) {
      context.textAlign = 'left';
      context.textBaseline = 'top';
      context.fillText(
        String(square.rank),
        col * squareSize + squareSize * 0.06,
        row * squareSize + squareSize * 0.05,
      );
    }
    if (row === 7) {
      context.textAlign = 'right';
      context.textBaseline = 'bottom';
      context.fillText(
        square.square.slice(0, 1),
        col * squareSize + squareSize * 0.94,
        row * squareSize + squareSize * 0.95,
      );
    }
  }
  context.globalAlpha = 1;

  for (const arrow of arrows) {
    const geometry = arrowSvgGeometry(arrow, orientation);
    if (!geometry) continue;
    const color = arrow.tone === 'best' ? palette.arrowBest : palette.arrowMistake;
    context.globalAlpha = arrow.tone === 'best' ? 0.9 : 0.85;
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = squareSize * 0.17;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(geometry.line.x1 * squareSize, geometry.line.y1 * squareSize);
    context.lineTo(geometry.line.x2 * squareSize, geometry.line.y2 * squareSize);
    context.stroke();

    const points = geometry.head.split(' ').map((pair) => {
      const [rawX, rawY] = pair.split(',');
      return {
        x: Number(rawX ?? 0) * squareSize,
        y: Number(rawY ?? 0) * squareSize,
      };
    });
    const first = points[0];
    const second = points[1];
    const third = points[2];
    if (!first || !second || !third) continue;
    context.beginPath();
    context.moveTo(first.x, first.y);
    context.lineTo(second.x, second.y);
    context.lineTo(third.x, third.y);
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 1;
}

export function renderBoardCanvas(options: PositionExportOptions): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const size = options.size ?? BOARD_EXPORT_SIZE;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error(t('games.export.pngUnsupported'));
  }
  drawBoard(context, size, options);
  return canvas;
}

export async function boardPngBlob(options: PositionExportOptions): Promise<Blob> {
  const canvas = renderBoardCanvas(options);
  return new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error(t('games.export.pngUnsupported')));
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(t('games.export.pngCreateError')));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
