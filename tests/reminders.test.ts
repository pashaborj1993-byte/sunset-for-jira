import { test } from "node:test";
import assert from "node:assert/strict";
import type { Decision } from "../src/core";
import { sendReminders, type ReminderPorts } from "../src/reminders";
const now = new Date("2026-12-23T09:00:00Z");
const due = {
  id: "due",
  sourceKey: "PAY-1",
  owner: "maya",
  reviewDate: "2026-12-23",
} as Decision;
function ports(patch: Partial<ReminderPorts> = {}) {
  const claims = new Set<string>();
  const sent: string[] = [];
  return {
    sent,
    claim: async (key: string) => !claims.has(key) && !!claims.add(key),
    release: async (key: string) => void claims.delete(key),
    ownerCanRead: async () => true,
    send: async (d: Decision) => !!sent.push(d.id),
    ...patch,
  };
}
test("only active decisions whose date arrived are emailed, once per date", async () => {
  const p = ports();
  const all = [
    due,
    { ...due, id: "later", reviewDate: "2026-12-24" },
    { ...due, id: "retired", retiredAt: "2026-12-01T00:00:00Z" },
  ];
  await sendReminders(all, p, now);
  await sendReminders(all, p, now);
  assert.deepEqual(p.sent, ["due"]);
  await sendReminders([{ ...due, reviewDate: "2026-12-22" }], p, now);
  assert.equal(p.sent.length, 2);
});
test("an owner without access is not emailed", async () => {
  const p = ports({ ownerCanRead: async () => false });
  assert.deepEqual(await sendReminders([due], p, now), {
    sent: 0,
    skipped: 1,
    failed: 0,
  });
  assert.deepEqual(p.sent, []);
});
test("a rejected email is retried, an uncertain one is not, and neither stops the rest", async () => {
  let rejected = 0,
    uncertain = 0;
  const p = ports({
    send: async (d) => {
      if (d.id === "rejected") return ++rejected > 1;
      if (d.id === "uncertain") {
        uncertain++;
        throw new Error("Response lost");
      }
      return true;
    },
  });
  const all = [{ ...due, id: "rejected" }, { ...due, id: "uncertain" }, due];
  assert.deepEqual(await sendReminders(all, p, now), {
    sent: 1,
    skipped: 0,
    failed: 2,
  });
  await sendReminders(all, p, now);
  assert.deepEqual([rejected, uncertain], [2, 1]);
});
