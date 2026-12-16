export type Person = { id: string; name: string; avatar: number };
export type Expense = {
  id: string;
  title: string;
  amount: number;
  paidBy: string;
  split: string[];
  category: number;
  date: string;
};
export type Payment = { id: string; from: string; to: string; amount: number; date: string };
export type Group = { title: string; people: Person[]; expenses: Expense[]; payments: Payment[] };
export type Transfer = Pick<Payment, "from" | "to" | "amount">;
export const categories = ["Еда", "Транспорт", "Продукты", "Жильё", "Досуг", "Покупки", "Другое"];

// Money stays in integer kopecks, including the remainder of an uneven split.
export function calculate(group: Group) {
  const net: Record<string, number> = Object.create(null);
  for (const person of group.people) net[person.id] = 0;
  let total = 0;
  for (const e of group.expenses) {
    total += e.amount;
    net[e.paidBy] += e.amount;
    const base = Math.floor(e.amount / e.split.length);
    const rest = e.amount % e.split.length;
    e.split.forEach((id, i) => (net[id] -= base + (i < rest ? 1 : 0)));
  }
  for (const p of group.payments) {
    net[p.from] += p.amount;
    net[p.to] -= p.amount;
  }
  const side = (sign: number) =>
    group.people
      .map(({ id }) => ({ id, left: sign * net[id] }))
      .filter((x) => x.left > 0)
      .sort((a, b) => b.left - a.left);
  const debtors = side(-1),
    creditors = side(1),
    transfers: Transfer[] = [];
  let i = 0,
    j = 0;
  while (i < debtors.length && j < creditors.length) {
    const from = debtors[i],
      to = creditors[j];
    const amount = Math.min(from.left, to.left);
    transfers.push({ from: from.id, to: to.id, amount });
    if (!(from.left -= amount)) i++;
    if (!(to.left -= amount)) j++;
  }
  return { total, net, transfers };
}
export type Snapshot = { revision: number; group: Group; summary: ReturnType<typeof calculate> };
export function localDate(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function example(): Group {
  const people = ["Миша", "Аня", "Костя", "Лиза"].map((name, avatar) => ({
    id: "p" + avatar,
    name,
    avatar,
  }));
  const split = people.map((p) => p.id);
  const expenses: Expense[] = [];
  function add(title: string, category: number, rubles: number, payer: number, day: number) {
    const when = new Date();
    when.setDate(when.getDate() - day);
    expenses.push({
      id: "e" + expenses.length,
      title,
      amount: rubles * 100,
      category,
      paidBy: split[payer],
      split,
      date: localDate(when),
    });
  }
  add("Ужин в кафе", 0, 4200, 1, 0);
  add("Бензин", 1, 3400, 2, 0);
  add("Продукты в дорогу", 2, 2400, 3, 1);
  add("Аренда домика", 3, 12000, 0, 1);
  add("Билеты на подъёмник", 4, 2000, 0, 2);
  add("Кофе и выпечка", 0, 800, 0, 2);
  return { title: "Поездка в горы", people, expenses, payments: [] };
}
