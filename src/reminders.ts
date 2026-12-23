import type { Decision } from "./core";
export type ReminderPorts = {
  /** Resolves false when this reminder was already claimed. */
  claim: (key: string) => Promise<boolean>;
  release: (key: string) => Promise<void>;
  ownerCanRead: (decision: Decision) => Promise<boolean>;
  /** Resolves false when Jira definitely rejected the email. */
  send: (decision: Decision) => Promise<boolean>;
};
/** One email per decision and review date; extending the date allows a new one. */
export async function sendReminders(
  decisions: Decision[],
  ports: ReminderPorts,
  now = new Date(),
) {
  const today = now.toISOString().slice(0, 10);
  const result = { sent: 0, skipped: 0, failed: 0 };
  for (const d of decisions) {
    if (d.retiredAt || d.reviewDate > today) continue;
    try {
      if (!(await ports.ownerCanRead(d))) {
        result.skipped++;
        continue;
      }
      const key = `reminder:${d.id}:${d.reviewDate}`;
      if (!(await ports.claim(key))) {
        result.skipped++;
        continue;
      }
      // A thrown send is uncertain, so its claim stays: better none than two.
      if (await ports.send(d)) result.sent++;
      else {
        await ports.release(key);
        result.failed++;
      }
    } catch {
      result.failed++;
    }
  }
  return result;
}
