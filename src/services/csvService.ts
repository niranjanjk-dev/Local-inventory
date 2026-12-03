import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  VaultItem,
  Category,
  StorageLocation,
  Project,
} from '../types';
import { SAMPLE_IMAGES } from '../data/sampleData';
import { getLocalISODate } from './notifications';

export interface OrderListEntry {
  id: string;
  source: 'low_stock' | 'bom' | 'wishlist';
  name: string;
  quantity: number;
  estimatedPrice?: number;
  store: string;
  storeOrLink?: string;
  context: string;
  vaultItemId?: string;
  projectId?: string;
  bomItemId?: string;
  wishlistId?: string;
  categoryId?: string;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers: string[], rows: (string | number | undefined | null)[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

async function deliverCsv(fileName: string, csvContent: string, title: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: csvContent,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title,
      url: saved.uri,
      dialogTitle: title,
    });
    return;
  }

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportInventoryCsv(
  items: VaultItem[],
  categories: Category[]
): Promise<void> {
  const headers = [
    'Name',
    'Category',
    'Subcategory',
    'Quantity',
    'MinQuantity',
    'Brand',
    'ModelNumber',
    'Condition',
    'Location',
    'PurchasePrice',
    'PurchaseDate',
    'DatasheetURL',
    'ProductURL',
    'Tags',
    'Notes',
  ];

  const rows = items.map((item) => {
    const cat = categories.find((c) => c.id === item.categoryId);
    return [
      item.name,
      cat?.name || 'Miscellaneous',
      item.subcategory || '',
      item.quantity,
      item.minQuantity ?? '',
      item.brand || '',
      item.modelNumber || '',
      item.condition || '',
      item.locationPath || '',
      item.purchasePrice ?? '',
      item.purchaseDate || '',
      item.datasheetUrl || '',
      item.productUrl || '',
      (item.tags || []).join('; '),
      item.notes || '',
    ];
  });

  const csv = buildCsv(headers, rows);
  await deliverCsv(
    `involoc-inventory-${getLocalISODate()}.csv`,
    csv,
    'Export Inventory CSV'
  );
}

export async function exportBomCsv(
  project: Project,
  items: VaultItem[]
): Promise<void> {
  const headers = [
    'Section',
    'Component',
    'Qty',
    'InStock',
    'UnitPrice',
    'LineTotal',
    'StoreOrLink',
    'Notes',
    'Status',
  ];

  const rows = project.bomItems.map((b) => {
    const vaultItem = b.itemId ? items.find((i) => i.id === b.itemId) : undefined;
    const inStock = vaultItem ? vaultItem.quantity : '';
    const lineTotal =
      b.estimatedPrice !== undefined
        ? (b.estimatedPrice * b.requiredQty).toFixed(2)
        : '';
    const status =
      b.source === 'inventory'
        ? vaultItem
          ? vaultItem.quantity >= b.requiredQty
            ? 'Ready'
            : `Short ${b.requiredQty - vaultItem.quantity}`
          : 'Custom'
        : b.isAcquired
          ? 'Bought'
          : 'To Buy';

    return [
      b.source === 'inventory' ? 'Needed (Vault)' : 'To Buy',
      b.name,
      b.requiredQty,
      inStock,
      b.estimatedPrice ?? '',
      lineTotal,
      b.storeOrLink || '',
      b.notes || '',
      status,
    ];
  });

  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'project';
  await deliverCsv(
    `${slug}-bom-${getLocalISODate()}.csv`,
    buildCsv(headers, rows),
    `Export ${project.name} BOM CSV`
  );
}

