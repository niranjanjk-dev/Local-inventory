import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StorageLocation, VaultItem } from '../types';
import { getLocalISODate } from './notifications';
import { toPdfSafeText, fitPdfLine } from '../utils/pdfText';

export function encodeLocationQr(locationId: string): string {
  return `involoc://loc/${locationId}`;
}

export function encodeItemQr(itemId: string): string {
  return `involoc://item/${itemId}`;
}

export function parseQrPayload(
  raw: string
): { type: 'location' | 'item'; id: string } | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith('involoc://loc/')) {
    const id = trimmed.slice('involoc://loc/'.length).trim();
    return id ? { type: 'location', id } : null;
  }
  if (trimmed.startsWith('involoc://item/')) {
    const id = trimmed.slice('involoc://item/'.length).trim();
    return id ? { type: 'item', id } : null;
  }
  return null;
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 320,
    margin: 1,
    color: {
      dark: '#09090b',
      light: '#ffffff',
    },
  });
}

async function deliverPdf(doc: jsPDF, fileName: string, shareTitle: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const dataUri = doc.output('datauristring');
    const base64 = dataUri.split(',')[1] || '';
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: shareTitle,
      url: saved.uri,
      dialogTitle: shareTitle,
    });
    return;
  }
  doc.save(fileName);
}

/**
 * Generates an A4 printable QR label sticker sheet (3 x 5 labels per page)
 * for storage bins, shelves, and drawers.
 */
export async function exportLocationQrLabelsPdf(
  locations: StorageLocation[],
  items: VaultItem[]
): Promise<void> {
  if (locations.length === 0) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const cols = 3;
  const rows = 5;
  const gapX = 4;
  const gapY = 4;
  const labelW = (pageWidth - margin * 2 - gapX * (cols - 1)) / cols;
  const labelH = 49;
  const startY = 20;

  const drawHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27);
    doc.text('INVOLOC  •  STORAGE BIN QR LABELS', margin, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(`Generated ${getLocalISODate()}`, pageWidth - margin, 12, {
      align: 'right',
    });
  };

  drawHeader();

  for (let idx = 0; idx < locations.length; idx++) {
    const loc = locations[idx];
    const perPage = cols * rows;
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
      drawHeader();
    }

    const pageIdx = idx % perPage;
    const col = pageIdx % cols;
    const row = Math.floor(pageIdx / cols);
    const x = margin + col * (labelW + gapX);
    const y = startY + row * (labelH + gapY);

    // Label border
    doc.setDrawColor(212, 212, 216);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, labelW, labelH, 2.5, 2.5, 'S');

    const qrData = await generateQrDataUrl(encodeLocationQr(loc.id));
    const qrSize = 26;
    doc.addImage(qrData, 'PNG', x + (labelW - qrSize) / 2, y + 3.5, qrSize, qrSize);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(24, 24, 27);
    const maxTextW = labelW - 6;
    const titleLine = fitPdfLine(doc, loc.name, maxTextW);
    doc.text(titleLine, x + labelW / 2, y + 34.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(113, 113, 122);
    const safePath = toPdfSafeText(loc.path);
    const pathLines = doc.splitTextToSize(safePath, maxTextW) as string[];
    const displayPath =
      pathLines.length > 1
        ? fitPdfLine(doc, safePath, maxTextW)
        : fitPdfLine(doc, pathLines[0] || safePath, maxTextW);
    doc.text(displayPath, x + labelW / 2, y + 39.5, { align: 'center' });

    const count = items.filter((i) => i.locationId === loc.id).length;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(63, 63, 70);
    doc.text(`${count} ${count === 1 ? 'item' : 'items'}`, x + labelW / 2, y + 44.5, {
      align: 'center',
    });
  }

  await deliverPdf(
    doc,
    `involoc-location-qr-labels-${getLocalISODate()}.pdf`,
    'Print or Share Location QR Labels'
  );
}

/**
 * Exports a single clean component QR label PDF card.
 */
export async function exportItemQrLabelPdf(item: VaultItem): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const x = 18;
  const y = 22;
  const w = 80;
  const h = 52;

  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.5);
  doc.roundedRect(x, y, w, h, 3, 3, 'S');

  const qrData = await generateQrDataUrl(encodeItemQr(item.id));
  doc.addImage(qrData, 'PNG', x + 5, y + 7, 34, 34);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text('INVOLOC COMPONENT', x + 43, y + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  const rightTextW = w - 46;
  const nameLines = doc.splitTextToSize(toPdfSafeText(item.name), rightTextW) as string[];
  const clampedNameLines = nameLines.slice(0, 2).map((line, i) =>
    i === 1 && nameLines.length > 2 ? fitPdfLine(doc, `${line}...`, rightTextW) : fitPdfLine(doc, line, rightTextW)
  );
  doc.text(clampedNameLines, x + 43, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  if (item.modelNumber) {
    doc.text(fitPdfLine(doc, `Part #: ${item.modelNumber}`, rightTextW), x + 43, y + 31);
  }
  if (item.locationPath) {
    doc.text(fitPdfLine(doc, item.locationPath, rightTextW), x + 43, y + 37);
  }
  doc.text(`Qty: ${item.quantity}`, x + 43, y + 44);

  const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'item';
  await deliverPdf(doc, `${slug}-qr-label.pdf`, `QR Label - ${item.name}`);
}
