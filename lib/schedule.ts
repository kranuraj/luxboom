// When members can expect fresh data, in IST. The scanner (GitHub Actions) starts about 30 minutes
// earlier so results are in by these times: 12:30 IST midday (provisional), 16:15 IST after the close.
export const UPDATE_SLOTS = [
  { hour: 13, minute: 0 },
  { hour: 16, minute: 45 },
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The next weekday update time after `now`. Market holidays are not known, so a slot may pass with no change. */
export function nextUpdate(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  for (let day = 0; day < 8; day++) {
    for (const slot of UPDATE_SLOTS) {
      const t = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + day, slot.hour, slot.minute) - IST_OFFSET_MS;
      const weekday = new Date(t + IST_OFFSET_MS).getUTCDay();
      if (t > now.getTime() && weekday !== 0 && weekday !== 6) return new Date(t);
    }
  }
  return new Date(now.getTime() + 86_400_000);
}
