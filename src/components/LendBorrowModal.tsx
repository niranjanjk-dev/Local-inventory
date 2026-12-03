import React, { useState, useEffect } from 'react';
import {
  VaultItem,
  Category,
  LoanRecord,
  LoanType,
  LoanItemEntry,
} from '../types';
import { ComponentSelector, SelectedComponentEntry } from './ComponentSelector';
import { haptic } from '../utils/haptics';
import { getPhotoUrl } from '../utils/fileSystem';
import {
  getLocalISODate,
  addDaysToLocalISODate,
  getNotificationPermission,
  getEffectiveNotificationPermission,
  requestNotificationPermission,
} from '../services/notifications';
import {
  X,
  ArrowUpRight,
  ArrowDownLeft,
  User,
  Phone,
  Calendar,
  Bell,
  BellRing,
  Check,
  Minus,
  Plus,
  Trash2,
  PackagePlus,
} from 'lucide-react';

interface LendBorrowModalProps {
  items: VaultItem[];
  categories: Category[];
  initialType?: LoanType;
  preselectedItem?: VaultItem | null;
  editingLoan?: LoanRecord | null;
  onSave: (loan: LoanRecord, options?: { addToVaultIfBorrowed?: boolean }) => void;
  onClose: () => void;
}

export const LendBorrowModal: React.FC<LendBorrowModalProps> = ({
  items,
  categories,
  initialType = 'lend',
  preselectedItem = null,
  editingLoan = null,
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(editingLoan);
  const [type, setType] = useState<LoanType>(editingLoan?.type || initialType);
  const [personName, setPersonName] = useState(editingLoan?.personName || '');
  const [personContact, setPersonContact] = useState(
    editingLoan?.personContact || ''
  );
  const [lendDate, setLendDate] = useState(
    editingLoan?.lendDate || getLocalISODate()
  );
  const [returnDate, setReturnDate] = useState(
    editingLoan?.returnDate || addDaysToLocalISODate(7)
  );
  const [notes, setNotes] = useState(editingLoan?.notes || '');
  const [addToVaultIfBorrowed, setAddToVaultIfBorrowed] = useState(
    editingLoan?.addedToInventory ?? false
  );
  const [notifPerm, setNotifPerm] = useState(getNotificationPermission());

  useEffect(() => {
    getEffectiveNotificationPermission().then(setNotifPerm);
  }, []);

  const [selectedEntries, setSelectedEntries] = useState<SelectedComponentEntry[]>(
    () => {
      if (editingLoan) {
        return editingLoan.items.map((entry) => {
          const linked = entry.itemId
            ? items.find((i) => i.id === entry.itemId)
            : undefined;
          return {
            key: entry.itemId || entry.id,
            itemId: entry.itemId,
            name: entry.name,
            quantity: entry.quantity,
            image: entry.image || linked?.images[0],
            availableStock: linked?.quantity,
          };
        });
      }
      if (preselectedItem) {
        return [
          {
            key: preselectedItem.id,
            itemId: preselectedItem.id,
            name: preselectedItem.name,
            quantity: 1,
            image: preselectedItem.images[0],
            availableStock: preselectedItem.quantity,
          },
        ];
      }
      return [];
    }
  );

  const handleEnableNotifications = async () => {
    haptic.medium();
    const res = await requestNotificationPermission();
    setNotifPerm(res);
  };

  const handleUpdateSelectedQty = (key: string, delta: number) => {
    haptic.light();
    setSelectedEntries((prev) =>
      prev
        .map((entry) => {
          if (entry.key !== key) return entry;
          const next = entry.quantity + delta;
          if (next <= 0) return null;
          if (
            type === 'lend' &&
            entry.itemId &&
            entry.availableStock !== undefined &&
            !isEditing
          ) {
            return { ...entry, quantity: Math.min(entry.availableStock, next) };
          }
          return { ...entry, quantity: next };
        })
        .filter((x): x is SelectedComponentEntry => x !== null)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim() || selectedEntries.length === 0) return;

    const now = Date.now();
    const loanItems: LoanItemEntry[] = selectedEntries.map((entry, idx) => ({
      id: `li_${now}_${idx}`,
      itemId: entry.itemId,
      name: entry.name,
      quantity: entry.quantity,
      image: entry.image,
    }));

    const record: LoanRecord = {
      id:
        editingLoan?.id ||
        `loan_${now}_${Math.random().toString(36).substring(2, 7)}`,
      type,
      personName: personName.trim(),
      personContact: personContact.trim(),
      items: loanItems,
      lendDate: lendDate || getLocalISODate(),
      returnDate: returnDate || undefined,
      notes: notes.trim() || undefined,
      status: editingLoan?.status || 'active',
      returnedAt: editingLoan?.returnedAt,
      addedToInventory:
        type === 'borrow' ? addToVaultIfBorrowed : undefined,
      lastNotifiedDate: editingLoan?.lastNotifiedDate,
      createdAt: editingLoan?.createdAt || now,
      updatedAt: now,
    };

    haptic.success();
    onSave(record, {
      addToVaultIfBorrowed: type === 'borrow' && addToVaultIfBorrowed,
    });
  };

  return (
    <div
      id="lend-borrow-modal-container"
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl border-2 border-zinc-200 flex flex-col max-h-[93vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
              {type === 'lend' ? (
                <ArrowUpRight className="w-5 h-5" />
              ) : (
                <ArrowDownLeft className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 tracking-tight">
                {isEditing
                  ? 'Edit Record'
                  : type === 'lend'
                    ? 'Lend Components'
                    : 'Borrow Components'}
              </h2>
              <p className="text-[11px] text-zinc-500 font-medium">
                Pick one or multiple components &amp; set return reminder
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

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Mode Toggle: Lend vs Borrow */}
          {!isEditing && (
            <div className="grid grid-cols-2 gap-2 bg-zinc-100 p-1 rounded-2xl border border-zinc-200">
              <button
                type="button"
                onClick={() => {
                  haptic.selection();
                  setType('lend');
                }}
                className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  type === 'lend'
                    ? 'bg-black text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Lend Out</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  haptic.selection();
                  setType('borrow');
                }}
                className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  type === 'borrow'
                    ? 'bg-black text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Borrow From</span>
              </button>
            </div>
          )}

          {/* Selected Components Summary */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider">
                Selected Components ({selectedEntries.length}) *
              </label>
              {selectedEntries.length > 0 && (
                <span className="text-[11px] font-bold text-zinc-500">
                  {selectedEntries.reduce((s, e) => s + e.quantity, 0)} total units
                </span>
              )}
            </div>

            {selectedEntries.length > 0 ? (
              <div className="space-y-1.5 bg-zinc-50 border border-zinc-200 rounded-2xl p-2.5">
                {selectedEntries.map((entry) => (
                  <div
                    key={entry.key}
                    className="bg-white border border-zinc-200 rounded-xl px-3 py-2 flex items-center gap-2.5"
                  >
                    {entry.image && (
                      <img
                        src={getPhotoUrl(entry.image)}
                        alt={entry.name}
                        className="w-8 h-8 rounded-lg object-cover border border-zinc-200 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-zinc-900 truncate">
                        {entry.name}
                      </p>
                      {!entry.itemId && (
                        <span className="text-[10px] text-zinc-400 font-semibold">
                          Custom element
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpdateSelectedQty(entry.key, -1)}
                        className="w-6 h-6 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-800 flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-black">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateSelectedQty(entry.key, +1)}
                        className="w-6 h-6 rounded-lg bg-black text-white flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEntries((prev) =>
                            prev.filter((s) => s.key !== entry.key)
                          )
                        }
                        className="ml-1 p-1 text-zinc-400 hover:text-rose-600"
                        title="Remove component"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-3 text-center text-xs font-semibold text-zinc-500">
                Choose one or more components below to add them here
              </div>
            )}
          </div>

          {/* Easy Component Picker */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-3 space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 block">
              Add Components from Vault or Custom
            </span>
            <ComponentSelector
              items={items}
              categories={categories}
              selected={selectedEntries}
              onChangeSelected={setSelectedEntries}
              enforceMaxStock={type === 'lend' && !isEditing}
              allowCustomEntry={true}
              customPlaceholder={
                type === 'borrow'
                  ? 'Borrowed component name (e.g. Logic Analyzer)...'
                  : 'Custom component name...'
              }
            />
          </div>

          {/* Optional toggle for Borrow: add to Vault stock */}
          {type === 'borrow' && !isEditing && (
            <button
              type="button"
              onClick={() => {
                haptic.selection();
                setAddToVaultIfBorrowed(!addToVaultIfBorrowed);
              }}
              className={`w-full p-3 rounded-2xl border flex items-center justify-between text-left transition-all ${
                addToVaultIfBorrowed
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-zinc-50 text-zinc-700 border-zinc-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <PackagePlus className="w-4 h-4 shrink-0" />
                <div>
                  <p className="text-xs font-bold">
                    Also add borrowed components to Vault
                  </p>
                  <p
                    className={`text-[10px] ${
                      addToVaultIfBorrowed ? 'text-zinc-300' : 'text-zinc-500'
                    }`}
                  >
                    Temporarily adds them to your collection until returned
                  </p>
                </div>
              </div>
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                  addToVaultIfBorrowed
                    ? 'bg-white text-black border-white'
                    : 'bg-white border-zinc-300'
                }`}
              >
                {addToVaultIfBorrowed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>
            </button>
          )}

          {/* Person & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
                Person Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder={
                    type === 'lend' ? 'Who is borrowing?' : 'Borrowed from who?'
                  }
                  className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-sm font-bold pl-10 pr-3 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
                Contact (Phone / Email)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={personContact}
                  onChange={(e) => setPersonContact(e.target.value)}
                  placeholder="Phone, @handle, or email"
                  className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-sm font-semibold pl-10 pr-3 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Dates: Auto Lend Date + Return Date + Notification */}
          <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider">
                    {type === 'lend' ? 'Lend Date' : 'Borrow Date'}
                  </label>
                  <span className="text-[9px] font-black uppercase bg-zinc-200 text-zinc-700 px-1.5 py-0.5 rounded">
                    Auto
                  </span>
                </div>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={lendDate}
                    onChange={(e) => setLendDate(e.target.value)}
                    className="w-full bg-white text-zinc-900 text-xs font-bold pl-8 pr-2 py-2.5 rounded-xl border border-zinc-200 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-extrabold text-zinc-700 uppercase tracking-wider block mb-1">
                  Return Date
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full bg-white text-zinc-900 text-xs font-bold pl-8 pr-2 py-2.5 rounded-xl border border-zinc-200 focus:border-zinc-900 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Quick Return Date Presets */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Tomorrow', days: 1 },
                { label: '+3 Days', days: 3 },
                { label: '+1 Week', days: 7 },
                { label: '+2 Weeks', days: 14 },
                { label: '+1 Month', days: 30 },
              ].map((preset) => {
                const target = addDaysToLocalISODate(preset.days);
                const isActive = returnDate === target;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setReturnDate(target);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                      isActive
                        ? 'bg-black text-white border-black'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Return Notification Permission Strip */}
            {returnDate && (
              <div className="pt-2 border-t border-zinc-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-600">
                  {notifPerm === 'granted' ? (
                    <>
                      <BellRing className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Alert enabled for <strong className="text-zinc-900">{returnDate}</strong>
                      </span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4 text-zinc-500 shrink-0" />
                      <span>
                        {notifPerm === 'denied'
                          ? 'Browser notifications blocked (in-app alert still active)'
                          : 'Enable notifications for return date alerts'}
                      </span>
                    </>
                  )}
                </div>

                {notifPerm === 'default' && (
                  <button
                    type="button"
                    onClick={handleEnableNotifications}
                    className="px-2.5 py-1 rounded-lg bg-black text-white text-[11px] font-bold shrink-0"
                  >
                    Enable
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-extrabold text-zinc-800 uppercase tracking-wider block mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any condition notes, accessories included, etc."
              className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-medium px-3.5 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none resize-none"
            />
          </div>

          {/* Submit */}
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
              disabled={!personName.trim() || selectedEntries.length === 0}
              className="flex-1 py-3 rounded-2xl bg-black hover:bg-zinc-800 disabled:opacity-40 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-98"
            >
              <Check className="w-4 h-4" />
              <span>
                {isEditing
                  ? 'Save Changes'
                  : type === 'lend'
                    ? 'Confirm Lend'
                    : 'Confirm Borrow'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
