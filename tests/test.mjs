import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { calculate, example } from "../lib/group.ts";
import { handle } from "../lib/service.ts";

test("Поездка: баланс по четырём участникам сходится", () => {
  const { total, net, transfers } = calculate(example());
  assert.equal(total, 2480000);
  assert.deepEqual(Object.values(net), [860000, -200000, -280000, -380000]);
  assert.equal(transfers.length, 3);
});
test("Копейки не теряются, даже если плательщик не входит в долю", () => {
  const g = example();
  g.expenses = [{ ...g.expenses[0], amount: 10000, paidBy: "p3", split: ["p0", "p1", "p2"] }];
  const a = calculate(g);
  assert.deepEqual(Object.values(a.net), [-3334, -3333, -3333, 10000]);
  g.payments = a.transfers;
  assert.deepEqual(calculate(g).transfers, []);
});
test("Различные суммы, составы и взаимозачёты", () => {
  for (let n = 1; n < 500; n++) {
    const g = example();
    g.expenses.forEach((e, i) => {
      e.amount = ((n * (i + 3)) % 211) + 1;
      e.split = e.split.slice((i + n) % 4);
    });
    const summary = calculate(g);
    assert.equal(
      Object.values(summary.net).reduce((a, b) => a + b),
      0,
    );
    assert.ok(summary.transfers.every((t) => t.amount > 0));
    assert.ok(summary.transfers.length < g.people.length);
    g.payments = summary.transfers;
    assert.deepEqual(Object.values(calculate(g).net), [0, 0, 0, 0]);
  }
});

// Adapter for local SQLite. Run the same HTTP scenarios on a local Worker with --live.
const live = process.argv.includes("--live");
const db = new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("../drizzle/0000_groups.sql", import.meta.url), "utf8"));
const adapter = {
  prepare(sql) {
    const stmt = db.prepare(sql);
    return {
      bind(...values) {
        return { first: () => stmt.get(...values), run: () => ({ meta: stmt.run(...values) }) };
      },
    };
  },
};
function session() {
  const key = randomBytes(32).toString("hex");
  return async (revision, action, status = 200) => {
    const req = new Request("http://127.0.0.1:5173/api/group", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, revision, action }),
    });
    const response = live ? await fetch(req) : await handle(req, adapter);
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  };
}
const data = {
  title: "Кафе",
  people: [
    { id: "a", name: "Аня", avatar: 1 },
    { id: "b", name: "Игорь", avatar: 0 },
  ],
};
const create = { type: "create", data };
const entry = {
  id: "pizza",
  title: "Пицца",
  paidBy: "a",
  category: 0,
  amount: 120000,
  split: ["a", "b"],
  date: "2026-12-17",
};
const read = { type: "read" };
test("Другая ссылка не даёт доступ к компании", async () => {
  const run = session();
  await run(0, create);
  await session()(0, read, 404);
  await run(0, create, 409);
  assert.equal((await run(0, read)).group.title, data.title);
});
test("Ошибочные суммы и ссылки на отсутствующих участников", async () => {
  const run = session();
  await run(0, create);
  for (const change of [
    { amount: -1 },
    { amount: 1.2 },
    { split: [] },
    { split: ["a", "a"] },
    { paidBy: "x" },
    { split: ["x"] },
  ]) {
    await run(1, { type: "expense", entry: { ...entry, ...change } }, 400);
  }
  assert.equal((await run(0, read)).revision, 1);
});
test("Добавление, повторное чтение, возврат части, отмена, редактирование и удаление", async () => {
  const run = session();
  await run(0, create);
  const { summary } = await run(1, { type: "expense", entry });
  assert.deepEqual(summary.transfers, [{ from: "b", to: "a", amount: 60000 }]);
  await run(1, { type: "remove", id: "pizza" }, 409);
  const pay = { type: "pay", from: "b", to: "a", date: entry.date };
  await run(2, { ...pay, amount: 60001 }, 400);
  await run(2, { ...pay, amount: 25000 });
  const after = await run(0, read);
  assert.equal(after.summary.transfers[0].amount, 35000);
  if (live)
    console.log(
      "POST /api/group → HTTP 200",
      JSON.stringify({ revision: after.revision, summary: after.summary }),
    );
  await run(3, { type: "undo", id: after.group.payments[0].id });
  const edited = await run(4, { type: "expense", entry: { ...entry, amount: 140000 } });
  assert.equal(edited.summary.total, 140000);
  assert.deepEqual((await run(5, { type: "remove", id: "pizza" })).summary.transfers, []);
});
test("Две одновременные записи не затирают друг друга", async () => {
  const run = session();
  await run(0, create);
  const writes = await Promise.allSettled(
    ["x", "y"].map((id) => run(1, { type: "expense", entry: { ...entry, id } })),
  );
  assert.equal(writes.filter((w) => w.status === "fulfilled").length, 1);
  assert.equal(writes.find((w) => w.status === "rejected").reason.actual, 409);
  assert.equal((await run(0, read)).group.expenses.length, 1);
});
