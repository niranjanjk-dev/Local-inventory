import React, { useState, useMemo, useEffect } from 'react';
import { LoanRecord, LoanType } from '../types';
import { haptic } from '../utils/haptics';
import {
  getLocalISODate,
  getDueAndOverdueLoans,
  getNotificationPermission,
  getEffectiveNotificationPermission,
  requestNotificationPermission,
  exportLoanCalendarReminder,
} from '../services/notifications';
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  Bell,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Edit3,
  Phone,
  Search,
  Trash2,
  User,
  AlertTriangle,
} from 'lucide-react';

interface LoansScreenProps {
  loans: LoanRecord[];
  onBack: () => void;
  onOpenNewLoan: (type: LoanType) => void;
  onEditLoan: (loan: LoanRecord) => void;
  onMarkReturned: (loan: LoanRecord) => void;
  onDeleteLoan: (loan: LoanRecord) => void;
}

export const LoansScreen: React.FC<LoansScreenProps> = ({
  loans,
  onBack,
  onOpenNewLoan,
  onEditLoan,
  onMarkReturned,
  onDeleteLoan,
}) => {
  const [filterTab, setFilterTab] = useState<'active' | 'lend' | 'borrow' | 'returned'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [notifPerm, setNotifPerm] = useState(getNotificationPermission());

  useEffect(() => {
    getEffectiveNotificationPermission().then(setNotifPerm);
  }, []);

  const today = getLocalISODate();
  const { dueToday, overdue } = useMemo(() => getDueAndOverdueLoans(loans), [loans]);

  const activeLentCount = loans.filter((l) => l.status === 'active' && l.type === 'lend').length;
  const activeBorrowedCount = loans.filter((l) => l.status === 'active' && l.type === 'borrow').length;
  const returnedCount = loans.filter((l) => l.status === 'returned').length;

  const filteredLoans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return loans
      .filter((loan) => {
        if (filterTab === 'active' && loan.status !== 'active') return false;
        if (filterTab === 'lend' && (loan.status !== 'active' || loan.type !== 'lend')) return false;
        if (filterTab === 'borrow' && (loan.status !== 'active' || loan.type !== 'borrow')) return false;
        if (filterTab === 'returned' && loan.status !== 'returned') return false;

        if (!q) return true;
        return (
          loan.personName.toLowerCase().includes(q) ||
          loan.personContact?.toLowerCase().includes(q) ||
          loan.items.some((i) => i.name.toLowerCase().includes(q)) ||
          loan.notes?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Active urgent returns first
        if (a.status === 'active' && b.status === 'active') {
          if (a.returnDate && b.returnDate) return a.returnDate.localeCompare(b.returnDate);
          if (a.returnDate) return -1;
          if (b.returnDate) return 1;
        }
        return b.createdAt - a.createdAt;
      });
  }, [loans, filterTab, searchQuery]);

  const handleEnableNotifications = async () => {
    haptic.medium();
    const res = await requestNotificationPermission();
    setNotifPerm(res);
  };

  const getReturnBadge = (loan: LoanRecord) => {
    if (loan.status === 'returned') {
      return {
        label: 'Returned',
        className: 'bg-zinc-100 text-zinc-600 border-zinc-200',
      };
    }
    if (!loan.returnDate) {
      return {
        label: 'No due date',
        className: 'bg-zinc-100 text-zinc-500 border-zinc-200',
      };
    }
    if (loan.returnDate < today) {
      return {
        label: `Overdue (${loan.returnDate})`,
        className: 'bg-rose-600 text-white border-rose-600',
      };
    }
    if (loan.returnDate === today) {
      return {
        label: 'Due Today',
        className: 'bg-amber-500 text-white border-amber-500',
      };
    }
    return {
      label: `Due ${loan.returnDate}`,
      className: 'bg-zinc-100 text-zinc-800 border-zinc-200',
    };
  };

  return (
    <div className="px-5 pt-3 pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptic.light();
              onBack();
            }}
            className="w-9 h-9 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-800 flex items-center justify-center shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold text-zinc-900 tracking-tight">
              Borrow &amp; Lend
            </h1>
            <p className="text-xs text-zinc-500 font-medium">
              Track shared components &amp; return dates
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              haptic.medium();
              onOpenNewLoan('lend');
            }}
            className="px-3 py-2 rounded-2xl bg-black hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1 active:scale-95 transition-all"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Lend</span>
          </button>
          <button
            type="button"
            onClick={() => {
              haptic.medium();
              onOpenNewLoan('borrow');
            }}
            className="px-3 py-2 rounded-2xl bg-white border border-zinc-300 hover:bg-zinc-50 text-zinc-900 text-xs font-bold flex items-center gap-1 active:scale-95 transition-all"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Borrow</span>
          </button>
        </div>
      </div>

      {/* Notification Permission Banner */}
      {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
        <div className="bg-zinc-950 text-white rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-zinc-300 shrink-0" />
            <p className="text-xs font-medium text-zinc-200">
              {notifPerm === 'denied'
                ? 'Browser notifications blocked. In-app reminders & .ics calendar export remain active.'
                : 'Enable notifications to get alerted on component return dates.'}
            </p>
          </div>
          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="px-3 py-1.5 rounded-xl bg-white text-black text-xs font-extrabold shrink-0"
            >
              Enable
            </button>
          )}
        </div>
      )}

      {/* Due Today / Overdue Alert Box */}
      {(dueToday.length > 0 || overdue.length > 0) && (
        <div className="bg-zinc-900 text-white rounded-3xl p-4 space-y-2.5 border border-zinc-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider">
              Return Reminders ({dueToday.length + overdue.length})
            </h3>
          </div>
          <div className="space-y-2">
            {[...overdue, ...dueToday].map((loan) => (
              <div
                key={loan.id}
                className="bg-white/10 rounded-2xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {loan.type === 'lend' ? 'Collect from' : 'Return to'}{' '}
                    {loan.personName}
                  </p>
                  <p className="text-[11px] text-zinc-300 truncate">
                    {loan.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')} •{' '}
                    {loan.returnDate === today ? 'Due Today' : `Overdue (${loan.returnDate})`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    haptic.success();
                    onMarkReturned(loan);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white text-black text-[11px] font-extrabold shrink-0"
                >
                  Returned
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 text-center">
          <span className="text-[10px] font-bold uppercase text-zinc-400 block">
            Lent Out
          </span>
          <span className="text-xl font-black text-zinc-900">{activeLentCount}</span>
        </div>
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 text-center">
          <span className="text-[10px] font-bold uppercase text-zinc-400 block">
            Borrowed
          </span>
          <span className="text-xl font-black text-zinc-900">{activeBorrowedCount}</span>
        </div>
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3 text-center">
          <span className="text-[10px] font-bold uppercase text-zinc-400 block">
            Due / Late
          </span>
          <span className="text-xl font-black text-zinc-900">
            {dueToday.length + overdue.length}
          </span>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {[
          { id: 'active', label: `Active (${activeLentCount + activeBorrowedCount})` },
          { id: 'lend', label: `Lent Out (${activeLentCount})` },
          { id: 'borrow', label: `Borrowed (${activeBorrowedCount})` },
          { id: 'returned', label: `History (${returnedCount})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              haptic.selection();
              setFilterTab(tab.id as typeof filterTab);
            }}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
              filterTab === tab.id
                ? 'bg-black text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search person, contact, or component..."
          className="w-full bg-zinc-100 focus:bg-white text-zinc-900 text-xs font-semibold pl-10 pr-4 py-2.5 rounded-2xl border border-zinc-200 focus:border-zinc-900 outline-none"
        />
      </div>

      {/* Loans List */}
      {filteredLoans.length === 0 ? (
        <div className="text-center py-12 bg-zinc-50 rounded-3xl border border-zinc-200 p-6 space-y-3">
          <BellRing className="w-9 h-9 text-zinc-400 mx-auto" />
          <div>
            <h3 className="text-sm font-bold text-zinc-800">
              No {filterTab === 'returned' ? 'returned history' : 'active records'} yet
            </h3>
            <p className="text-xs text-zinc-500 mt-1">
              Track components you lend to friends or borrow for projects, with automatic lend dates and return alerts.
            </p>
          </div>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenNewLoan('lend')}
              className="px-4 py-2 rounded-2xl bg-black text-white text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> Lend Components
            </button>
            <button
              type="button"
              onClick={() => onOpenNewLoan('borrow')}
              className="px-4 py-2 rounded-2xl bg-white border border-zinc-300 text-zinc-800 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" /> Borrow
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLoans.map((loan) => {
            const badge = getReturnBadge(loan);
            return (
              <div
                key={loan.id}
                className="bg-white rounded-3xl border border-zinc-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                        loan.type === 'lend'
                          ? 'bg-black text-white'
                          : 'bg-zinc-100 text-zinc-800 border border-zinc-300'
                      }`}
                    >
                      {loan.type === 'lend' ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownLeft className="w-3 h-3" />
                      )}
                      {loan.type === 'lend' ? 'Lent Out' : 'Borrowed'}
                    </span>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {loan.returnDate && loan.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => {
                          haptic.light();
                          exportLoanCalendarReminder(loan);
                        }}
                        className="p-1.5 rounded-xl text-zinc-500 hover:text-black hover:bg-zinc-100"
                        title="Add Return Date to Calendar (.ics)"
                      >
                        <CalendarPlus className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        haptic.light();
                        onEditLoan(loan);
                      }}
                      className="p-1.5 rounded-xl text-zinc-500 hover:text-black hover:bg-zinc-100"
                      title="Edit"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptic.warning();
                        onDeleteLoan(loan);
                      }}
                      className="p-1.5 rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-zinc-100"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Person & Contact */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-zinc-900">
                    <User className="w-4 h-4 text-zinc-500" />
                    <span>{loan.personName}</span>
                  </div>
                  {loan.personContact && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
                      <Phone className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{loan.personContact}</span>
                    </div>
                  )}
                </div>

                {/* Component Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {loan.items.map((entry) => (
                    <span
                      key={entry.id}
                      className="inline-flex items-center gap-1.5 bg-zinc-50 border border-zinc-200 px-2.5 py-1 rounded-xl text-xs font-bold text-zinc-800"
                    >
                      <span className="bg-black text-white text-[10px] font-black px-1.5 py-0.2 rounded-md">
                        x{entry.quantity}
                      </span>
                      <span>{entry.name}</span>
                    </span>
                  ))}
                </div>

                {loan.notes && (
                  <p className="text-xs text-zinc-600 bg-zinc-50 rounded-xl px-3 py-2 border border-zinc-100">
                    {loan.notes}
                  </p>
                )}

                {/* Dates & Mark Returned */}
                <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-3 text-[11px] font-semibold text-zinc-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {loan.type === 'lend' ? 'Lent:' : 'Borrowed:'} {loan.lendDate}
                    </span>
                    {loan.returnDate && (
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Return: {loan.returnDate}
                      </span>
                    )}
                  </div>

                  {loan.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        haptic.success();
                        onMarkReturned(loan);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-black hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Returned</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
