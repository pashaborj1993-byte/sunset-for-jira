import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";
// Runs the real resolvers against a fake Jira that enforces per-user access.
const store = new Map<string, any>();
let user = "";
const mail: any[] = [];
const access: Record<string, string[]> = {
  "PAY-1": ["maya", "sam", "app"],
  "PAY-2": ["maya", "app"], // restricted: Sam cannot read it
  "SDK-9": ["maya", "sam", "app"],
  "SDK-10": ["maya", "app"], // restricted prerequisite
};
const editors = ["maya"];
const ids: Record<string, string> = {
  "PAY-1": "1",
  "PAY-2": "2",
  "SDK-9": "9",
  "SDK-10": "10",
};
let released = false;
let deployed = false;
let lastJql = "";
const ok = (body: unknown) => ({
  ok: true,
  status: 200,
  json: async () => body,
});
const denied = { ok: false, status: 404, json: async () => ({}) };
const client = (actor: () => string) => ({
  requestJira: async (path: string, options?: any) => {
    const url = new URL(path, "https://jira.test");
    const p = url.pathname.replace("/rest/api/3/", "");
    const body = options?.body && JSON.parse(options.body);
    if (p === "mypermissions")
      return ok({
        permissions: {
          EDIT_ISSUES: { havePermission: editors.includes(actor()) },
        },
      });
    if (p === "permissions/check") {
      const id = String(body.projectPermissions[0].issues[0]);
      const key = Object.keys(ids).find((k) => ids[k] === id)!;
      const issues = access[key].includes(body.accountId) ? [Number(id)] : [];
      return ok({
        projectPermissions: [{ permission: "BROWSE_PROJECTS", issues }],
      });
    }
    if (p.endsWith("/statuses"))
      return ok([{ statuses: [{ id: "3", name: "Done" }] }]);
    if (p.endsWith("/versions"))
      return ok([
        { id: "42", name: "2.1", released: false, archived: false },
        { id: "41", name: "2.0", released: true, archived: false },
      ]);
    if (p === "version/42") return ok({ released });
    if (p === "search/jql") {
      lastJql = url.searchParams.get("jql")!;
      return ok({ issues: deployed ? [{ key: "SDK-9" }] : [] });
    }
    const [, key, action] = p.match(/^issue\/([A-Z]+-\d+)(\/notify)?$/) ?? [];
    if (!key || !access[key].includes(actor())) return denied;
    if (action) {
      mail.push(body);
      return { ok: true, status: 204 };
    }
    return ok({
      id: ids[key],
      key,
      fields: {
        summary: `Secret summary ${key}`,
        status: { id: "1", name: "To Do" },
        project: { id: "100" },
      },
    });
  },
});
// A static import of this CommonJS package is wrapped by Node but not by Forge.
const { default: Resolver } = await import("@forge/resolver");
mock.module("@forge/resolver", { defaultExport: Resolver });
mock.module("@forge/api", {
  defaultExport: {
    asUser: () => client(() => user),
    asApp: () => client(() => "app"),
  },
  namedExports: {
    route: (parts: TemplateStringsArray, ...values: unknown[]) =>
      parts.reduce(
        (all, part, i) =>
          all + encodeURIComponent(String(values[i - 1])) + part,
      ),
  },
});
mock.module("@forge/kvs", {
  namedExports: {
    WhereConditions: { beginsWith: (prefix: string) => prefix },
    kvs: {
      get: async (key: string) => store.get(key),
      delete: async (key: string) => void store.delete(key),
      set: async (key: string, value: unknown, options?: any) => {
        if (options?.keyPolicy === "FAIL_IF_EXISTS" && store.has(key))
          throw new Error("KEY_ALREADY_EXISTS");
        store.set(key, structuredClone(value));
      },
      query: () => {
        let prefix = "";
        const q: any = {
          where: (_: string, value: string) => ((prefix = value), q),
          limit: () => q,
          getMany: async () => ({
            results: [...store]
              .filter(([key]) => key.startsWith(prefix))
              .map(([key, value]) => ({ key, value })),
          }),
        };
        return q;
      },
    },
  },
});
const app = await import("../src/index");
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const decision = (n: number, patch: object) => ({
  id: id(n),
  title: `Secret title ${n}`,
  reason: "Secret reason",
  owner: "maya",
  sourceKey: "PAY-1",
  conditionKey: "SDK-9",
  targetStatus: "Done",
  targetStatusId: "3",
  reviewDate: "2020-01-01",
  createdAt: "2019-01-01T00:00:00Z",
  history: [],
  ...patch,
});
const call = (as: string, functionKey: string, payload: object = {}) => {
  user = as;
  return (app.handler as any)(
    { call: { functionKey, payload } },
    { principal: { accountId: as }, extension: { project: { key: "PAY" } } },
  );
};
beforeEach(() => {
  store.clear();
  mail.length = 0;
  released = deployed = false;
  store.set(`decision:${id(1)}`, decision(1, { conditionKey: "SDK-10" }));
  store.set(`decision:${id(2)}`, decision(2, { sourceKey: "PAY-2" }));
});
test("a user without access never sees a restricted workaround", async () => {
  assert.equal((await call("maya", "list")).items.length, 2);
  const seen = await call("sam", "list");
  assert.deepEqual(
    seen.items.map((x: any) => x.decision.sourceKey),
    ["PAY-1"],
  );
  assert.doesNotMatch(JSON.stringify(seen), /PAY-2|Secret title 2/);
  const queue = await app.getSunsetReviewQueue({ projectKey: "PAY" });
  assert.doesNotMatch(JSON.stringify(queue), /PAY-2|Secret title 2/);
  await assert.rejects(app.getSunsetDecisions({ issueKey: "PAY-2" }));
});
test("a restricted prerequisite is Unknown and its summary stays hidden", async () => {
  const [item] = (await call("sam", "list")).items;
  assert.equal(item.state, "Unknown");
  assert.doesNotMatch(JSON.stringify(item), /Secret summary/);
});
test("a user without access or edit permission cannot change a workaround", async () => {
  const before = JSON.stringify([...store]);
  const change = { action: "retire", note: "Removed" };
  await assert.rejects(call("sam", "update", { id: id(2), ...change }), /404/);
  await assert.rejects(call("sam", "createTask", { id: id(2) }), /404/);
  await assert.rejects(
    call("sam", "update", { id: id(1), ...change }),
    /Edit issues/,
  );
  assert.equal(JSON.stringify([...store]), before);
});
test("reminders go once to an owner with access and carry no private text", async () => {
  store.set(
    `decision:${id(3)}`,
    decision(3, { sourceKey: "PAY-2", owner: "sam" }),
  );
  await app.sendReviewReminders();
  await app.sendReviewReminders();
  assert.deepEqual(
    mail.map((m) => m.to.users[0].accountId),
    ["maya", "maya"],
  );
  assert.doesNotMatch(JSON.stringify(mail), /Secret/);
});
test("release and deployment targets are offered, validated and evaluated", async () => {
  const { statuses } = await call("maya", "lookup", { key: "SDK-9" });
  assert.deepEqual(
    statuses.map((s: any) => s.id),
    ["3", "version:42", "deployment:production"],
  );
  const draft = decision(4, { reviewDate: "2099-01-01" });
  const create = (targetStatusId: string) =>
    call("maya", "create", { ...draft, targetStatusId });
  await assert.rejects(create("version:999"), /target/);
  const version = await create("version:42");
  assert.equal(version.state, "Watching");
  assert.equal(version.decision.targetStatus, "Version 2.1 released");
  const deployment = await create("deployment:production");
  assert.equal(deployment.state, "Watching");
  released = deployed = true;
  const { items } = await call("maya", "list");
  for (const made of [version, deployment])
    assert.equal(
      items.find((x: any) => x.decision.id === made.decision.id).state,
      "Condition met",
    );
  assert.match(
    lastJql,
    /^issue = "SDK-9" AND deploymentEnvironmentType ~ "production"/,
  );
  assert.match(lastJql, /deploymentState !~ "failed"/);
});
