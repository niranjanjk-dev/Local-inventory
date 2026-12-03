import { LoanRecord } from '../types';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Returns local calendar date in YYYY-MM-DD format so return-date comparisons
 * match the user's local midnight rather than UTC.
 */
export function getLocalISODate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToLocalISODate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return getLocalISODate(d);
}

/**
 * Deterministic positive 31-bit integer ID for Android LocalNotifications from a string loan ID.
 */
function loanToNotificationId(loanId: string): number {
  let hash = 0;
  for (let i = 0; i < loanId.length; i++) {
    hash = (hash * 31 + loanId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

export function isNotificationSupported(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (Capacitor.isNativePlatform()) return 'default';
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function getEffectiveNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return getNotificationPermission();
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      return status.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function scheduleLoanReturnNotification(loan: LoanRecord): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  const id = loanToNotificationId(loan.id);
  try {
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignore if not previously scheduled
  }

  if (loan.status !== 'active' || !loan.returnDate) return;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }

    const [year, month, day] = loan.returnDate.split('-').map(Number);
    if (!year || !month || !day) return;

    const triggerDate = new Date(year, month - 1, day, 9, 0, 0, 0);
    const now = new Date();
    const todayStr = getLocalISODate(now);

    // If returnDate is today and past 9:00 AM (and not already notified today), fire shortly;
    // if strictly in the past (overdue), don't immediately spam unless scheduled forward.
    let scheduleAt = triggerDate;
    if (loan.returnDate === todayStr && triggerDate.getTime() <= now.getTime()) {
      if (loan.lastNotifiedDate === todayStr) return;
      scheduleAt = new Date(now.getTime() + 4000);
    } else if (loan.returnDate < todayStr) {
      return;
    }

    const itemSummary = loan.items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
    const title =
      loan.type === 'lend'
        ? `Return Due: ${loan.personName}`
        : `Return Borrowed Items to ${loan.personName}`;
    const body = `${itemSummary}${loan.personContact ? ` • ${loan.personContact}` : ''}`;

    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          schedule: { at: scheduleAt, allowWhileIdle: true },
          extra: { loanId: loan.id },
        },
      ],
    });
  } catch (err) {
    console.error('Failed to schedule native return notification:', err);
  }
}

export async function cancelLoanReturnNotification(loanId: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: loanToNotificationId(loanId) }],
    });
  } catch {
    // Ignore cancellation failures
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return false;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Math.random() * 2147483000) + 1,
            title,
            body,
            schedule: { at: new Date(Date.now() + 500) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

export function getDueAndOverdueLoans(loans: LoanRecord[]): {
  dueToday: LoanRecord[];
  overdue: LoanRecord[];
} {
  const today = getLocalISODate();
  const dueToday: LoanRecord[] = [];
  const overdue: LoanRecord[] = [];

  for (const loan of loans) {
    if (loan.status !== 'active' || !loan.returnDate) continue;
    if (loan.returnDate === today) {
      dueToday.push(loan);
    } else if (loan.returnDate < today) {
      overdue.push(loan);
    }
  }

  return { dueToday, overdue };
}

export async function checkAndNotifyDueLoans(
  loans: LoanRecord[],
  onPersistNotified: (updatedLoan: LoanRecord) => Promise<void>
): Promise<LoanRecord[]> {
  const today = getLocalISODate();
  const newlyAlerted: LoanRecord[] = [];

  for (const loan of loans) {
    if (loan.status !== 'active' || !loan.returnDate) continue;
    if (loan.returnDate > today) continue;
    if (loan.lastNotifiedDate === today) continue;

    const itemSummary = loan.items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
    const isOverdue = loan.returnDate < today;
    const title =
      loan.type === 'lend'
        ? isOverdue
          ? `Overdue Return from ${loan.personName}`
          : `Return Due Today from ${loan.personName}`
        : isOverdue
          ? `Overdue: Return Items to ${loan.personName}`
          : `Return Today to ${loan.personName}`;

    const body = `${itemSummary}${loan.personContact ? ` • Contact: ${loan.personContact}` : ''}`;

    await sendBrowserNotification(title, body, `loan-return-${loan.id}-${today}`);

    const updated: LoanRecord = {
      ...loan,
      lastNotifiedDate: today,
    };
    await onPersistNotified(updated);
    newlyAlerted.push(updated);
  }

  return newlyAlerted;
}

/**
 * Exports a standard .ics calendar reminder with a 9:00 AM local alarm on the return date
 * so the user receives a native device alarm even when the web app is closed.
 */
export async function exportLoanCalendarReminder(loan: LoanRecord): Promise<void> {
  if (!loan.returnDate) return;

  const dateCompact = loan.returnDate.replace(/-/g, '');
  const summary =
    loan.type === 'lend'
      ? `Collect lent items from ${loan.personName}`
      : `Return borrowed items to ${loan.personName}`;
  const itemsText = loan.items.map((i) => `- ${i.quantity}x ${i.name}`).join('\\n');
  const description = [
    loan.type === 'lend' ? `Lent on: ${loan.lendDate}` : `Borrowed on: ${loan.lendDate}`,
    loan.personContact ? `Contact: ${loan.personContact}` : '',
    `Components:\\n${itemsText}`,
    loan.notes ? `Notes: ${loan.notes}` : '',
  ]
    .filter(Boolean)
    .join('\\n');

  const uid = `${loan.id}@involoc.local`;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Involoc//BorrowLend//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${dateCompact}T090000`,
    `DTEND:${dateCompact}T093000`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const fileName = `return-reminder-${loan.personName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${loan.returnDate}.ics`;

  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: fileName,
      data: icsContent,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: summary,
      url: saved.uri,
      dialogTitle: 'Add Return Date Reminder to Calendar',
    });
    return;
  }

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
