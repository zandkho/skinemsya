"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Plus,
  CircleHelp,
  ChevronDown,
  Link2,
  Search,
  X,
  Ellipsis,
  UsersRound,
  ArrowRight,
  Check,
  Copy,
  Pencil,
  Trash2,
  ReceiptText,
  History,
  Utensils,
  Car,
  ShoppingBasket,
  House,
  Ticket,
  ShoppingBag,
  CheckCheck,
  SlidersHorizontal,
  UserRoundPlus,
  RotateCcw,
  CloudOff,
  ClipboardCheck,
} from "lucide-react";
import { Avatar } from "./avatar";
import {
  calculate,
  example,
  categories,
  localDate,
  type Expense,
  type Snapshot,
  type Person,
  type Transfer,
} from "../lib/group";
import type { Action } from "../lib/service";

const icons = [Utensils, Car, ShoppingBasket, House, Ticket, ShoppingBag, ReceiptText];
const money = (n: number) =>
  (n / 100)
    .toLocaleString("ru-RU", { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })
    .replace(/^(\d)(\d{3})(?=,|$)/, "$1 $2") + " ₽";
const amount = (v: FormDataEntryValue | null) =>
  Math.round(Number(String(v).trim().replace(",", ".")) * 100);
const peopleCount = (n: number) =>
  n +
  (n % 10 === 1 && n !== 11
    ? " участник"
    : n % 10 >= 2 && n % 10 <= 4 && (n < 10 || n > 20)
      ? " участника"
      : " участников");
const dateText = (s: string) =>
  new Date(s + "T12:00").toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: s.slice(0, 4) !== localDate().slice(0, 4) ? "numeric" : undefined,
  });
const keygen = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (i) => i.toString(16).padStart(2, "0")).join(
    "",
  );
