// When members can expect fresh data, in IST, by mode. The scanner (GitHub Actions) starts about
// 25 minutes earlier; see .github/workflows/scan.yml and scanner/plan.py, and keep the three in step.
type Slot = { hour: number; minute: number };

/** Both exchanges on: midday (provisional) and after the close (confirmed). */
const BOTH_SLOTS: Slot[] = [
  { hour: 13, minute: 0 },
  { hour: 16, minute: 45 },
];

/** One exchange on: every two hours while the market is open, then after the close. */
const SINGLE_SLOTS: Slot[] = [
  { hour: 10, minute: 0 },
  { hour: 12, minute: 0 },
  { hour: 14, minute: 0 },
  { hour: 16, minute: 45 },
];

export const updateSlots = (exchangesOn: number) => (exchangesOn === 1 ? SINGLE_SLOTS : BOTH_SLOTS);

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The next update time after `now`: weekdays, skipping market holidays (YYYY-MM-DD, IST) when known. */
export function nextUpdate(now = new Date(), exchangesOn = 2, holidays: ReadonlySet<string> = new Set()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  for (let day = 0; day < 16; day++) {
    for (const slot of updateSlots(exchangesOn)) {
      const t = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + day, slot.hour, slot.minute) - IST_OFFSET_MS;
      const local = new Date(t + IST_OFFSET_MS);
      const weekday = local.getUTCDay();
      if (t > now.getTime() && weekday !== 0 && weekday !== 6 && !holidays.has(local.toISOString().slice(0, 10))) return new Date(t);
    }
  }
  return new Date(now.getTime() + 86_400_000);
}
