import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, downloadTextFile } from './download';

interface UrlControl {
  create?: typeof URL.createObjectURL;
  revoke?: typeof URL.revokeObjectURL;
}

const original: UrlControl = {
  create: URL.createObjectURL,
  revoke: URL.revokeObjectURL,
};

function restoreUrl() {
  if (original.create) {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: original.create,
    });
  } else {
    delete (URL as unknown as Record<string, unknown>).createObjectURL;
  }
  if (original.revoke) {
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: original.revoke,
    });
  } else {
    delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
  }
}

afterEach(() => {
  restoreUrl();
});

describe('downloadTextFile', () => {
  it('downloads a blob and revokes the object URL', () => {
    const create = vi.fn<(blob: Blob) => string>();
    create.mockReturnValue('blob:mock-url');
    const revoke = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: create,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revoke,
    });
    let clicked: { href: string; download: string } | null = null;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked = { href: this.getAttribute('href') ?? '', download: this.download };
    });

    downloadTextFile('backup.json', '{"app":"chess-shinpo"}');

    expect(create).toHaveBeenCalledTimes(1);
    const blob = create.mock.calls[0]?.[0];
    expect(blob?.type).toBe('application/json');
    expect(clicked).toEqual({ href: 'blob:mock-url', download: 'backup.json' });
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:mock-url');
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('supports a custom MIME type', () => {
    const create = vi.fn<(blob: Blob) => string>();
    create.mockReturnValue('blob:text');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: create,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadTextFile('notes.txt', 'hello', 'text/plain');

    const blob = create.mock.calls[0]?.[0];
    expect(blob?.type).toBe('text/plain');
  });

  it('downloads an existing blob with its own MIME type', () => {
    const create = vi.fn<(blob: Blob) => string>();
    create.mockReturnValue('blob:png');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: create,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
    let clicked: { href: string; download: string } | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked = { href: this.getAttribute('href') ?? '', download: this.download };
    });

    const blob = new Blob(['png-bytes'], { type: 'image/png' });
    downloadBlob('board.png', blob);

    expect(create).toHaveBeenCalledWith(blob);
    expect(clicked).toEqual({ href: 'blob:png', download: 'board.png' });
  });

  it('throws a friendly error when downloads are unavailable', () => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(() => downloadTextFile('backup.json', '{}')).toThrow(
      'Downloads are not supported in this browser.',
    );
  });
});
