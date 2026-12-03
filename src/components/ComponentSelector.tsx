import React, { useState, useMemo } from 'react';
import { VaultItem, Category } from '../types';
import { getPhotoUrl } from '../utils/fileSystem';
import { haptic } from '../utils/haptics';
import { Search, Plus, Minus, Check, Package, X } from 'lucide-react';

export interface SelectedComponentEntry {
  key: string; // itemId or custom key
  itemId?: string;
  name: string;
  quantity: number;
  image?: string;
  availableStock?: number;
}

interface ComponentSelectorProps {
  items: VaultItem[];
  categories: Category[];
  selected: SelectedComponentEntry[];
  onChangeSelected: (next: SelectedComponentEntry[]) => void;
  enforceMaxStock?: boolean;
  allowCustomEntry?: boolean;
  customPlaceholder?: string;
  onAddCustom?: (name: string, quantity: number) => void;
  showStockStatus?: boolean;
}

/**
 * Shared searchable component picker used by both Borrow/Lend and Project BOM Creator
 * so adding vault components or custom elements stays fast and consistent.
 */
export const ComponentSelector: React.FC<ComponentSelectorProps> = ({
  items,
  categories,
  selected,
  onChangeSelected,
  enforceMaxStock = false,
  allowCustomEntry = true,
  customPlaceholder = 'Or type a component not in Vault...',
  onAddCustom,
  showStockStatus = true,
}) => {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [customName, setCustomName] = useState('');
  const [customQty, setCustomQty] = useState(1);

  const topCategories = useMemo(
    () => categories.filter((c) => !c.parentId),
    [categories]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCat = catFilter === 'all' || item.categoryId === catFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.brand?.toLowerCase().includes(q) ||
        item.modelNumber?.toLowerCase().includes(q) ||
        item.tags?.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, query, catFilter]);

  const getSelectedEntry = (itemId: string) =>
    selected.find((s) => s.itemId === itemId);

  const handleAddItem = (item: VaultItem) => {
    if (enforceMaxStock && item.quantity <= 0) return;
    haptic.selection();
    const existing = getSelectedEntry(item.id);
    if (existing) {
      const nextQty = enforceMaxStock
        ? Math.min(item.quantity, existing.quantity + 1)
        : existing.quantity + 1;
      onChangeSelected(
        selected.map((s) =>
          s.key === existing.key ? { ...s, quantity: nextQty } : s
        )
      );
    } else {
      onChangeSelected([
        ...selected,
        {
          key: item.id,
          itemId: item.id,
          name: item.name,
          quantity: 1,
          image: item.images[0],
          availableStock: item.quantity,
        },
      ]);
    }
  };

  const handleUpdateQty = (key: string, delta: number, maxStock?: number) => {
    haptic.light();
    onChangeSelected(
      selected
        .map((entry) => {
          if (entry.key !== key) return entry;
          const rawNext = entry.quantity + delta;
          if (rawNext <= 0) return null;
          const bounded =
            enforceMaxStock && maxStock !== undefined
              ? Math.min(maxStock, rawNext)
              : rawNext;
          return { ...entry, quantity: bounded };
        })
        .filter((x): x is SelectedComponentEntry => x !== null)
    );
  };

  const handleAddCustomSubmit = () => {
    const trimmed = customName.trim();
    if (!trimmed) return;
    haptic.medium();
    if (onAddCustom) {
      onAddCustom(trimmed, Math.max(1, customQty));
    } else {
      const key = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      onChangeSelected([
        ...selected,
        {
          key,
          name: trimmed,
          quantity: Math.max(1, customQty),
        },
      ]);
    }
    setCustomName('');
    setCustomQty(1);
  };

  return (
    <div className="space-y-3">
      {/* Search & Category Filter */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Vault components by name, brand, tag..."
          className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-semibold pl-9 pr-8 py-2.5 rounded-xl border border-zinc-200 focus:border-zinc-900 outline-none transition-all"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => {
            haptic.selection();
            setCatFilter('all');
          }}
          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
            catFilter === 'all'
              ? 'bg-black text-white'
              : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
          }`}
        >
          All ({items.length})
        </button>
        {topCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              haptic.selection();
              setCatFilter(cat.id);
            }}
            className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
              catFilter === cat.id
                ? 'bg-black text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Scrollable Vault Items Picker */}
      <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
        {filteredItems.length === 0 ? (
          <div className="text-center py-5 bg-zinc-50 rounded-2xl border border-zinc-200">
            <Package className="w-6 h-6 text-zinc-400 mx-auto mb-1" />
            <p className="text-xs font-semibold text-zinc-500">
              No matching components in Vault
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const entry = getSelectedEntry(item.id);
            const outOfStock = enforceMaxStock && item.quantity <= 0;

            return (
              <div
                key={item.id}
                className={`p-2 rounded-2xl border flex items-center gap-2.5 transition-all ${
                  entry
                    ? 'bg-zinc-50 border-zinc-900'
                    : 'bg-white border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-zinc-100 overflow-hidden shrink-0 border border-zinc-200">
                  <img
                    src={getPhotoUrl(item.images[0]) || ''}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-zinc-900 truncate">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 font-semibold">
                    {showStockStatus && (
                      <span
                        className={
                          item.quantity === 0 ? 'text-rose-600 font-bold' : ''
                        }
                      >
                        In stock: {item.quantity}
                      </span>
                    )}
                    {item.locationPath && (
                      <span className="truncate">
                        • {item.locationPath.split('→').pop()?.trim()}
                      </span>
                    )}
                  </div>
                </div>

                {entry ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateQty(entry.key, -1, item.quantity)
                      }
                      className="w-7 h-7 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-900 flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-black text-zinc-900">
                      {entry.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={
                        enforceMaxStock && entry.quantity >= item.quantity
                      }
                      onClick={() =>
                        handleUpdateQty(entry.key, +1, item.quantity)
                      }
                      className="w-7 h-7 rounded-lg bg-black text-white disabled:opacity-30 flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => handleAddItem(item)}
                    className="px-2.5 py-1.5 rounded-xl bg-black hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 transition-all active:scale-95"
                  >
                    {outOfStock ? (
                      <span>Out</span>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Inline Quick Custom Component Entry */}
      {allowCustomEntry && (
        <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-2.5 space-y-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 block">
            Quick Add Custom Component
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomSubmit();
                }
              }}
              placeholder={customPlaceholder}
              className="flex-1 bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 outline-none focus:border-zinc-900"
            />
            <input
              type="number"
              min={1}
              value={customQty}
              onChange={(e) =>
                setCustomQty(Math.max(1, parseInt(e.target.value, 10) || 1))
              }
              className="w-12 text-center bg-white border border-zinc-200 rounded-xl py-2 text-xs font-black text-zinc-900 outline-none"
              title="Quantity"
            />
            <button
              type="button"
              disabled={!customName.trim()}
              onClick={handleAddCustomSubmit}
              className="px-3 py-2 rounded-xl bg-black text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1 shrink-0"
            >
              <Check className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
