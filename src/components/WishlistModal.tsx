import React, { useState } from 'react';
import {
  Category,
  Project,
  WishlistItem,
  WishlistPriority,
} from '../types';
import { haptic } from '../utils/haptics';
import { X, Heart, Check, Plus, Minus } from 'lucide-react';

interface WishlistModalProps {
  categories: Category[];
  projects: Project[];
  editingItem?: WishlistItem | null;
  onSave: (item: WishlistItem) => void;
  onClose: () => void;
}

export const WishlistModal: React.FC<WishlistModalProps> = ({
  categories,
  projects,
  editingItem = null,
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(editingItem);
  const [name, setName] = useState(editingItem?.name || '');
  const [details, setDetails] = useState(editingItem?.details || '');
  const [reason, setReason] = useState(editingItem?.reason || '');
  const [quantity, setQuantity] = useState(editingItem?.quantity ?? 1);
  const [estimatedPrice, setEstimatedPrice] = useState(
    editingItem?.estimatedPrice !== undefined
      ? String(editingItem.estimatedPrice)
      : ''
  );
  const [priority, setPriority] = useState<WishlistPriority>(
    editingItem?.priority || 'medium'
  );
  const [categoryId, setCategoryId] = useState(editingItem?.categoryId || '');
  const [projectId, setProjectId] = useState(editingItem?.projectId || '');
  const [storeOrLink, setStoreOrLink] = useState(editingItem?.storeOrLink || '');

  const topCategories = categories.filter((c) => !c.parentId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !reason.trim()) return;

    const now = Date.now();
    const item: WishlistItem = {
      id:
        editingItem?.id ||
        `wish_${now}_${Math.random().toString(36).substring(2, 7)}`,
      name: name.trim(),
      details: details.trim() || undefined,
      reason: reason.trim(),
      quantity: Math.max(1, quantity),
      estimatedPrice: estimatedPrice ? parseFloat(estimatedPrice) : undefined,
      priority,
      categoryId: categoryId || undefined,
      projectId: projectId || undefined,
      storeOrLink: storeOrLink.trim() || undefined,
      isPurchased: editingItem?.isPurchased ?? false,
      purchasedAt: editingItem?.purchasedAt,
      createdAt: editingItem?.createdAt || now,
      updatedAt: now,
    };

    haptic.success();
    onSave(item);
  };

  return (
    <div
      id="wishlist-modal-container"
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl border-2 border-zinc-200 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
              <Heart className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 tracking-tight">
                {isEditing ? 'Edit Wishlist Component' : 'Add to Wishlist'}
              </h2>
              <p className="text-[11px] text-zinc-500 font-medium">
                Save future components with specs &amp; reason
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
          {/* Component Name */}
          <div>
            <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
              Component Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Raspberry Pi 5 8GB, INA219 Current Sensor..."
              className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-sm font-bold px-4 py-3 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none"
            />
          </div>

          {/* Reason for Buying */}
          <div>
            <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
              Reason for Buying *
            </label>
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why do you need this? e.g. Needed for battery telemetry on Drone V2"
              className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-semibold px-3.5 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none resize-none"
            />
          </div>

          {/* Component Details */}
          <div>
            <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
              Component Details &amp; Specs
            </label>
            <textarea
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Voltage, package, part number, tolerances, pinout notes..."
              className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-medium px-3.5 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none resize-none"
            />
          </div>

          {/* Quantity & Estimated Price */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 flex items-center justify-between">
              <span className="text-xs font-extrabold text-zinc-700">Qty</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptic.light();
                    setQuantity(Math.max(1, quantity - 1));
                  }}
                  className="w-7 h-7 rounded-lg bg-white border border-zinc-300 flex items-center justify-center"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-black">{quantity}</span>
                <button
                  type="button"
                  onClick={() => {
                    haptic.light();
                    setQuantity(quantity + 1);
                  }}
                  className="w-7 h-7 rounded-lg bg-black text-white flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
                Est. Unit Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={estimatedPrice}
                onChange={(e) => setEstimatedPrice(e.target.value)}
                placeholder="0.00"
                className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-bold px-3 py-2.5 rounded-xl border border-zinc-200 outline-none"
              />
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
              Priority
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'medium', 'low'] as WishlistPriority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    haptic.selection();
                    setPriority(p);
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold capitalize border transition-all ${
                    priority === p
                      ? 'bg-black text-white border-black'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Category & Project Link */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
                Category (Optional)
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full bg-zinc-100 text-zinc-900 text-xs font-semibold px-3 py-2.5 rounded-xl border border-zinc-200 outline-none"
              >
                <option value="">None</option>
                {topCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
                For Project (Optional)
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full bg-zinc-100 text-zinc-900 text-xs font-semibold px-3 py-2.5 rounded-xl border border-zinc-200 outline-none"
              >
                <option value="">General / Future</option>
                {projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Store / Link */}
          <div>
            <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
              Store or Product Link (Optional)
            </label>
            <input
              type="text"
              value={storeOrLink}
              onChange={(e) => setStoreOrLink(e.target.value)}
              placeholder="e.g. DigiKey, AliExpress, Amazon URL..."
              className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-medium px-3.5 py-2.5 rounded-xl border border-zinc-200 outline-none"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || !reason.trim()}
              className="flex-1 py-3 rounded-2xl bg-black hover:bg-zinc-800 disabled:opacity-40 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-98"
            >
              <Check className="w-4 h-4" />
              <span>{isEditing ? 'Save Changes' : 'Add to Wishlist'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
