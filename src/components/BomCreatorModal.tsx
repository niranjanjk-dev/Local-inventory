import React, { useState } from 'react';
import {
  VaultItem,
  Category,
  Project,
  ProjectBomItem,
  ProjectStatus,
  WishlistItem,
} from '../types';
import { ComponentSelector, SelectedComponentEntry } from './ComponentSelector';
import { haptic } from '../utils/haptics';
import { exportProjectBomPdf } from '../services/bomPdf';
import {
  X,
  ClipboardList,
  Package,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Check,
  Heart,
  AlertTriangle,
  FileDown,
} from 'lucide-react';

interface BomCreatorModalProps {
  items: VaultItem[];
  categories: Category[];
  wishlist: WishlistItem[];
  editingProject?: Project | null;
  onSave: (project: Project) => void;
  onClose: () => void;
}

export const BomCreatorModal: React.FC<BomCreatorModalProps> = ({
  items,
  categories,
  wishlist,
  editingProject = null,
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(editingProject);
  const [name, setName] = useState(editingProject?.name || '');
  const [description, setDescription] = useState(editingProject?.description || '');
  const [status, setStatus] = useState<ProjectStatus>(
    editingProject?.status || 'planning'
  );
  const [activeBomTab, setActiveBomTab] = useState<'inventory' | 'to_buy'>('inventory');

  // Vault / Needed Components
  const [neededEntries, setNeededEntries] = useState<SelectedComponentEntry[]>(() => {
    if (!editingProject) return [];
    return editingProject.bomItems
      .filter((b) => b.source === 'inventory')
      .map((b) => {
        const linked = b.itemId ? items.find((i) => i.id === b.itemId) : undefined;
        return {
          key: b.itemId || b.id,
          itemId: b.itemId,
          name: b.name,
          quantity: b.requiredQty,
          image: linked?.images[0],
          availableStock: linked?.quantity,
        };
      });
  });

  // Components To Buy
  const [toBuyItems, setToBuyItems] = useState<ProjectBomItem[]>(() => {
    if (!editingProject) return [];
    return editingProject.bomItems.filter((b) => b.source === 'to_buy');
  });

  // Custom To-Buy form inputs
  const [buyName, setBuyName] = useState('');
  const [buyQty, setBuyQty] = useState(1);
  const [buyPrice, setBuyPrice] = useState('');
  const [buyStore, setBuyStore] = useState('');
  const [buyNotes, setBuyNotes] = useState('');

  const addCustomToBuy = () => {
    if (!buyName.trim()) return;
    haptic.medium();
    const newItem: ProjectBomItem = {
      id: `bom_buy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: buyName.trim(),
      requiredQty: Math.max(1, buyQty),
      source: 'to_buy',
      estimatedPrice: buyPrice ? parseFloat(buyPrice) : undefined,
      storeOrLink: buyStore.trim() || undefined,
      notes: buyNotes.trim() || undefined,
      isAcquired: false,
    };
    setToBuyItems((prev) => [...prev, newItem]);
    setBuyName('');
    setBuyQty(1);
    setBuyPrice('');
    setBuyStore('');
    setBuyNotes('');
  };

  const addWishlistItemToBuy = (w: WishlistItem) => {
    if (toBuyItems.some((b) => b.wishlistItemId === w.id)) return;
    haptic.selection();
    setToBuyItems((prev) => [
      ...prev,
      {
        id: `bom_wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        wishlistItemId: w.id,
        name: w.name,
        requiredQty: w.quantity || 1,
        source: 'to_buy',
        estimatedPrice: w.estimatedPrice,
        storeOrLink: w.storeOrLink,
        notes: w.details || w.reason,
        isAcquired: w.isPurchased,
      },
    ]);
  };

  const addShortageToBuy = (entry: SelectedComponentEntry, shortage: number) => {
    haptic.medium();
    const existing = toBuyItems.find(
      (b) => b.itemId && b.itemId === entry.itemId
    );
    if (existing) {
      setToBuyItems((prev) =>
        prev.map((b) =>
          b.id === existing.id ? { ...b, requiredQty: shortage } : b
        )
      );
    } else {
      setToBuyItems((prev) => [
        ...prev,
        {
          id: `bom_short_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: entry.itemId,
          name: entry.name,
          requiredQty: shortage,
          source: 'to_buy',
          notes: 'Restock shortage from Vault',
          isAcquired: false,
        },
      ]);
    }
    setActiveBomTab('to_buy');
  };

  const updateToBuyQty = (id: string, delta: number) => {
    haptic.light();
    setToBuyItems((prev) =>
      prev
        .map((b) =>
          b.id === id ? { ...b, requiredQty: b.requiredQty + delta } : b
        )
        .filter((b) => b.requiredQty > 0)
    );
  };

  const totalEstimatedBuyCost = toBuyItems.reduce(
    (sum, b) => sum + (b.estimatedPrice ? b.estimatedPrice * b.requiredQty : 0),
    0
  );

  const availableWishlist = wishlist.filter((w) => !w.isPurchased);

  const buildDraftProject = (): Project => {
    const now = Date.now();
    const inventoryBom: ProjectBomItem[] = neededEntries.map((entry, idx) => ({
      id: `bom_inv_${now}_${idx}`,
      itemId: entry.itemId,
      name: entry.name,
      requiredQty: entry.quantity,
      source: 'inventory',
    }));

    return {
      id:
        editingProject?.id ||
        `proj_${now}_${Math.random().toString(36).substring(2, 7)}`,
      name: name.trim(),
      description: description.trim() || undefined,
      status,
      bomItems: [...inventoryBom, ...toBuyItems],
      createdAt: editingProject?.createdAt || now,
      updatedAt: now,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    haptic.success();
    onSave(buildDraftProject());
  };

  const handleExportDraftPdf = async () => {
    if (!name.trim()) return;
    haptic.medium();
    try {
      await exportProjectBomPdf(buildDraftProject(), items);
    } catch (err) {
      console.error('Failed to export BOM PDF:', err);
    }
  };

  return (
    <div
      id="bom-creator-modal-container"
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl border-2 border-zinc-200 flex flex-col max-h-[94vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 tracking-tight">
                {isEditing ? 'Edit Project BOM' : 'BOM Creator'}
              </h2>
              <p className="text-[11px] text-zinc-500 font-medium">
                Select components needed &amp; components to buy
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              haptic.light();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Project Name & Status */}
          <div className="space-y-3">
            <div>
              <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
                Project Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Autonomous Rover V2, Smart Desk Lamp..."
                className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-sm font-bold px-4 py-3 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                  className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-bold px-3 py-2.5 rounded-xl border border-zinc-200 outline-none"
                >
                  <option value="planning">Planning</option>
                  <option value="in_progress">In Progress</option>
                  <option value="on_hold">On Hold</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
                  Summary / Notes
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional goal or revision..."
                  className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-medium px-3 py-2.5 rounded-xl border border-zinc-200 outline-none"
                />
              </div>
            </div>
          </div>

          {/* BOM Switcher: Components Needed vs Components To Buy */}
          <div className="grid grid-cols-2 gap-2 bg-zinc-100 p-1 rounded-2xl border border-zinc-200">
            <button
              type="button"
              onClick={() => {
                haptic.selection();
                setActiveBomTab('inventory');
              }}
              className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                activeBomTab === 'inventory'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Needed ({neededEntries.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                haptic.selection();
                setActiveBomTab('to_buy');
              }}
              className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                activeBomTab === 'to_buy'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>To Buy ({toBuyItems.length})</span>
            </button>
          </div>

          {/* TAB 1: Components Needed from Vault */}
          {activeBomTab === 'inventory' ? (
            <div className="space-y-3">
              {neededEntries.length > 0 && (
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 block">
                    Selected Needed Components
                  </span>
                  {neededEntries.map((entry) => {
                    const linked = entry.itemId
                      ? items.find((i) => i.id === entry.itemId)
                      : undefined;
                    const stock = linked?.quantity ?? 0;
                    const shortage = linked ? Math.max(0, entry.quantity - stock) : 0;

                    return (
                      <div
                        key={entry.key}
                        className="bg-white border border-zinc-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-zinc-900 truncate">
                            {entry.name}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {linked ? (
                              shortage > 0 ? (
                                <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" />
                                  Have {stock}, short {shortage}
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                  In stock ({stock}) ✓
                                </span>
                              )
                            ) : (
                              <span className="text-[10px] font-semibold text-zinc-400">
                                Custom needed part
                              </span>
                            )}

                            {shortage > 0 && (
                              <button
                                type="button"
                                onClick={() => addShortageToBuy(entry, shortage)}
                                className="text-[10px] font-extrabold text-black underline"
                              >
                                + Buy {shortage}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              haptic.light();
                              setNeededEntries((prev) =>
                                prev
                                  .map((e) =>
                                    e.key === entry.key
                                      ? { ...e, quantity: e.quantity - 1 }
                                      : e
                                  )
                                  .filter((e) => e.quantity > 0)
                              );
                            }}
                            className="w-6 h-6 rounded-lg bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-black">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              haptic.light();
                              setNeededEntries((prev) =>
                                prev.map((e) =>
                                  e.key === entry.key
                                    ? { ...e, quantity: e.quantity + 1 }
                                    : e
                                )
                              );
                            }}
                            className="w-6 h-6 rounded-lg bg-black text-white flex items-center justify-center"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setNeededEntries((prev) =>
                                prev.filter((e) => e.key !== entry.key)
                              )
                            }
                            className="ml-1 p-1 text-zinc-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-white border border-zinc-200 rounded-2xl p-3 space-y-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 block">
                  Select Components Needed for Project
                </span>
                <ComponentSelector
                  items={items}
                  categories={categories}
                  selected={neededEntries}
                  onChangeSelected={setNeededEntries}
                  enforceMaxStock={false}
                  allowCustomEntry={true}
                  customPlaceholder="Add needed component not in Vault..."
                />
              </div>
            </div>
          ) : (
            /* TAB 2: Components To Buy */
            <div className="space-y-3">
              {/* Added To-Buy List */}
              {toBuyItems.length > 0 && (
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                      Shopping List for Project ({toBuyItems.length})
                    </span>
                    {totalEstimatedBuyCost > 0 && (
                      <span className="text-xs font-black text-zinc-900">
                        Est. ${totalEstimatedBuyCost.toFixed(2)}
                      </span>
                    )}
                  </div>

                  {toBuyItems.map((b) => (
                    <div
                      key={b.id}
                      className="bg-white border border-zinc-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-zinc-900 truncate">
                          {b.name}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-zinc-500 font-semibold flex-wrap">
                          {b.estimatedPrice !== undefined && (
                            <span>
                              ${b.estimatedPrice.toFixed(2)} ea (${(b.estimatedPrice * b.requiredQty).toFixed(2)})
                            </span>
                          )}
                          {b.storeOrLink && <span>• {b.storeOrLink}</span>}
                          {b.notes && <span className="truncate">• {b.notes}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateToBuyQty(b.id, -1)}
                          className="w-6 h-6 rounded-lg bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-black">
                          {b.requiredQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateToBuyQty(b.id, +1)}
                          className="w-6 h-6 rounded-lg bg-black text-white flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setToBuyItems((prev) =>
                              prev.filter((item) => item.id !== b.id)
                            )
                          }
                          className="ml-1 p-1 text-zinc-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add Component To Buy Form */}
              <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 space-y-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 block">
                  Add Component to Buy
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={buyName}
                    onChange={(e) => setBuyName(e.target.value)}
                    placeholder="Component name (e.g. LiPo 3S 2200mAh)"
                    className="flex-1 bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-bold px-3 py-2.5 rounded-xl border border-zinc-200 outline-none focus:border-zinc-900"
                  />
                  <input
                    type="number"
                    min={1}
                    value={buyQty}
                    onChange={(e) =>
                      setBuyQty(Math.max(1, parseInt(e.target.value, 10) || 1))
                    }
                    className="w-14 text-center bg-zinc-100 text-zinc-900 text-xs font-black py-2.5 rounded-xl border border-zinc-200 outline-none"
                    title="Quantity"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    placeholder="Est. unit price ($)"
                    className="bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-semibold px-3 py-2 rounded-xl border border-zinc-200 outline-none"
                  />
                  <input
                    type="text"
                    value={buyStore}
                    onChange={(e) => setBuyStore(e.target.value)}
                    placeholder="Store / Link (optional)"
                    className="bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-semibold px-3 py-2 rounded-xl border border-zinc-200 outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={buyNotes}
                    onChange={(e) => setBuyNotes(e.target.value)}
                    placeholder="Specs / reason / notes (optional)"
                    className="flex-1 bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-medium px-3 py-2 rounded-xl border border-zinc-200 outline-none"
                  />
                  <button
                    type="button"
                    disabled={!buyName.trim()}
                    onClick={addCustomToBuy}
                    className="px-3.5 py-2 rounded-xl bg-black text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>

              {/* Quick Pull from Wishlist */}
              {availableWishlist.length > 0 && (
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 space-y-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5" />
                    Pick from Wishlist
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {availableWishlist.map((w) => {
                      const alreadyAdded = toBuyItems.some(
                        (b) => b.wishlistItemId === w.id
                      );
                      return (
                        <button
                          key={w.id}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => addWishlistItemToBuy(w)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 transition-all ${
                            alreadyAdded
                              ? 'bg-zinc-200 text-zinc-500 border-zinc-200'
                              : 'bg-white text-zinc-800 border-zinc-200 hover:border-black'
                          }`}
                        >
                          {alreadyAdded ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Plus className="w-3 h-3" />
                          )}
                          <span>
                            {w.name} (x{w.quantity})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Save */}
          <div className="pt-2 border-t border-zinc-100 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!name.trim()}
              onClick={handleExportDraftPdf}
              className="px-3.5 py-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 disabled:opacity-40 text-zinc-900 text-xs font-extrabold flex items-center gap-1.5"
              title="Export BOM as PDF"
            >
              <FileDown className="w-4 h-4" />
              <span>PDF</span>
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex-1 py-3 rounded-2xl bg-black hover:bg-zinc-800 disabled:opacity-40 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-98"
            >
              <Check className="w-4 h-4" />
              <span>{isEditing ? 'Save Project BOM' : 'Create Project BOM'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