export async function exportOrderListCsv(entries: OrderListEntry[]): Promise<void> {
  const headers = [
    'Store',
    'Source',
    'Component',
    'Qty',
    'EstUnitPrice',
    'LineTotal',
    'Link',
    'Reason / Context',
  ];

  const rows = entries.map((e) => [
    e.store,
    e.source === 'low_stock' ? 'Low Stock' : e.source === 'bom' ? 'Project BOM' : 'Wishlist',
    e.name,
    e.quantity,
    e.estimatedPrice ?? '',
    e.estimatedPrice !== undefined ? (e.estimatedPrice * e.quantity).toFixed(2) : '',
    e.storeOrLink || '',
    e.context,
  ]);

  await deliverCsv(
    `involoc-order-list-${getLocalISODate()}.csv`,
    buildCsv(headers, rows),
    'Export Order List CSV'
  );
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes, and multiline cells.
 */
function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export function parseInventoryCsvImport(
  rawText: string,
  existingCategories: Category[],
  existingLocations: StorageLocation[]
): {
  items: VaultItem[];
  newCategories: Category[];
  newLocations: StorageLocation[];
} {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) {
    throw new Error('CSV file must include a header row and at least one item row.');
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIndex = (aliases: string[]) =>
    headers.findIndex((h) => aliases.includes(h));

  const nameIdx = colIndex(['name', 'itemname', 'component', 'title']);
  if (nameIdx === -1) {
    throw new Error('CSV header must include a "Name" or "Component" column.');
  }

  const catIdx = colIndex(['category', 'folder', 'collection']);
  const subIdx = colIndex(['subcategory', 'subfolder']);
  const qtyIdx = colIndex(['quantity', 'qty', 'stock', 'count']);
  const minQtyIdx = colIndex(['minquantity', 'minqty', 'min']);
  const brandIdx = colIndex(['brand', 'manufacturer', 'maker']);
  const modelIdx = colIndex(['modelnumber', 'model', 'partnumber', 'mpn', 'sku']);
  const condIdx = colIndex(['condition']);
  const locIdx = colIndex(['location', 'locationpath', 'bin', 'drawer']);
  const priceIdx = colIndex(['purchaseprice', 'price', 'cost', 'unitprice']);
  const dateIdx = colIndex(['purchasedate', 'date']);
  const dsIdx = colIndex(['datasheeturl', 'datasheet']);
  const prodIdx = colIndex(['producturl', 'storeurl', 'link', 'url']);
  const tagsIdx = colIndex(['tags', 'tag']);
  const notesIdx = colIndex(['notes', 'note', 'description']);

  const allCats = [...existingCategories];
  const newCategories: Category[] = [];
  const allLocs = [...existingLocations];
  const newLocations: StorageLocation[] = [];
  const items: VaultItem[] = [];
  const now = Date.now();

  const validConditions = new Set([
    'Mint / New',
    'Like New',
    'Good',
    'Fair',
    'Parts Only',
  ]);

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const name = (row[nameIdx] || '').trim();
    if (!name) continue;

    // Resolve or create category
    let categoryId = existingCategories.find((c) => !c.parentId)?.id || 'cat_misc';
    const catName = catIdx >= 0 ? (row[catIdx] || '').trim() : '';
    if (catName) {
      const match = allCats.find(
        (c) => !c.parentId && c.name.toLowerCase() === catName.toLowerCase()
      );
      if (match) {
        categoryId = match.id;
      } else {
        const created: Category = {
          id: `cat_csv_${now}_${newCategories.length}`,
          name: catName,
          icon: 'Package',
          color: 'pattern-solid-zinc-600',
          isCustom: true,
        };
        allCats.push(created);
        newCategories.push(created);
        categoryId = created.id;
      }
    }

    // Resolve or create location
    let locationId: string | undefined;
    let locationPath: string | undefined;
    const locName = locIdx >= 0 ? (row[locIdx] || '').trim() : '';
    if (locName) {
      const match = allLocs.find(
        (l) =>
          l.path.toLowerCase() === locName.toLowerCase() ||
          l.name.toLowerCase() === locName.toLowerCase()
      );
      if (match) {
        locationId = match.id;
        locationPath = match.path;
      } else {
        const shortName = locName.split('→').pop()?.trim() || locName;
        const createdLoc: StorageLocation = {
          id: `loc_csv_${now}_${newLocations.length}`,
          name: shortName,
          path: locName,
          createdAt: now,
        };
        allLocs.push(createdLoc);
        newLocations.push(createdLoc);
        locationId = createdLoc.id;
        locationPath = createdLoc.path;
      }
    }

    const rawCond = condIdx >= 0 ? (row[condIdx] || '').trim() : '';
    const condition = validConditions.has(rawCond)
      ? (rawCond as VaultItem['condition'])
      : undefined;

    const rawTags = tagsIdx >= 0 ? (row[tagsIdx] || '').trim() : '';
    const tags = rawTags
      ? rawTags
          .split(/[;|]/)
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      : [];

    const parsedQty = qtyIdx >= 0 ? parseInt(row[qtyIdx] || '1', 10) : 1;
    const parsedMin =
      minQtyIdx >= 0 && row[minQtyIdx] ? parseInt(row[minQtyIdx], 10) : undefined;
    const parsedPrice =
      priceIdx >= 0 && row[priceIdx] ? parseFloat(row[priceIdx]) : undefined;

    items.push({
      id: `item_csv_${now}_${r}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      images: [SAMPLE_IMAGES.arduino],
      categoryId,
      subcategory: subIdx >= 0 ? row[subIdx]?.trim() || undefined : undefined,
      quantity: Number.isNaN(parsedQty) ? 1 : Math.max(0, parsedQty),
      minQuantity: parsedMin !== undefined && !Number.isNaN(parsedMin) ? Math.max(0, parsedMin) : undefined,
      condition,
      brand: brandIdx >= 0 ? row[brandIdx]?.trim() || undefined : undefined,
      modelNumber: modelIdx >= 0 ? row[modelIdx]?.trim() || undefined : undefined,
      tags,
      locationId,
      locationPath,
      purchasePrice:
        parsedPrice !== undefined && !Number.isNaN(parsedPrice) ? parsedPrice : undefined,
      purchaseDate: dateIdx >= 0 ? row[dateIdx]?.trim() || undefined : undefined,
      datasheetUrl: dsIdx >= 0 ? row[dsIdx]?.trim() || undefined : undefined,
      productUrl: prodIdx >= 0 ? row[prodIdx]?.trim() || undefined : undefined,
      notes: notesIdx >= 0 ? row[notesIdx]?.trim() || undefined : undefined,
      isFavorite: false,
      createdAt: now + r,
      updatedAt: now + r,
    });
  }

  return { items, newCategories, newLocations };
}
