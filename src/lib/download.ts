import { t } from '../i18n';

export function downloadBlob(filename: string, blob: Blob): void {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error(t('common.errors.downloadUnsupported'));
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}

export function downloadTextFile(
  filename: string,
  contents: string,
  type: string = 'application/json',
): void {
  downloadBlob(filename, new Blob([contents], { type }));
}
