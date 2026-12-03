import { jsPDF } from 'jspdf';

/**
 * Converts Unicode glyphs unsupported by jsPDF's built-in WinAnsi Helvetica font
 * (such as "→" which otherwise renders as corrupted wide characters) into clean ASCII.
 */
export function toPdfSafeText(input: string): string {
  return input
    .replace(/\s*→\s*/g, ' > ')
    .replace(/\s*←\s*/g, ' < ')
    .replace(/[—–]/g, '-')
    .replace(/✓/g, 'OK')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '');
}

/**
 * Truncates text with an ellipsis so its rendered width never exceeds maxWidthMm.
 */
export function fitPdfLine(doc: jsPDF, text: string, maxWidthMm: number): string {
  const safe = toPdfSafeText(text).trim();
  if (!safe || doc.getTextWidth(safe) <= maxWidthMm) return safe;

  const ellipsis = '...';
  let end = safe.length;
  while (end > 0 && doc.getTextWidth(safe.slice(0, end).trimEnd() + ellipsis) > maxWidthMm) {
    end--;
  }
  return safe.slice(0, end).trimEnd() + ellipsis;
}
