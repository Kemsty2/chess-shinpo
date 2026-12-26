import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, downloadTextFile } from '../../lib/download';
import { boardPngBlob } from './boardExport';
import { PositionExport, type PositionExportProps } from './PositionExport';

vi.mock('../../lib/download', () => ({
  downloadBlob: vi.fn(),
  downloadTextFile: vi.fn(),
}));

vi.mock('./boardExport', () => ({
  boardPngBlob: vi.fn(),
}));

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const PGN = '[White "alexmorgan"]\n[Black "danielk"]\n\n1. e4 e5 *';

const PROPS: PositionExportProps = {
  fen: START_FEN,
  pgn: PGN,
  orientation: 'white',
  lastMove: { from: 'e2', to: 'e4' },
  arrows: [{ from: 'g1', to: 'f3', tone: 'best' }],
  fileBase: 'alexmorgan-vs-danielk-move-1',
  gameFileBase: 'alexmorgan-vs-danielk',
};

const downloadBlobMock = vi.mocked(downloadBlob);
const downloadTextFileMock = vi.mocked(downloadTextFile);
const boardPngBlobMock = vi.mocked(boardPngBlob);

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

function stubClipboard(value: { writeText: (text: string) => Promise<void> } | undefined) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  });
}

beforeEach(() => {
  downloadBlobMock.mockReset();
  downloadTextFileMock.mockReset();
  boardPngBlobMock.mockReset();
});

afterEach(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    delete (navigator as { clipboard?: unknown }).clipboard;
  }
});

describe('PositionExport', () => {
  it('keeps export actions collapsed until the disclosure is opened', () => {
    render(<PositionExport {...PROPS} />);

    const toggle = screen.getByRole('button', { name: /Export/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Copy FEN' })).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Copy FEN' })).toBeVisible();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Copy FEN' })).not.toBeInTheDocument();
  });

  it('copies the current FEN and announces success', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    stubClipboard({ writeText });
    render(<PositionExport {...PROPS} defaultOpen />);

    expect(screen.getByRole('group', { name: 'Export game' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy FEN' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(START_FEN));
    expect(screen.getByRole('status')).toHaveTextContent('FEN copied to clipboard.');
  });

  it('shows a clear error when copying fails or is unavailable', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('no'));
    stubClipboard({ writeText });
    const view = render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy FEN' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Could not copy FEN. Use Download FEN instead.',
      ),
    );

    stubClipboard(undefined);
    view.unmount();
    render(<PositionExport {...PROPS} defaultOpen />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy FEN' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Could not copy FEN. Use Download FEN instead.',
      ),
    );
  });

  it('downloads the FEN as a .fen file and reports failures', () => {
    render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Download FEN' }));
    expect(downloadTextFileMock).toHaveBeenCalledWith(
      'alexmorgan-vs-danielk-move-1.fen',
      `${START_FEN}\n`,
      'text/plain;charset=utf-8',
    );
    expect(screen.getByRole('status')).toHaveTextContent('FEN downloaded.');

    downloadTextFileMock.mockImplementationOnce(() => {
      throw new Error('unsupported');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download FEN' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not download FEN. Use Copy FEN instead.',
    );
  });

  it('copies the full game PGN and reports failures', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    stubClipboard({ writeText });
    const view = render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(PGN));
    expect(screen.getByRole('status')).toHaveTextContent('PGN copied to clipboard.');

    writeText.mockRejectedValueOnce(new Error('no'));
    fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Could not copy PGN. Use Download PGN instead.',
      ),
    );

    stubClipboard(undefined);
    view.unmount();
    render(<PositionExport {...PROPS} pgn={`${PGN}\n`} defaultOpen />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Could not copy PGN. Use Download PGN instead.',
      ),
    );
  });

  it('downloads the full game PGN with a single trailing newline and reports failures', () => {
    const view = render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Download PGN' }));
    expect(downloadTextFileMock).toHaveBeenLastCalledWith(
      'alexmorgan-vs-danielk.pgn',
      `${PGN}\n`,
      'text/plain;charset=utf-8',
    );
    expect(screen.getByRole('status')).toHaveTextContent('PGN downloaded.');

    view.rerender(<PositionExport {...PROPS} pgn={`${PGN}\n`} defaultOpen />);
    fireEvent.click(screen.getByRole('button', { name: 'Download PGN' }));
    expect(downloadTextFileMock).toHaveBeenLastCalledWith(
      'alexmorgan-vs-danielk.pgn',
      `${PGN}\n`,
      'text/plain;charset=utf-8',
    );

    downloadTextFileMock.mockImplementationOnce(() => {
      throw new Error('unsupported');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download PGN' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not download PGN. Use Copy PGN instead.',
    );
  });

  it('renders the current position as a PNG and downloads it', async () => {
    const blob = new Blob(['png-bytes'], { type: 'image/png' });
    boardPngBlobMock.mockResolvedValue(blob);
    render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Download PNG' }));

    expect(await screen.findByText('PNG downloaded.')).toBeInTheDocument();
    expect(boardPngBlobMock).toHaveBeenCalledWith({
      fen: PROPS.fen,
      orientation: PROPS.orientation,
      lastMove: PROPS.lastMove,
      arrows: PROPS.arrows,
    });
    expect(downloadBlobMock).toHaveBeenCalledWith('alexmorgan-vs-danielk-move-1.png', blob);
  });

  it('shows the PNG error and re-enables the controls', async () => {
    boardPngBlobMock.mockRejectedValue(new Error('PNG export is not supported in this browser.'));
    render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Download PNG' }));

    expect(
      await screen.findByText('PNG export is not supported in this browser.'),
    ).toBeInTheDocument();
    expect(downloadBlobMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Download PNG' })).toBeEnabled();
  });

  it('disables the export actions while the PNG is being generated', async () => {
    let resolvePng: (blob: Blob) => void = () => {};
    boardPngBlobMock.mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          resolvePng = resolve;
        }),
    );
    render(<PositionExport {...PROPS} defaultOpen />);

    fireEvent.click(screen.getByRole('button', { name: 'Download PNG' }));
    expect(screen.getByRole('button', { name: 'Copy FEN' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Download FEN' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy PGN' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Download PGN' })).toBeDisabled();
    expect(boardPngBlobMock).toHaveBeenCalledTimes(1);

    resolvePng(new Blob(['png'], { type: 'image/png' }));
    expect(await screen.findByText('PNG downloaded.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy FEN' })).toBeEnabled();
  });
});
