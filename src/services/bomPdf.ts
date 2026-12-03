import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Project, VaultItem } from '../types';
import { getLocalISODate } from './notifications';
import { toPdfSafeText } from '../utils/pdfText';

/**
 * Generates and exports a clean, structured A4 PDF Bill of Materials (BOM)
 * for a project, working offline on both Web/PWA and Capacitor Android.
 */
export async function exportProjectBomPdf(
  project: Project,
  vaultItems: VaultItem[]
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const exportDate = getLocalISODate();

  const needed = project.bomItems.filter((b) => b.source === 'inventory');
  const toBuy = project.bomItems.filter((b) => b.source === 'to_buy');

  const totalNeededUnits = needed.reduce((sum, b) => sum + b.requiredQty, 0);
  const totalBuyUnits = toBuy.reduce((sum, b) => sum + b.requiredQty, 0);
  const remainingBuyCount = toBuy.filter((b) => !b.isAcquired).length;

  const shortagesCount = needed.filter((b) => {
    if (!b.itemId) return false;
    const stock = vaultItems.find((i) => i.id === b.itemId)?.quantity ?? 0;
    return stock < b.requiredQty;
  }).length;

  const totalEstCost = toBuy.reduce(
    (sum, b) => sum + (b.estimatedPrice ? b.estimatedPrice * b.requiredQty : 0),
    0
  );

  // ── Header Band ─────────────────────────────────────────────────────────────
  doc.setFillColor(24, 24, 27); // zinc-900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(161, 161, 170);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('INVOLOC  •  BILL OF MATERIALS', margin, 9);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  const safeProjName = toPdfSafeText(project.name);
  const titleLines = doc.splitTextToSize(safeProjName, contentWidth - 46);
  doc.text(titleLines[0] || safeProjName, margin, 18.5);

  // Right status & date in header
  const statusLabel = project.status.replace('_', ' ').toUpperCase();
  doc.setFontSize(8);
  doc.setTextColor(228, 228, 231);
  doc.text(statusLabel, pageWidth - margin, 11.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(161, 161, 170);
  doc.text(`Date: ${exportDate}`, pageWidth - margin, 18.5, { align: 'right' });

  let cursorY = 35;

  // Optional description
  if (project.description?.trim()) {
    doc.setTextColor(82, 82, 91);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const descLines = doc.splitTextToSize(toPdfSafeText(project.description.trim()), contentWidth);
    doc.text(descLines, margin, cursorY);
    cursorY += descLines.length * 4.5 + 4;
  }

  // ── 4-Column Summary Cards ──────────────────────────────────────────────────
  const boxGap = 3;
  const boxWidth = (contentWidth - boxGap * 3) / 4;
  const boxHeight = 16;

  const summaryBoxes = [
    {
      label: 'NEEDED PARTS',
      value: `${needed.length} (${totalNeededUnits} pcs)`,
    },
    {
      label: 'TO BUY',
      value: `${remainingBuyCount}/${toBuy.length} (${totalBuyUnits} pcs)`,
    },
    {
      label: 'STOCK SHORTAGES',
      value: shortagesCount === 0 ? 'None' : `${shortagesCount} short`,
    },
    {
      label: 'EST. BUY COST',
      value: `$${totalEstCost.toFixed(2)}`,
    },
  ];

  summaryBoxes.forEach((box, idx) => {
    const x = margin + idx * (boxWidth + boxGap);
    doc.setFillColor(244, 244, 245); // zinc-100
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(x, cursorY, boxWidth, boxHeight, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(113, 113, 122);
    doc.text(box.label, x + 3, cursorY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 24, 27);
    doc.text(box.value, x + 3, cursorY + 12.2);
  });

  cursorY += boxHeight + 9;

  // ── Section 1: Components Needed (From Vault) ───────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`1. Components Needed (${needed.length})`, margin, cursorY);
  cursorY += 3;

  if (needed.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(113, 113, 122);
    doc.text('No components selected from inventory for this project.', margin, cursorY + 5);
    cursorY += 12;
  } else {
    const neededRows = needed.map((b, index) => {
      const vaultItem = b.itemId
        ? vaultItems.find((i) => i.id === b.itemId)
        : undefined;
      const inStock = vaultItem ? String(vaultItem.quantity) : '-';
      const location = vaultItem?.locationPath ? toPdfSafeText(vaultItem.locationPath) : '-';
      let readiness = 'Custom';
      if (vaultItem) {
        const diff = vaultItem.quantity - b.requiredQty;
        readiness = diff >= 0 ? 'Ready' : `Short ${Math.abs(diff)}`;
      }
      return [
        String(index + 1),
        toPdfSafeText(b.name),
        String(b.requiredQty),
        inStock,
        location,
        readiness,
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['#', 'Component', 'Qty', 'In Stock', 'Storage Location', 'Status']],
      body: neededRows,
      theme: 'grid',
      headStyles: {
        fillColor: [24, 24, 27],
        textColor: [255, 255, 255],
        fontSize: 8.2,
        fontStyle: 'bold',
        cellPadding: 2.8,
      },
      bodyStyles: {
        fontSize: 8.5,
        textColor: [39, 39, 42],
        cellPadding: 2.6,
        lineColor: [228, 228, 231],
        lineWidth: 0.2,
      },
      alternateRowStyles: {
        fillColor: [250, 250, 250],
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 'auto', fontStyle: 'bold' },
        2: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 18, halign: 'center' },
        4: { cellWidth: 46 },
        5: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 5) {
          const val = String(data.cell.raw || '');
          if (val.startsWith('Short')) {
            data.cell.styles.textColor = [180, 83, 9];
          } else if (val === 'Ready') {
            data.cell.styles.textColor = [4, 120, 87];
          }
        }
      },
    });

    const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable?.finalY;
    cursorY = (lastY ?? cursorY + 20) + 10;
  }

  // Ensure enough space before Section 2 header
  if (cursorY > pageHeight - 40) {
    doc.addPage();
    cursorY = 18;
  }

  // ── Section 2: Components To Buy ────────────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`2. Components To Buy (${toBuy.length})`, margin, cursorY);
  cursorY += 3;

  if (toBuy.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(113, 113, 122);
    doc.text('No components marked to purchase for this project.', margin, cursorY + 5);
  } else {
    const buyRows = toBuy.map((b, index) => {
      const unitStr =
        b.estimatedPrice !== undefined ? `$${b.estimatedPrice.toFixed(2)}` : '-';
      const lineTotalStr =
        b.estimatedPrice !== undefined
          ? `$${(b.estimatedPrice * b.requiredQty).toFixed(2)}`
          : '-';
      const storeNotes = toPdfSafeText([b.storeOrLink, b.notes].filter(Boolean).join(' - ') || '-');
      return [
        String(index + 1),
        toPdfSafeText(b.name),
        String(b.requiredQty),
        unitStr,
        lineTotalStr,
        storeNotes,
        b.isAcquired ? 'Bought' : 'Pending',
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['#', 'Component', 'Qty', 'Unit Price', 'Total', 'Store / Notes', 'Status']],
      body: buyRows,
      foot: [
        [
          '',
          'Estimated Total Purchase',
          String(totalBuyUnits),
          '',
          `$${totalEstCost.toFixed(2)}`,
          '',
          '',
        ],
      ],
      theme: 'grid',
      headStyles: {
        fillColor: [24, 24, 27],
        textColor: [255, 255, 255],
        fontSize: 8.2,
        fontStyle: 'bold',
        cellPadding: 2.8,
      },
      bodyStyles: {
        fontSize: 8.5,
        textColor: [39, 39, 42],
        cellPadding: 2.6,
        lineColor: [228, 228, 231],
        lineWidth: 0.2,
      },
      footStyles: {
        fillColor: [244, 244, 245],
        textColor: [24, 24, 27],
        fontSize: 8.5,
        fontStyle: 'bold',
        cellPadding: 2.8,
      },
      alternateRowStyles: {
        fillColor: [250, 250, 250],
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 'auto', fontStyle: 'bold' },
        2: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 20, halign: 'right' },
        4: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
        5: { cellWidth: 42 },
        6: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          const val = String(data.cell.raw || '');
          if (val === 'Bought') {
            data.cell.styles.textColor = [4, 120, 87];
          } else {
            data.cell.styles.textColor = [82, 82, 91];
          }
        }
      },
    });
  }

  // ── Page Footers ────────────────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(161, 161, 170);
    doc.text('Involoc Local Inventory • Offline BOM Export', margin, pageHeight - 8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const safeSlug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'project';
  const fileName = `${safeSlug}-bom-${exportDate}.pdf`;

  if (Capacitor.isNativePlatform()) {
    const dataUri = doc.output('datauristring');
    const base64 = dataUri.split(',')[1] || '';
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: `${project.name} - BOM PDF`,
      url: saved.uri,
      dialogTitle: 'Save or Share Project BOM PDF',
    });
    return;
  }

  doc.save(fileName);
}
