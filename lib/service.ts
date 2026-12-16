import { z } from "zod";
import { categories, calculate, example, type Group } from "./group.ts";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
const label = (max: number) => z.string().trim().min(1).max(max);
const date = z.string().date();
const amount = z.number().int().positive().max(999999999);
const members = z
  .array(z.object({ id, name: label(26), avatar: z.number().int().min(0).max(23) }))
  .min(2)
  .max(24);
const split = z.array(id).min(1).max(24);
const expense = z.object({
  id,
  title: label(80),
  date,
  amount,
  paidBy: id,
  category: z
    .number()
    .int()
    .min(0)
    .max(categories.length - 1),
  split,
});
const meta = z.object({ title: label(50), people: members });
const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("example") }),
  z.object({ type: z.literal("create"), data: meta }),
  z.object({ type: z.literal("read") }),
  z.object({ type: z.literal("change"), data: meta }),
  z.object({ type: z.literal("expense"), entry: expense }),
  z.object({ type: z.literal("remove"), id }),
  z.object({
    type: z.literal("pay"),
    from: id,
    to: id,
    amount: z.number().int().positive().max(1e12),
    date,
  }),
  z.object({ type: z.literal("undo"), id }),
]);
const input = z.object({
  key: z.string().regex(/^[a-f0-9]{64}$/),
  revision: z.number().int().nonnegative(),
  action,
});
export type Action = z.infer<typeof action>;
const unique = (values: string[]) => new Set(values).size === values.length;
function valid(g: Group) {
  const ids = g.people.map((p) => p.id);
  return (
    unique(ids) &&
    unique(g.people.map((p) => p.name.toLowerCase())) &&
    g.expenses.every(
      (e) => ids.includes(e.paidBy) && unique(e.split) && e.split.every((x) => ids.includes(x)),
    ) &&
    g.payments.every((p) => ids.includes(p.from) && ids.includes(p.to))
  );
}
function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
export async function handle(request: Request, db: D1Database) {
  const fail = (error: string, status = 400) => reply({ error }, status);
  if (
    request.method !== "POST" ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Недопустимый запрос", 403);
  if (Number(request.headers.get("content-length")) > 16384) return fail("Слишком большой запрос", 413);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Проверьте поля и сумму. Лимит расхода — 9 999 999,99 ₽.");
  const { key, revision, action: a } = parsed.data;
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  const conflict = () =>
    fail("Компания уже изменилась. Данные обновлены, проверьте их и повторите действие.", 409);
  const snapshot = (group: Group, revision: number) =>
    reply({ group, revision, summary: calculate(group) });
  if (a.type === "create" || a.type === "example") {
    const group = a.type === "example" ? example() : { ...a.data, expenses: [], payments: [] };
    if (!valid(group)) return fail("Дайте участникам разные имена.");
    const result = await db
      .prepare("INSERT OR IGNORE INTO groups_data (key_hash,revision,payload) VALUES (?,1,?)")
      .bind(hash, JSON.stringify(group))
      .run();
    return result.meta.changes ? snapshot(group, 1) : conflict();
  }
  const row = await db
    .prepare("SELECT revision,payload FROM groups_data WHERE key_hash=?")
    .bind(hash)
    .first<{ revision: number; payload: string }>();
  if (!row) return fail("Компания не найдена. Проверьте ссылку.", 404);
  const group: Group = JSON.parse(row.payload);
  if (a.type === "read") return snapshot(group, row.revision);
  if (row.revision !== revision) return conflict();
  switch (a.type) {
    case "change":
      Object.assign(group, a.data);
      break;
    case "expense": {
      const index = group.expenses.findIndex((e) => e.id === a.entry.id);
      if (index === -1) group.expenses.unshift(a.entry);
      else group.expenses[index] = a.entry;
      break;
    }
    case "remove":
      group.expenses = group.expenses.filter((e) => e.id !== a.id);
      break;
    case "undo":
      group.payments = group.payments.filter((e) => e.id !== a.id);
      break;
    case "pay": {
      const transfer = calculate(group).transfers.find((t) => t.from === a.from && t.to === a.to);
      if (!transfer || a.amount > transfer.amount) return fail("Проверьте сумму возврата.");
      group.payments.unshift({
        id: crypto.randomUUID(),
        date: a.date,
        amount: a.amount,
        from: a.from,
        to: a.to,
      });
      break;
    }
  }
  if (!valid(group))
    return fail("Проверьте имена и состав участников. Нельзя убрать человека с операциями.");
  if (group.expenses.length + group.payments.length > 1000)
    return fail("Лимит в 1000 операций. Создайте новую компанию.");
  const saved = await db
    .prepare(
      "UPDATE groups_data SET payload=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE key_hash=? AND revision=?",
    )
    .bind(JSON.stringify(group), hash, revision)
    .run();
  return saved.meta.changes ? snapshot(group, revision + 1) : conflict();
}
