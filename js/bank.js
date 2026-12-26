// Importación de movimientos del banco: entiende las columnas del archivo, separa lo nuevo de lo que
// ya estaba apuntado y propone una categoría. No guarda nada hasta applyBank().

import { iso, parseISO, addDays } from "./stats.js";
import { uid } from "./ui.js";
import { parseAmount, nextOccurrence, catById } from "./finance.js";

const fold = t => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const cents = n => Math.round(n * 100);
const daysApart = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);

// ---------- Del archivo a movimientos
/** Fecha de Excel (número de serie), "26/12/2026", "26-12-26" o "2026-12-26" → "AAAA-MM-DD" o null */
export function parseBankDate(v) {
  if (typeof v === "number") return v > 20000 && v < 80000 ? iso(addDays(new Date(1899, 11, 30), Math.floor(v))) : null;
  const s = String(v ?? "").trim();
  let y, m, d, r;
  if ((r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [, y, m, d] = r;
  else if ((r = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) { [, d, m, y] = r; if (y.length === 2) y = "20" + y; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Importe numérico o de texto: "-12,50 €", "1.234,56 EUR", "12,50-" → número (NaN si no lo es) */
export function parseBankAmount(v) {
  if (typeof v === "number") return Math.round(v * 100) / 100;
  let s = String(v ?? "").replace(/eur(os?)?|€|\s/gi, "").replace(/[−–]/g, "-");
  const neg = s.startsWith("-") || s.endsWith("-");
  s = s.replace(/^[-+]|[-+]$/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const n = parseAmount(s);
  return neg ? -n : n;
}

function findColumns(row) {
  const h = Array.from(row, fold);
  const col = (...tests) => { for (const re of tests) { const i = h.findIndex(x => re.test(x)); if (i >= 0) return i; } return -1; };
  const c = {
    date: col(/^f(echa|\.)? ?(de )?(la )?oper/, /^fecha(?!.*valor)/, /^fecha/),
    amount: col(/^importe/, /^cantidad/),
    out: col(/^(cargos?|debe|gastos?)\b/),
    in: col(/^(abonos?|haber|ingresos?)\b/),
    balance: col(/^saldo/),
    concept: col(/^concepto/, /^(tipo|movimiento|operacion)/),
    detail: col(/^(descripcion|detalle|observaciones|mas datos|beneficiario)/)
  };
  return c.date >= 0 && (c.amount >= 0 || c.out >= 0 || c.in >= 0) && (c.concept >= 0 || c.detail >= 0) ? c : null;
}

// Identificador estable (FNV-1a) para reconocer el mismo movimiento en otro archivo
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/**
 * Tablas del archivo → { rows: [{ ref, date, amount, text, note, balance }], unread, finalBalance }.
 * `unread` son las filas con fecha pero sin un importe legible; `finalBalance`, el saldo del banco tras el último movimiento.
 */
export function parseBank(tables) {
  for (const table of tables) {
    const at = table.findIndex(findColumns);
    if (at < 0) continue;
    const c = findColumns(table[at]);
    const rows = [], repeated = new Map();
    let unread = 0;
    for (const r of table.slice(at + 1)) {
      const date = parseBankDate(r[c.date]);
      if (!date) continue;
      let amount = c.amount >= 0 ? parseBankAmount(r[c.amount]) : NaN;
      if (c.amount < 0) {
        const minus = parseBankAmount(r[c.out]), plus = parseBankAmount(r[c.in]);
        if (minus) amount = -Math.abs(minus);
        else if (plus) amount = Math.abs(plus);
      }
      if (Number.isNaN(amount)) { unread++; continue; }
      if (!amount) continue;
      const clean = i => i < 0 ? "" : String(r[i] ?? "").replace(/\s+/g, " ").trim();
      const concept = clean(c.concept), detail = clean(c.detail);
      const text = [concept, detail].filter(Boolean).join(" · ");
      const balance = c.balance >= 0 ? parseBankAmount(r[c.balance]) : NaN;
      // dos cargos idénticos el mismo día se distinguen por el saldo o, si no hay, por su orden
      const key = [date, cents(amount), fold(text), Number.isNaN(balance) ? "" : cents(balance)].join("|");
      const n = (repeated.get(key) || 0) + 1;
      repeated.set(key, n);
      rows.push({ ref: `${hash(key)}-${cents(amount)}-${n}`, date, amount, text, note: readable(concept, detail), balance: Number.isNaN(balance) ? null : balance });
    }
    if (rows.length) return { rows, unread, finalBalance: lastBalance(rows) };
    throw new Error("El archivo no tiene ningún movimiento que se pueda leer.");
  }
  throw new Error("No encuentro las columnas de fecha, concepto e importe en este archivo.");
}

/** Nombre corto para la nota, sin códigos del banco: "LIDL ZAR-4800175171" → "Lidl zar", "BIZUM CARGO ANA GIL . BENEF: …" → "Bizum a Ana Gil" */
export function readable(concept, detail) {
  const bizum = detail.match(/^bizum (cargo|abono) (.+?) \. (?:benef|orden):/i);
  if (bizum) return `Bizum ${/cargo/i.test(bizum[1]) ? "a" : "de"} ${bizum[2].toLowerCase().replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase())}`.slice(0, 80);
  if (/^n[oó]mina/i.test(concept)) return "Nómina";
  const s = (detail || concept).replace(/\*/g, " ").replace(/[\s-]*\d{10}$/, "").replace(/[\\\s]+$/, "").replace(/\s+/g, " ").trim() || concept;
  return (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s).slice(0, 80);
}

// Los archivos vienen del más nuevo al más antiguo o al revés
function lastBalance(rows) {
  const first = rows[0], last = rows[rows.length - 1];
  if (first.balance == null || last.balance == null) return null;
  if (first.date !== last.date) return first.date > last.date ? first.balance : last.balance;
  if (rows.length === 1) return first.balance;
  return cents(first.balance + rows[1].amount) === cents(rows[1].balance ?? NaN) ? last.balance : first.balance;
}

// ---------- Comparar con lo ya apuntado
// El banco suele registrar la compra unos días después de hacerla (fines de semana y festivos)
const near = (row, date, every) => {
  const d = daysApart(date, row.date);
  return every && every !== "week" ? Math.abs(d) <= 10 : d >= -2 && d <= 5;
};

/**
 * Clasifica cada movimiento del banco para la cuenta indicada:
 *   status "done"  → ya estaba (importado antes, o apuntado con el mismo importe en fechas cercanas); `tx` es el que coincide
 *   status "maybe" → se parece a uno apuntado en otra cuenta o a un fijo con otro importe
 *   status "new"   → falta por apuntar; `recurring` es el fijo pendiente al que corresponde, si lo hay
 */
export function analyzeBank(state, rows, accountId) {
  const { transactions: txs, recurring } = state.finance;
  const every = t => t.recurringId ? recurring.find(r => r.id === t.recurringId)?.every || "month" : null;
  const byRef = new Map(txs.filter(t => t.bankRef).map(t => [t.bankRef, t]));
  const out = rows.map(row => ({ row, status: byRef.has(row.ref) ? "done" : "new", tx: byRef.get(row.ref) || null, recurring: null }));

  // Empareja uno a uno, empezando por las fechas más cercanas: dos cafés iguales necesitan dos apuntes
  const used = new Set();
  const pair = (candidates, fits, status) => {
    const pairs = [];
    for (const x of out) if (x.status === "new") for (const t of candidates) if (fits(x.row, t)) pairs.push([Math.abs(daysApart(x.row.date, t.date)), x, t]);
    for (const [, x, t] of pairs.sort((a, b) => a[0] - b[0])) {
      if (x.status !== "new" || used.has(t.id)) continue;
      used.add(t.id);
      Object.assign(x, { status, tx: t });
    }
  };
  const free = txs.filter(t => !t.bankRef);
  const same = (row, t) => cents(row.amount) === cents(t.amount) && near(row, t.date, every(t));
  pair(free.filter(t => t.accountId === accountId), same, "done");
  pair(free.filter(t => t.accountId !== accountId && !t.transferId), same, "maybe");
  pair(free.filter(t => t.accountId === accountId && t.recurringId),
    (row, t) => row.amount * t.amount > 0 && near(row, t.date, every(t)) && sharesWord(t.note, row.text), "maybe");

  // Fijo que el banco ya ha cobrado pero que la app todavía no ha apuntado
  const taken = new Set();
  for (const x of out) if (x.status === "new") {
    const r = recurring.find(r => !taken.has(r.id) && r.active !== false && r.nextDate > x.row.date && r.accountId === accountId &&
      cents(r.amount) === cents(x.row.amount) && near(x.row, r.nextDate, r.every));
    if (r) { taken.add(r.id); x.recurring = r; }
  }
  return out;
}

function sharesWord(a, b) {
  const words = new Set(fold(b).split(/[^a-z0-9]+/));
  return fold(a).split(/[^a-z0-9]+/).some(w => w.length > 3 && words.has(w));
}

// ---------- Categoría propuesta
const RULES = [
  [/^tarjeta visa · e ?s /, "c-transporte-combustible"],
  [/mercadona|carrefour|\blidl\b|\baldi\b|supermercad|eroski|alcampo|consum\b|simply|hipercor|\bdia\b/, "c-comida-supermercado"],
  [/restaurant|burger|mcdonald|\bkfc\b|telepizza|domino|glovo|just ?eat|uber ?eats|kebab|pizzeri|popeyes|\bplk\d|\bbar\b/, "c-comida-restaurantes"],
  [/cafe|starbucks|panaderia|pasteleria/, "c-comida-cafes-y-snacks"],
  [/repsol|cepsa|moeve|galp|\bshell\b|gasolin|estacion de servicio|combustible|carburante/, "c-transporte-combustible"],
  [/renfe|\biryo\b|\bouigo\b|\balsa\b|tranvia|autobus|\bmetro\b/, "c-transporte-transporte-publico"],
  [/\buber\b|cabify|\btaxi\b|\bbolt\b/, "c-transporte-taxi-y-vtc"],
  [/alquiler|hipoteca/, "c-casa-alquiler-o-hipoteca"],
  [/endesa|iberdrola|naturgy|\bluz\b|\bagua\b|totalenergies/, "c-casa-luz-agua-y-gas"],
  [/movistar|vodafone|orange|digi\b|masmovil|yoigo|pepephone|lowi/, "c-casa-internet-y-movil"],
  [/netflix|spotify|\bhbo\b|disney|dazn|prime video|filmin/, "c-subs-streaming"],
  [/apple\.com|itunes|google (play|one|storage)|icloud|openai|anthropic/, "c-subs-apps-y-servicios"],
  [/^tarjeta visa · game \d|playstation|nintendo|steam ?games/, "c-ocio-videojuegos"],
  [/farmacia/, "c-salud-farmacia"],
  [/clinica|dental|dentista|hospital|optica/, "c-salud-medico"],
  [/gimnasio|\bgym\b|fitness/, "c-deporte-gimnasio"],
  [/decathlon|sprinter/, "c-deporte-material"],
  [/zara|pull ?& ?bear|bershka|\bh ?& ?m\b|primark|springfield|stradivarius/, "c-compras-ropa"],
  [/pccomponentes|mediamarkt|media markt/, "c-compras-tecnologia"],
  [/ikea|leroy merlin|tramas/, "c-compras-hogar"]
];
const INCOME_RULES = [[/nomina|salario/, "c-nomina"], [/devoluc|reembolso/, "c-reemb"]];

/** Categoría (id) o "acc:<cuenta>" si parece un traspaso: lo que elegiste otras veces manda sobre las reglas */
export function suggestCategory(state, row, accountId) {
  const text = fold(`${row.text} · ${row.note}`);
  const list = [...state.finance.transactions].reverse().filter(t => !t.transferId && t.categoryId && t.amount * row.amount > 0);
  const before = list.find(t => t.bankText && fold(t.bankText) === fold(row.note)) ||
    list.find(t => fold(t.note).length > 3 && ` ${text.replace(/[^a-z0-9]+/g, " ")} `.includes(` ${fold(t.note).replace(/[^a-z0-9]+/g, " ").trim()} `));
  if (before && catById(state, before.categoryId)) return before.categoryId;
  if (row.amount < 0 && /cajero|retirada de efectivo|disposicion de efectivo/.test(text)) {
    const cash = state.finance.accounts.find(a => a.type === "efectivo" && a.id !== accountId);
    if (cash) return `acc:${cash.id}`;
  }
  const rule = (row.amount < 0 ? RULES : INCOME_RULES).find(([re, id]) => re.test(text) && catById(state, id));
  return rule ? rule[1] : row.amount < 0 ? "c-otros" : "c-otrosing";
}

// ---------- Guardar
/**
 * Muta el estado. `items`: [{ row, target, recurring }] elegidos en la vista previa (target: categoría o "acc:<cuenta>").
 * `matched`: los que ya estaban, para marcarlos y reconocerlos la próxima vez. Devuelve cuántos ha apuntado.
 */
export function applyBank(state, { accountId, items, matched = [] }) {
  const fin = state.finance;
  const refs = new Set(fin.transactions.map(t => t.bankRef).filter(Boolean));
  for (const { row, tx } of matched) {
    const t = tx && fin.transactions.find(x => x.id === tx.id);
    if (t && !t.bankRef) { t.bankRef = row.ref; t.bankText = row.note; refs.add(row.ref); }
  }
  let added = 0;
  for (const { row, target, recurring } of items) {
    if (refs.has(row.ref)) continue;
    refs.add(row.ref);
    added++;
    const tx = { id: uid(), date: row.date, amount: row.amount, accountId, categoryId: target, note: row.note, source: "banco", bankRef: row.ref, bankText: row.note };
    if (target.startsWith("acc:")) {
      const transferId = uid();
      Object.assign(tx, { categoryId: null, transferId });
      fin.transactions.push(tx, { id: uid(), date: row.date, amount: -row.amount, accountId: target.slice(4), categoryId: null, note: row.note, transferId });
      continue;
    }
    const r = recurring && fin.recurring.find(x => x.id === recurring.id);
    if (r && r.nextDate === recurring.nextDate) {
      Object.assign(tx, { recurringId: r.id, auto: true, note: r.name, categoryId: r.categoryId });
      r.nextDate = nextOccurrence(r.nextDate, r.every, r.day);
    }
    fin.transactions.push(tx);
  }
  state.settings.bankAccountId = accountId;
  return added;
}