const token = /^[0-9a-f]{64}$/;
type Saved = { key: string; title: string };
const loadList = (): Saved[] => {
  try {
    return JSON.parse(localStorage.getItem("sk:list") || "[]").filter((x: Saved) => token.test(x.key));
  } catch {
    return [];
  }
};
const menuTitles = {
  help: "Как это работает",
  groups: "Мои компании",
  create: "Новая компания",
  members: "Компания и участники",
  share: "Поделиться компанией",
  expense: "Добавить расход",
  edit: "Изменить расход",
  remove: "Удалить расход?",
  pay: "Отметить возврат",
  history: "История возвратов",
  copy: "Расчёт для друзей",
  filter: "Фильтры",
  forget: "Убрать из списка?",
};
type Menu = keyof typeof menuTitles;
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <div className="line">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Amount({ value }: { value?: number }) {
  return (
    <label>
      Сумма, ₽
      <input
        name="amount"
        required
        inputMode="decimal"
        placeholder="0,00"
        pattern="[0-9]+([.,][0-9]{1,2})?"
        title="Положительная сумма, до двух знаков после запятой"
        maxLength={14}
        defaultValue={value ? String(value / 100).replace(".", ",") : ""}
      />
    </label>
  );
}
async function request(key: string, revision: number, action: Action): Promise<Snapshot> {
  const res = await fetch("/api/group", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, revision, action }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Сервер недоступен. Обновите страницу.");
  const data = (await res.json()) as Snapshot & { error?: string };
  if (!res.ok)
    throw Object.assign(Error(data.error || "Не удалось сохранить данные"), { status: res.status });
  return data;
}
function demo() {
  const group = example();
  return { group, revision: 0, summary: calculate(group) };
}
const errorText = (e: unknown) =>
  e instanceof Error && !(e instanceof TypeError || e instanceof DOMException)
    ? e.message
    : "Не удалось связаться с сервером. Проверьте подключение и повторите попытку.";

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>(demo);
  const { group, revision, summary } = snapshot;
  const { title, people, expenses, payments } = group;
  const { total, transfers, net } = summary;
  const [key, setKey] = useState(""),
    [list, setList] = useState<Saved[]>([]);
  const [menu, setMenu] = useState<Menu | null>(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [offline, setOffline] = useState(false);
  const [entry, setEntry] = useState<Expense>(),
    [debt, setDebt] = useState<Transfer>();
  const [members, setMembers] = useState<Person[]>([]),
    [split, setSplit] = useState<string[]>([]);
  const [category, setCategory] = useState(0),
    [filter, setFilter] = useState(""),
    [payer, setPayer] = useState("");
  const [search, setSearch] = useState(false),
    [query, setQuery] = useState(""),
    [forget, setForget] = useState("");
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const epoch = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const person = (id: string) => people.find((p) => p.id === id)!;
  const name = (id: string) => person(id)?.name;
  const shareUrl =
    key && typeof window !== "undefined" ? location.origin + location.pathname + "#" + key : "";
  const breakdown = [
    title + " · " + money(total),
    ...transfers.map((t) => name(t.from) + " → " + name(t.to) + "  " + money(t.amount)),
    ...(!transfers.length ? ["Все в расчёте!"] : []),
  ].join("\n");
  function notify(s: string) {
    setToast(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 2800);
  }
  function saveList(items: Saved[]) {
    setList(items);
    try {
      localStorage.setItem("sk:list", JSON.stringify(items));
    } catch {
      notify("Сохраните ссылку. Память браузера недоступна.");
    }
  }
  function apply(k: string, data: Snapshot) {
    setKey(k);
    setSnapshot(data);
    setOffline(false);
    if (k) {
      saveList([{ key: k, title: data.group.title }, ...loadList().filter((x) => x.key !== k)]);
      history.replaceState(null, "", "#" + k);
    } else history.replaceState(null, "", location.pathname);
  }
  function reset() {
    setFilter("");
    setPayer("");
    setSearch(false);
    setQuery("");
    setTab(false);
    setExpanded(false);
  }
  function show(next: Menu | null) {
    setMenu(next);
    setCopied(false);
    setError("");
    if (next === "create")
      setMembers([0, 1].map((avatar) => ({ id: crypto.randomUUID(), name: "", avatar })));
    if (next === "members") setMembers(people);
  }
  async function open(k: string) {
    const seq = ++epoch.current;
    setLoading(true);
    show(null);
    reset();
    try {
      if (k && !token.test(k)) throw Error("Ссылка неполная. Попросите прислать её ещё раз.");
      const data = k ? await request(k, 0, { type: "read" }) : demo();
      if (seq === epoch.current) apply(k, data);
    } catch (e) {
      if (seq === epoch.current) setError(errorText(e));
    } finally {
      if (seq === epoch.current) setLoading(false);
    }
  }
  useEffect(() => {
    function init() {
      const items = loadList();
      setList(items);
      const k = location.hash.slice(1) || items[0]?.key || "";
      void open(k);
    }
    init();
    window.addEventListener("hashchange", init);
    return () => window.removeEventListener("hashchange", init);
  }, []);
  useEffect(() => {
    if (!key || loading || busy || menu) return;
    let cancelled = false;
    async function refresh() {
      if (document.hidden) return;
      try {
        const data = await request(key, revision, { type: "read" });
        if (cancelled) return;
        setOffline(false);
        if (data.revision > revision) {
          apply(key, data);
          notify("Расходы обновлены");
        }
      } catch {
        if (!cancelled) setOffline(true);
      }
    }
    const interval = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [key, revision, menu, busy, loading]);
  async function submit(action: Action | null, message = "") {
    if (busy || loading) return;
    setBusy(true);
    setError("");
    const seq = ++epoch.current;
    let k = key,
      data = snapshot;
    try {
      if (action?.type === "create") {
        k = keygen();
        data = await request(k, 0, action);
        reset();
      } else {
        if (!k) {
          k = keygen();
          data = await request(k, 0, { type: "example" });
          if (seq !== epoch.current) return;
          apply(k, data);
        }
        if (action) data = await request(k, data.revision, action);
      }
      if (seq !== epoch.current) return;
      apply(k, data);
      if (!action) show("share");
      else {
        show(null);
        if (action.type === "expense") {
          reset();
        }
        notify(message);
      }
    } catch (e) {
      if ((e as any).status === 409 && key) {
        show(null);
        await open(key);
        notify(errorText(e));
      } else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function edit(e?: Expense) {
    setEntry(e);
    setSplit(e?.split || people.map((p) => p.id));
    setCategory(e?.category || 0);
    show(e ? "edit" : "expense");
  }
  function saveMeta(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const data = {
      title: String(fd.get("title")).trim(),
      people: members.map((p) => ({ ...p, name: p.name.trim() })),
    };
    if (!data.title || data.people.some((p) => !p.name)) return setError("Заполните название и имена.");
    if (new Set(data.people.map((p) => p.name.toLowerCase())).size !== members.length)
      return setError("Дайте участникам разные имена.");
    const creating = menu === "create";
    void submit(
      { type: creating ? "create" : "change", data },
      creating ? "Компания создана" : "Изменения сохранены",
    );
  }
  function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const item = {
      id: entry?.id || crypto.randomUUID(),
      date: String(fd.get("date")),
      title: String(fd.get("title")).trim(),
      amount: amount(fd.get("amount")),
      category,
      paidBy: String(fd.get("paidBy")),
      split: people.map((p) => p.id).filter((id) => split.includes(id)),
    };
    if (!item.title || !item.split.length || !item.amount)
      return setError("Укажите название, сумму и на кого делить расход.");
    void submit({ type: "expense", entry: item }, entry ? "Расход изменён" : "Расход добавлен");
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setError("Выделите текст и скопируйте вручную.");
    }
  }
  const visible = expenses
    .filter(
      (e) =>
        (!payer || e.paidBy === payer) &&
        (filter === "" || e.category === Number(filter)) &&
        (e.title + " " + name(e.paidBy)).toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const send = (s: string) => (
    <button disabled={busy} className="primary full">
      {busy ? "Сохраняем…" : s}
    </button>
  );
  const face = (id: string) => (
    <span className="face">
      <Avatar p={person(id)} />
      <b>{name(id)}</b>
    </span>
  );
  const participants = (
    <>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </>
  );
  const average = Math.round(total / people.length);
  return (
    <>
      <header>
        <div className="wrap line">
          <div className="brand">
            <img width="36" height="36" src="/favicon.svg" alt="" />
            Скинемся
          </div>
          <div className="tools">
            <button aria-label="Как это работает" className="help" onClick={() => show("help")}>
              <CircleHelp />
              <span>Как это работает</span>
            </button>
            <button className="outline" onClick={() => show("create")}>
              <Plus />
              Новая компания
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {loading ? (
          <div className="blank">Открываем компанию…</div>
        ) : (
          <>
            {error && !menu && (
              <div className="warning" role="alert">
                {error} <button onClick={() => open(location.hash.slice(1))}>Повторить</button>{" "}
                <button onClick={() => open(key)}>Закрыть</button>
              </div>
            )}
            {offline && (
              <div className="warning">
                <CloudOff size={17} /> Нет связи с сервером. Последние изменения могут быть не видны.
              </div>
            )}
            <div className="heading line">
              <h1>
                <button onClick={() => show("groups")} aria-label={title + ". Мои компании"}>
                  {title}
                  <ChevronDown />
                </button>
              </h1>
              <div className="groupTools">
                <button
                  className="faces"
                  onClick={() => show("members")}
                  title="Участники и название"
                  aria-label="Компания и участники"
                >
                  {people.slice(0, 4).map((p) => (
                    <Avatar p={p} key={p.id} />
                  ))}
                  <span>{people.length > 4 ? "+" + (people.length - 4) : <Plus />}</span>
                </button>
                <button className="outline" disabled={busy} onClick={() => void submit(null)}>
                  <Link2 />
                  Поделиться
                </button>
              </div>
            </div>
            <section className="hero">
              <div className="heroText">
                <p>Общие расходы</p>
                <strong className={total >= 1e9 ? "long" : ""}>{money(total)}</strong>
                <div className="subhero">
                  {peopleCount(people.length)}
                  <i />в среднем {money(average)} на человека
                </div>
                <button className="primary" onClick={() => edit()}>
                  <Plus />
                  Добавить расход
                </button>
              </div>
            </section>
            <div className="columns">
              <section className={"card expenses" + (expanded ? " expanded" : "")}>
                <div className="line cardTitle">
                  <h2>
                    Расходы <small>{visible.length}</small>
                  </h2>
                  <div className="actions">
                    <button
                      aria-label="Поиск расходов"
                      className={"icon " + (search ? "active" : "")}
                      onClick={() => {
                        setSearch(!search);
                        setQuery("");
                      }}
                    >
                      <Search />
                    </button>
                    <button
                      aria-label="Фильтры"
                      className={"icon " + (filter || payer ? "active" : "")}
                      onClick={() => show("filter")}
                    >
                      <SlidersHorizontal />
                    </button>
                  </div>
                </div>
                {search && (
                  <div className="search">
                    <input
                      autoFocus
                      placeholder="Поиск по названию или имени"
                      aria-label="Поиск"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    <button
                      className="icon"
                      aria-label="Закрыть поиск"
                      onClick={() => {
                        setSearch(false);
                        setQuery("");
                      }}
                    >
                      <X />
                    </button>
                  </div>
                )}
                {(filter || payer) && (
                  <div>
                    <button className="chip" onClick={reset}>
                      {[name(payer), categories[Number(filter || -1)]].filter(Boolean).join(" · ")}{" "}
                      <X size={15} />
                    </button>
                  </div>
                )}
                {visible.map((e) => {
                  const Icon = icons[e.category];
                  return (
                    <button className="expense row" onClick={() => edit(e)} key={e.id}>
                      <span className={"cat c" + e.category}>
                        <Icon />
                      </span>
                      <span className="details">
                        <b>{e.title}</b>
                        <span>
                          {name(e.paidBy)} <i />
                          <time suppressHydrationWarning dateTime={e.date}>
                            {dateText(e.date)}
                          </time>
                        </span>
                      </span>
                      <b className="price">{money(e.amount)}</b>
                      <Ellipsis className="dots" />
                    </button>
                  );
                })}
                {visible.length > 4 && (
                  <button
                    className={"more" + (visible.length > 12 ? " many" : "")}
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? "Свернуть" : "Показать все расходы"}
                  </button>
                )}
                {!visible.length && (
                  <div className="blank">
                    <ReceiptText />
                    {expenses.length ? "Ничего не найдено" : "Расходов пока нет"}
                    <button className="textBtn" onClick={() => (expenses.length ? reset() : edit())}>
                      {expenses.length ? "Сбросить фильтры" : "Добавить первый расход"}
                    </button>
                  </div>
                )}
              </section>
              <aside>
                <section className="card debts">
                  <div className="line cardTitle">
                    <h2>Кто кому должен</h2>
                    <button
                      title="История возвратов"
                      aria-label="История возвратов"
                      className="icon"
                      onClick={() => show("history")}
                    >
                      <History />
                    </button>
                  </div>
                  {transfers.map((t) => (
                    <div key={t.from + "-" + t.to} className="row debt">
                      <div className="pair">
                        {face(t.from)}
                        <ArrowRight />
                        {face(t.to)}
                      </div>
                      <b className="price">{money(t.amount)}</b>
                      <button
                        aria-label={"Отметить возврат, " + name(t.from) + " → " + name(t.to)}
                        title="Отметить возврат"
                        className="pay"
                        onClick={() => {
                          setDebt(t);
                          show("pay");
                        }}
                      >
                        <Check />
                      </button>
                    </div>
                  ))}
                  {!transfers.length && (
                    <div className="blank">
                      <CheckCheck />
                      {expenses.length || payments.length ? "Все в расчёте!" : "Долгов пока нет"}
                    </div>
                  )}
                  {transfers.length > 0 && (
                    <button className="wide" onClick={() => show("copy")}>
                      <Copy />
                      Скопировать расчёт
                    </button>
                  )}
                </section>
                <section className="card balances">
                  <div className="line cardTitle">
                    <h2>Участники</h2>
                    <button
                      onClick={() => show("members")}
                      className="icon"
                      title="Изменить компанию"
                      aria-label="Изменить компанию"
                    >
                      <Pencil />
                    </button>
                  </div>
                  <div className="switch">
                    <button className={!tab ? "selected" : ""} onClick={() => setTab(false)}>
                      Баланс
                    </button>
                    <button className={tab ? "selected" : ""} onClick={() => setTab(true)}>
                      Оплачено
                    </button>
                  </div>
                  {people.map((p) => (
                    <div className="row line" key={p.id}>
                      {face(p.id)}
                      {tab ? (
                        <b>
                          {money(expenses.reduce((s, e) => s + (e.paidBy === p.id ? e.amount : 0), 0))}
                        </b>
                      ) : (
                        <b className={net[p.id] > 0 ? "positive" : net[p.id] < 0 ? "negative" : ""}>
                          {net[p.id] > 0 ? "+" : ""}
                          {money(net[p.id])}
                        </b>
                      )}
                    </div>
                  ))}
                  {!tab && (
                    <p className="hint">
                      Плюс — сколько вернут участнику. Минус — сколько ему нужно вернуть.
                    </p>
                  )}
                </section>
              </aside>
            </div>
            <footer>
              <button onClick={() => show("groups")}>
                <UsersRound />
                {key ? "Мои компании" : "Демо-компания"}
              </button>
              <button onClick={() => show("help")}>Помощь</button>
            </footer>
          </>
        )}
      </main>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {menu && (
        <Modal
          key={menu}
          title={menuTitles[menu]}
          close={() => {
            if (!busy) show(null);
          }}
        >
          {error && (
            <div role="alert" className="warning">
              {error}
            </div>
          )}
          {menu === "help" && (
            <div className="helpText">
              <h3>Соберите компанию</h3>
              <p>
                «Поездка в горы» — пример для знакомства. Нажмите «Новая компания», укажите название и
                имена друзей. Для перехода между компаниями нажмите на название.
              </p>
              <h3>Добавляйте расходы</h3>
              <p>
                Укажите, кто заплатил и кому досталась покупка. Сумма делится поровну, лишние копейки
                распределяются по порядку списка. Нажмите на расход, чтобы исправить его.
              </p>
              <h3>Рассчитайтесь</h3>
              <p>
                Стрелка ведёт от должника к получателю. После реальной передачи денег нажмите галочку и
                укажите сумму. История возвратов доступна по значку часов. Сервис сам деньги не
                переводит.
              </p>
              <h3>Сохраните ссылку</h3>
              <p>
                Откройте «Поделиться». Любой, у кого есть ссылка, видит и меняет данные компании.
                Используйте прозвища и отправляйте ссылку только друзьям. Список компаний хранится в этом
                браузере.
              </p>
              <button className="primary full" onClick={() => show(null)}>
                Понятно
              </button>
            </div>
          )}
          {menu === "groups" && (
            <>
              {list.map((x) => (
                <div key={x.key} className="line row">
                  <button className="company" onClick={() => open(x.key)}>
                    {x.title}
                    {x.key === key && <Check />}
                  </button>
                  <button
                    className="icon"
                    aria-label="Убрать из списка"
                    onClick={() => {
                      setForget(x.key);
                      show("forget");
                    }}
                  >
                    <X />
                  </button>
                </div>
              ))}
              <button className="row company" onClick={() => open("")}>
                Поездка в горы · демо {!key && <Check />}
              </button>
              <button className="wide" onClick={() => show("members")}>
                <Pencil />
                Изменить текущую компанию
              </button>
              <button className="primary full" onClick={() => show("create")}>
                <Plus />
                Новая компания
              </button>
            </>
          )}
          {menu === "forget" && (
            <>
              <p>
                Компания «{list.find((x) => x.key === forget)?.title}» исчезнет из этого браузера. Данные
                останутся на сервере. Чтобы вернуться, понадобится секретная ссылка.
              </p>
              <button
                className="wide"
                onClick={() => {
                  saveList(list.filter((x) => x.key !== forget));
                  if (key === forget) open("");
                  else show("groups");
                }}
              >
                Убрать из списка
              </button>
            </>
          )}
          {(menu === "create" || menu === "members") && (
            <form onSubmit={saveMeta}>
              <label>
                Название компании
                <input
                  required
                  name="title"
                  placeholder="Например, выходные на даче"
                  maxLength={50}
                  defaultValue={menu === "create" ? "" : title}
                />
              </label>
              <div className="label">Участники</div>
              {members.map((p, i) => {
                const locked =
                  members.length <= 2 ||
                  expenses.some((e) => e.paidBy === p.id || e.split.includes(p.id)) ||
                  payments.some((t) => t.from === p.id || t.to === p.id);
                return (
                  <div key={p.id} className="member">
                    <Avatar p={p} />
                    <input
                      aria-label={"Имя " + (i + 1)}
                      required
                      placeholder={"Имя " + (i + 1)}
                      value={p.name}
                      maxLength={26}
                      onChange={(e) =>
                        setMembers(
                          members.map((m) => (m.id === p.id ? { ...m, name: e.target.value } : m)),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="icon"
                      aria-label="Убрать участника"
                      disabled={locked}
                      onClick={() => setMembers(members.filter((m) => m.id !== p.id))}
                    >
                      <X />
                    </button>
                  </div>
                );
              })}
              {members.length < 24 && (
                <button
                  className="textBtn"
                  type="button"
                  onClick={() =>
                    setMembers([
                      ...members,
                      { id: crypto.randomUUID(), avatar: members.length, name: "" },
                    ])
                  }
                >
                  <UserRoundPlus />
                  Добавить участника
                </button>
              )}
              <p className="hint">
                {menu === "create"
                  ? "От 2 до 24 участников. Используйте имена или прозвища."
                  : "Участника с операциями можно только переименовать. Новые участники не делят старые расходы."}
              </p>
              {send(menu === "create" ? "Создать компанию" : "Сохранить")}
            </form>
          )}
          {(menu === "expense" || menu === "edit") && (
            <form onSubmit={saveExpense}>
              <label>
                Название расхода
                <input
                  name="title"
                  required
                  placeholder="Например, обед"
                  defaultValue={entry?.title}
                  maxLength={80}
                />
              </label>
              <div className="two">
                <Amount value={entry?.amount} />
                <label>
                  Дата
                  <input type="date" name="date" defaultValue={entry?.date || localDate()} required />
                </label>
              </div>
              <div className="two">
                <label>
                  Кто заплатил
                  <select name="paidBy" defaultValue={entry?.paidBy}>
                    {participants}
                  </select>
                </label>
                <label>
                  Категория
                  <select value={category} onChange={(e) => setCategory(+e.target.value)}>
                    {categories.map((s, i) => (
                      <option key={s} value={i}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="line label">
                На кого делим
                <button
                  className="textBtn"
                  type="button"
                  onClick={() => setSplit(split.length === people.length ? [] : people.map((p) => p.id))}
                >
                  {split.length === people.length ? "Снять все" : "Выбрать всех"}
                </button>
              </div>
              <div className="choices">
                {people.map((p) => (
                  <label key={p.id}>
                    <input
                      type="checkbox"
                      checked={split.includes(p.id)}
                      onChange={(e) =>
                        setSplit(e.target.checked ? [...split, p.id] : split.filter((x) => x !== p.id))
                      }
                    />
                    {p.name}
                  </label>
                ))}
              </div>
              {send(entry ? "Сохранить" : "Добавить расход")}
              {entry && (
                <button className="remove" type="button" onClick={() => show("remove")}>
                  <Trash2 />
                  Удалить расход
                </button>
              )}
            </form>
          )}
          {menu === "remove" && entry && (
            <>
              <p>
                «{entry.title}» на {money(entry.amount)} исчезнет из расчёта у всех участников. Учтённые
                возвраты сохранятся.
              </p>
              <button
                className="primary full"
                disabled={busy}
                onClick={() => submit({ type: "remove", id: entry.id }, "Расход удалён")}
              >
                Удалить
              </button>
            </>
          )}
          {menu === "pay" && debt && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = amount(new FormData(e.currentTarget).get("amount"));
                if (!n || n > debt.amount)
                  return setError("Укажите сумму от 0,01 ₽ до " + money(debt.amount));
                void submit({ ...debt, type: "pay", amount: n, date: localDate() }, "Возврат учтён");
              }}
            >
              <div className="pair">
                {face(debt.from)}
                <ArrowRight />
                {face(debt.to)}
              </div>
              <Amount value={debt.amount} />
              <p className="hint">
                Можно вернуть часть долга. Отмечайте только переданные деньги. Отменить запись можно в
                истории возвратов.
              </p>
              {send("Подтвердить возврат")}
            </form>
          )}
          {menu === "history" &&
            (payments.length ? (
              payments.map((p) => (
                <div className="row line" key={p.id}>
                  <div className="details">
                    <b>
                      {name(p.from)} → {name(p.to)}
                    </b>
                    <span>
                      {dateText(p.date)} · {money(p.amount)}
                    </span>
                  </div>
                  <button
                    disabled={busy}
                    className="textBtn"
                    onClick={() => submit({ type: "undo", id: p.id }, "Возврат отменён")}
                  >
                    <RotateCcw />
                    Отменить
                  </button>
                </div>
              ))
            ) : (
              <p>
                Здесь появятся отмеченные возвраты. Нажмите галочку рядом с долгом после передачи денег.
              </p>
            ))}
          {(menu === "share" || menu === "copy") && (
            <>
              <p>
                {menu === "share"
                  ? "Любой, у кого есть ссылка, сможет смотреть и менять расходы. Сохраните ссылку и передайте только участникам."
                  : "Можно отправить друзьям этот текст без доступа к самой компании."}
              </p>
              <textarea
                readOnly
                aria-label={menu === "share" ? "Секретная ссылка" : "Расчёт"}
                onFocus={(e) => e.target.select()}
                rows={menu === "share" ? 3 : Math.min(10, transfers.length + 2)}
                value={menu === "share" ? shareUrl : breakdown}
              />
              <button
                className="primary full"
                onClick={() => copy(menu === "share" ? shareUrl : breakdown)}
              >
                {copied ? (
                  <>
                    <ClipboardCheck />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy />
                    {menu === "share" ? "Скопировать ссылку" : "Скопировать"}
                  </>
                )}
              </button>
            </>
          )}
          {menu === "filter" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                setFilter(String(f.get("filter")));
                setPayer(String(f.get("payer")));
                show(null);
              }}
            >
              <label>
                Кто заплатил
                <select name="payer" defaultValue={payer}>
                  <option value="">Все участники</option>
                  {participants}
                </select>
              </label>
              <label>
                Категория
                <select name="filter" defaultValue={filter}>
                  <option value="">Все категории</option>
                  {categories.map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              {send("Применить")}
              <button
                className="wide"
                type="button"
                onClick={() => {
                  reset();
                  show(null);
                }}
              >
                Сбросить
              </button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
