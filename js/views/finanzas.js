// Finanzas: saldo, movimientos, gastos por categoría, fijos, metas y cuentas.

import { areaHeader } from "./area.js";
import { isDesk, tile, spark } from "../desk.js";
import { getState, update } from "../state.js";
import { esc, money, toast, confirmSheet } from "../ui.js";
import { icon } from "../icons.js";
import { iso, parseISO } from "../stats.js";
import { areaChart, ring } from "../charts.js";
import { registerQuickAction } from "../quickadd.js";
import { chargedInPeriod, chargeRecurringNow, nextAfterCharge } from "../finance.js";
import { ACCOUNT_TYPES, FREQS, accountBalance, totalBalance, monthSummary, balanceHistory, catLabel, catColor } from "../finance.js";
import { bankButton, mountBankImport } from "./banco-ui.js";
import { openTxForm, openAccountForm, openRecurringForm, openGoalForm, openContribute, openCategories } from "./finanzas-forms.js";

// Estado de la pantalla (no se guarda): pestaña, mes visible y categoría desplegada
// acc: cuenta elegida en la tarjeta de saldo (null = saldo total)
const ui = { tab: "movs", ym: iso().slice(0, 7), open: null, acc: null, q: "", qLimit: 50, range: 6 };
const TABS = { movs: "Movimientos", gastos: "Gastos", fijos: "Fijos", metas: "Metas", cuentas: "Cuentas" };

registerQuickAction("money", () => openTxForm());

const monthLabel = ym => {
  const [y, m] = ym.split("-").map(Number);
  const s = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); return iso(new Date(y, m - 1 + n, 1)).slice(0, 7); };
const shortDate = s => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(parseISO(s));
const dayLabel = s => { const t = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "short" }).format(parseISO(s)); return t.charAt(0).toUpperCase() + t.slice(1); };
const signed = n => n > 0 ? `+${money(n)}` : money(n);
const perMonth = r => r.every === "week" ? r.amount * 52 / 12 : r.every === "year" ? r.amount / 12 : r.amount;

export function render(state) {
  const fin = state.finance;
  if (!fin.accounts.length) return `
    ${areaHeader(state, "fin")}
    <section class="card onboarding" style="--c:var(--fin)">
      ${icon.fin}
      <h2>Empieza creando una cuenta</h2>
      <p>Una cuenta es donde está tu dinero: el banco, el efectivo, una cuenta de ahorro… Pon el saldo que tiene hoy y a partir de ahí apunta los movimientos.</p>
      <button class="btn primary" type="button" data-act="new-account">Crear mi primera cuenta</button>
    </section>`;

  const sum = monthSummary(state, ui.ym);
  const isCurrent = ui.ym === iso().slice(0, 7);
  if (ui.acc && !fin.accounts.some(a => a.id === ui.acc)) ui.acc = null;   // cuenta borrada
  const acc = ui.acc && fin.accounts.find(a => a.id === ui.acc);
  const cardSum = acc ? monthSummary(state, ui.ym, acc.id) : sum;
  const hist = balanceHistory(state, ui.ym, 6, acc?.id);
  if (isDesk()) return deskRender(state, sum, cardSum, acc, isCurrent);

  return `
    ${areaHeader(state, "fin")}

    <div class="duo"><div class="duo-a">
    <section class="card wine">
      <h2 class="card-h"><span class="h-dot" style="--c:var(--fin)"></span>${acc ? esc(acc.name) : "Saldo total"}<span class="spacer"></span></h2>
      ${fin.accounts.length > 1 ? `<div class="chips acc-chips" role="tablist" aria-label="Ver saldo de">
        <button type="button" role="tab" class="chip small" data-act="acc" data-id="" aria-selected="${!acc}">Total</button>
        ${fin.accounts.map(a => `<button type="button" role="tab" class="chip small" data-act="acc" data-id="${a.id}" aria-selected="${acc?.id === a.id}">${esc(a.name)}</button>`).join("")}
      </div>` : ""}
      <div class="money-big num">${money(acc ? accountBalance(state, acc.id) : totalBalance(state))}</div>
      <div class="money-sub">${acc ? ACCOUNT_TYPES[acc.type] || "Cuenta" : `${fin.accounts.length} cuenta${fin.accounts.length > 1 ? "s" : ""}`}</div>
      <div class="month-nav">
        <button class="icon-btn" type="button" data-act="month" data-n="-1" aria-label="Mes anterior">${icon.back}</button>
        <b>${monthLabel(ui.ym)}</b>
        <button class="icon-btn" type="button" data-act="month" data-n="1" aria-label="Mes siguiente"${isCurrent ? " disabled" : ""}>${icon.chevron}</button>
      </div>
      <div class="split three">
        <div><small>Ingresos</small><b class="num pos">${signed(cardSum.income)}</b></div>
        <div><small>Gastos</small><b class="num neg">${money(cardSum.expense)}</b></div>
        <div><small>Balance</small><b class="num ${cardSum.net >= 0 ? "pos" : "neg"}">${signed(cardSum.net)}</b></div>
      </div>
      ${cardSum.transfers ? `<div class="money-sub">Transferencias del mes: <b class="num">${signed(cardSum.transfers)}</b></div>` : ""}
      ${areaChart(hist, { color: "#ffffff", format: v => money(v).replace(/,\d\d €$/, " €"), id: "bal" })}
      <div class="legend"><span style="--c:var(--fin)">${acc ? `Saldo de ${esc(acc.name)}` : "Saldo total"} a final de cada mes</span></div>
    </section>

    </div><div class="duo-b">

    <div class="chips" role="tablist">${Object.entries(TABS).map(([k, l]) =>
      `<button type="button" role="tab" class="chip" data-act="tab" data-tab="${k}" aria-selected="${ui.tab === k}">${l}</button>`).join("")}</div>

    ${({ movs: movsTab, gastos: gastosTab, fijos: fijosTab, metas: metasTab, cuentas: cuentasTab })[ui.tab](state, sum)}
    </div></div>`;
}

// ---------- Ordenador: cifras arriba, gráfica a lo ancho, y lista junto al gasto por categoría
function deskRender(state, sum, cardSum, acc, isCurrent) {
  const fin = state.finance;
  const months = [...Array(6)].map((_, i) => monthSummary(state, shiftMonth(ui.ym, i - 5), acc?.id));
  const prev = months[4];
  const vs = (now, before) => {
    if (!before) return "";
    const d = Math.round((Math.abs(now) - Math.abs(before)) / Math.abs(before) * 100);
    const name = monthLabel(shiftMonth(ui.ym, -1)).split(" ")[0].slice(0, 3).toLowerCase();
    return d ? `${d > 0 ? "+" : "−"}${Math.abs(d)} % vs ${name}` : `igual que ${name}`;
  };
  const hist = balanceHistory(state, ui.ym, ui.range, acc?.id);
  const grew = hist[hist.length - 1].value - hist[0].value;
  const seg = (items, label) => `<div class="d-seg" role="group" aria-label="${label}">${items}</div>`;
  const accSeg = fin.accounts.length > 1 ? seg([["", "Total"], ...fin.accounts.map(a => [a.id, a.name])].map(([id, n]) =>
    `<button type="button" data-act="acc" data-id="${id}" aria-pressed="${(acc?.id || "") === id}">${esc(n)}</button>`).join(""), "Ver saldo de") : "";
  const actions = `${accSeg}
    ${fin.accounts.length > 1 ? `<button class="btn" type="button" data-act="transfer">⇄ Transferir</button>` : ""}
    <button class="btn primary" type="button" data-act="new-tx">${icon.plus} Nuevo movimiento</button>`;
  const content = ({ movs: movsTab, gastos: gastosTab, fijos: fijosTab, metas: metasTab, cuentas: cuentasTab })[ui.tab](state, sum);

  return `
    ${areaHeader(state, "fin", { sub: monthLabel(ui.ym), actions })}
    <div class="tiles">
      ${tile({ cls: "wine", ico: icon.fin, value: money(acc ? accountBalance(state, acc.id) : totalBalance(state)),
        label: acc ? `Saldo de ${esc(acc.name)}` : `Saldo total · ${fin.accounts.length} ${fin.accounts.length === 1 ? "cuenta" : "cuentas"}`, extra: spark(hist.slice(-6).map(x => x.value)) })}
      ${tile({ color: "var(--fin)", ico: icon.plus, tag: vs(cardSum.income, prev.income), value: signed(cardSum.income), label: "Ingresos del mes", extra: spark(months.map(m => m.income)) })}
      ${tile({ color: "var(--hab)", ico: icon.fin, tag: vs(cardSum.expense, prev.expense), value: money(cardSum.expense), label: "Gastos del mes", extra: spark(months.map(m => -m.expense)) })}
      ${tile({ color: "var(--agenda)", ico: icon.bolt, tag: cardSum.income > 0 && cardSum.net > 0 ? `${Math.round(cardSum.net / cardSum.income * 100)} % ahorrado` : "",
        value: signed(cardSum.net), label: cardSum.transfers ? `Balance · transferencias ${signed(cardSum.transfers)}` : "Balance del mes", extra: spark(months.map(m => m.net)) })}
    </div>
    <section class="card d-chart">
      <div class="d-bar">
        <div><h2 class="card-h">Saldo a final de mes</h2>
          <small>${grew >= 0 ? "Has sumado" : "Has restado"} ${money(Math.abs(grew))} en ${ui.range} meses</small></div>
        <div class="d-seg">
          <button type="button" data-act="month" data-n="-1" aria-label="Mes anterior">‹</button>
          <span>${monthLabel(ui.ym)}</span>
          <button type="button" data-act="month" data-n="1" aria-label="Mes siguiente"${isCurrent ? " disabled" : ""}>›</button>
        </div>
        ${seg([6, 12].map(n => `<button type="button" data-act="range" data-n="${n}" aria-pressed="${ui.range === n}">${n} meses</button>`).join(""), "Periodo")}
      </div>
      ${areaChart(hist, { color: "#ff8fa8", format: v => money(v).replace(/,\d\d €$/, " €"), id: "bal", width: Math.min(1440, Math.max(680, innerWidth - 350)), height: 230 })}
    </section>
    <div class="d-row ${ui.tab === "gastos" ? "d-one" : "d-main"}">
      <div class="d-stack">
        <div class="chips" role="tablist">${Object.entries(TABS).map(([k, l]) =>
          `<button type="button" role="tab" class="chip" data-act="tab" data-tab="${k}" aria-selected="${ui.tab === k}">${l}</button>`).join("")}</div>
        ${content}
      </div>
      ${ui.tab === "gastos" ? "" : `<div class="d-stack">${catsCard(state, sum)}</div>`}
    </div>`;
}

// ---------- Movimientos del mes, agrupados por día
function movsTab(state) {
  const fin = state.finance;
  const accName = id => fin.accounts.find(a => a.id === id)?.name || "Cuenta borrada";
  const txs = fin.transactions
    .filter(t => t.date.startsWith(ui.ym) && !(t.transferId && t.amount > 0))
    .sort((a, b) => b.date.localeCompare(a.date));
  const add = `<div class="btn-row"><button class="btn primary" type="button" data-act="new-tx">${icon.plus} Nuevo movimiento</button>${bankButton()}</div>`;
  if (!txs.length) return `<section class="card">${add}<div class="empty">No hay movimientos en ${monthLabel(ui.ym).toLowerCase()}.</div></section>`;

  const days = new Map();
  txs.forEach(t => { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); });
  return `<section class="card">${add}
    ${[...days.entries()].map(([d, list]) => {
      const dayTotal = list.filter(t => !t.transferId).reduce((s, t) => s + t.amount, 0);
      return `<div class="day-h"><span>${dayLabel(d)}</span><span class="num">${dayTotal ? signed(dayTotal) : ""}</span></div>
      <div class="list tight">${list.map(t => {
        if (t.transferId) {
          const to = fin.transactions.find(x => x.transferId === t.transferId && x.amount > 0);
          return `<button class="item tap" type="button" data-act="edit-tx" data-id="${t.id}">
            <span class="cat-ico" style="--c:var(--cyan)">⇄</span>
            <span class="t">${esc(t.note || "Transferencia")}<small>${esc(accName(t.accountId))} → ${esc(accName(to?.accountId))}</small></span>
            <b class="num">${money(-t.amount)}</b></button>`;
        }
        return `<button class="item tap" type="button" data-act="edit-tx" data-id="${t.id}">
          <span class="cat-ico" style="--c:${catColor(state, t.categoryId)}"></span>
          <span class="t">${esc(t.note || catLabel(state, t.categoryId))}${t.auto ? ` <span class="tag" style="--c:var(--cyan)">Fijo</span>` : ""}<small>${esc(catLabel(state, t.categoryId))} · ${esc(accName(t.accountId))}</small></span>
          <b class="num ${t.amount > 0 ? "pos" : ""}">${signed(t.amount)}</b></button>`;
      }).join("")}</div>`;
    }).join("")}
  </section>`;
}

// ---------- Buscador de gastos (todos los meses). Filtra sin repintar la pantalla para no perder el teclado.
const fold = t => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function searchExpenses(state, q) {
  const words = fold(q).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const accName = id => state.finance.accounts.find(a => a.id === id)?.name || "";
  return state.finance.transactions
    .filter(t => t.amount < 0 && !t.transferId)
    .filter(t => {
      const abs = Math.abs(t.amount);
      // importe en varios formatos: "12,5", "12,50", "12.50", "1.234,56"
      const hay = fold([t.note, catLabel(state, t.categoryId), accName(t.accountId), money(abs), String(abs), String(abs).replace(".", ","), t.date].join(" "));
      return words.every(w => hay.includes(w));
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function searchResults(state) {
  const found = searchExpenses(state, ui.q);
  if (!found.length) return `<div class="empty">Ningún gasto coincide con «${esc(ui.q.trim())}».</div>`;
  const total = found.reduce((s, t) => s - t.amount, 0);
  const accName = id => state.finance.accounts.find(a => a.id === id)?.name || "Cuenta borrada";
  const fullDate = d => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).format(parseISO(d)).replace(".", "");
  return `<div class="kv big"><span>${found.length} ${found.length === 1 ? "gasto" : "gastos"}</span><b class="num neg">${money(total)}</b></div>
    <div class="list tight">${found.slice(0, ui.qLimit).map(t => `
      <button class="item tap" type="button" data-act="edit-tx" data-id="${t.id}">
        <span class="cat-ico" style="--c:${catColor(state, t.categoryId)}"></span>
        <span class="t">${esc(t.note || catLabel(state, t.categoryId))}<small>${fullDate(t.date)} · ${esc(catLabel(state, t.categoryId))} · ${esc(accName(t.accountId))}</small></span>
        <b class="num">${money(t.amount)}</b></button>`).join("")}</div>
    ${found.length > ui.qLimit ? `<button class="btn small" type="button" data-act="q-more" style="margin-top:8px">Ver más (${found.length - ui.qLimit})</button>` : ""}`;
}

// ---------- Gasto del mes por categoría
function gastosTab(state, sum) {
  const searching = !!ui.q.trim();
  return `<section class="card">
    <div class="search"><span>${icon.search}</span><input class="input" type="search" id="exp-search" placeholder="Buscar gastos: Mercadona, comida, 12,50…" autocomplete="off" value="${esc(ui.q)}" aria-label="Buscar gastos"></div>
    <p class="hint" id="exp-hint"${searching ? " hidden" : ""}>Busca en todos los meses por concepto, categoría, cuenta o importe.</p>
    <div id="exp-results"${searching ? "" : " hidden"}>${searching ? searchResults(state) : ""}</div>
  </section>
  <div id="exp-cats"${searching ? " hidden" : ""}>${catsCard(state, sum)}</div>`;
}

function catsCard(state, sum) {
  const total = -sum.expense;
  const manage = `<button class="btn small" type="button" data-act="cats">Categorías</button>`;
  if (!sum.cats.length) return `<section class="card"><h2 class="card-h">Gasto por categoría<span class="spacer"></span>${manage}</h2><div class="empty">Sin gastos en ${monthLabel(ui.ym).toLowerCase()}.</div></section>`;
  const max = sum.cats[0].total;
  return `<section class="card">
    <h2 class="card-h">Gasto por categoría<span class="spacer"></span>${manage}</h2>
    <div class="hbars">${sum.cats.map(c => `
      <button class="hbar" type="button" data-act="open-cat" data-id="${c.id}" aria-expanded="${ui.open === c.id}" style="--c:${c.color}">
        <span class="hb-top"><span class="hb-name">${esc(c.name)}</span><span class="num">${money(c.total)} <small>${Math.round(c.total / total * 100)} %</small></span></span>
        <span class="hb-track"><i style="width:${Math.max(2, c.total / max * 100)}%"></i></span>
      </button>
      ${ui.open === c.id ? `<div class="hb-subs">${c.subs.map(([n, v]) => `<div class="kv"><span>${esc(n)}</span><span class="num">${money(v)}</span></div>`).join("")}</div>` : ""}`).join("")}
    </div>
    <p class="hint">Toca una categoría para ver sus subcategorías.</p>
  </section>`;
}

// ---------- Fijos y suscripciones
function fijosTab(state) {
  const rec = [...state.finance.recurring].sort((a, b) => (a.active === false) - (b.active === false) || (a.nextDate || "").localeCompare(b.nextDate || ""));
  const monthly = rec.filter(r => r.active !== false).reduce((s, r) => s + perMonth(r), 0);
  return `<section class="card">
    <div class="btn-row"><button class="btn primary" type="button" data-act="new-rec">${icon.plus} Nuevo fijo</button></div>
    ${rec.length ? `
      <div class="kv big"><span>Equivale al mes</span><b class="num ${monthly >= 0 ? "pos" : "neg"}">${signed(monthly)}</b></div>
      <div class="list">${rec.map(r => {
        const paid = r.active === false ? null : chargedInPeriod(state, r);
        const per = { week: "esta semana", year: "este año" }[r.every] || "este mes";
        return `<div class="item rec-item${r.active === false ? " is-off" : ""}">
          <button class="rec-main" type="button" data-act="edit-rec" data-id="${r.id}">
            <span class="cat-ico" style="--c:${catColor(state, r.categoryId)}"></span>
            <span class="t">${esc(r.name)}<small>${FREQS[r.every] || "Mensual"} · ${r.active === false ? "En pausa" : paid ? `${r.amount > 0 ? "cobrado" : "pagado"} el ${shortDate(paid.date)} · próximo ${shortDate(r.nextDate)}` : `próximo ${shortDate(r.nextDate)}`}</small></span>
            <b class="num ${r.amount > 0 ? "pos" : ""}">${signed(r.amount)}</b>
          </button>
          ${r.active === false ? "" : paid
            ? `<span class="rec-done" title="Ya apuntado ${per}">${icon.check}</span>`
            : `<button class="btn small rec-charge" type="button" data-act="charge-rec" data-id="${r.id}">${r.amount > 0 ? "Cobrar" : "Pagar"} ya</button>`}
        </div>`;
      }).join("")}</div>
      <p class="hint">Si un mes te lo cobran otro día, pulsa <b>Pagar ya</b>: se apunta hoy y ese mes ya no se vuelve a apuntar solo.</p>`
    : `<div class="empty">Añade tus suscripciones, el alquiler, la nómina… Se apuntarán solos cada vez que toque.</div>`}
  </section>
  ${yearCostCard(state, rec)}`;
}

// Lo que cuestan al año los gastos fijos activos, del más caro al más barato
const perYear = r => r.every === "week" ? r.amount * 52 : r.every === "year" ? r.amount : r.amount * 12;
function yearCostCard(state, rec) {
  const costs = rec.filter(r => r.active !== false && r.amount < 0).map(r => ({ r, year: -perYear(r) })).sort((a, b) => b.year - a.year);
  if (!costs.length) return "";
  const total = costs.reduce((s, c) => s + c.year, 0);
  const income = rec.filter(r => r.active !== false && r.amount > 0).reduce((s, r) => s + perYear(r), 0);
  const max = costs[0].year;
  return `<section class="card">
    <h2 class="card-h"><span class="h-dot" style="--c:var(--fin)"></span>Coste al año<span class="spacer"></span><small class="muted">${costs.length} ${costs.length === 1 ? "gasto fijo" : "gastos fijos"}</small></h2>
    <div class="money-big num neg">${money(total)}</div>
    <div class="money-sub">al año · ${money(total / 12)} al mes · ${money(total / 365)} al día</div>
    <div class="hbars">${costs.map(({ r, year }) => `
      <div class="hbar static" style="--c:${catColor(state, r.categoryId)}">
        <span class="hb-top"><span class="hb-name">${esc(r.name)}<small>${FREQS[r.every] || "Mensual"} · ${money(-r.amount)}</small></span><span class="num">${money(year)} <small>${Math.round(year / total * 100)} %</small></span></span>
        <span class="hb-track"><i style="width:${Math.max(2, year / max * 100)}%"></i></span>
      </div>`).join("")}
    </div>
    ${income > 0 ? `<div class="kv big"><span>Ingresos fijos al año</span><b class="num pos">${signed(income)}</b></div>
    <div class="kv big" style="margin-top:8px"><span>Te queda tras los fijos</span><b class="num ${income - total >= 0 ? "pos" : "neg"}">${signed(income - total)}</b></div>` : ""}
    <p class="hint">Los semanales cuentan 52 veces y los mensuales 12. Los fijos en pausa no se incluyen.</p>
  </section>`;
}

// ---------- Metas de ahorro
function metasTab(state) {
  const goals = state.finance.goals;
  const add = `<div class="btn-row"><button class="btn primary" type="button" data-act="new-goal">${icon.plus} Nueva meta</button></div>`;
  if (!goals.length) return `<section class="card">${add}<div class="empty">Crea una meta (un viaje, un fondo de emergencia…) y ve aportando para verla crecer.</div></section>`;
  return `<section class="card">${add}<div class="goals">${goals.map(g => {
    const pct = Math.min(100, Math.round(g.saved / g.target * 100));
    const left = Math.max(0, g.target - g.saved);
    let plan = "";
    if (g.deadline && left > 0) {
      const now = new Date(), end = parseISO(g.deadline);
      const months = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth());
      plan = end < now ? `<span style="color:var(--danger)">Fecha superada</span>` : `${money(left / months)}/mes hasta ${shortDate(g.deadline)}`;
    }
    return `<div class="goal${pct >= 100 ? " reached" : ""}">
      ${ring(pct, "#7fcf9b", { size: 58, stroke: 6, label: `${pct}%` })}
      <div class="t"><b>${esc(g.name)}</b>
        <small class="num">${money(g.saved)} de ${money(g.target)}</small>
        <small>${pct >= 100 ? "¡Conseguida!" : `Faltan ${money(left)}`}${plan ? ` · ${plan}` : ""}</small>
        <div class="btn-row"><button class="btn small primary" type="button" data-act="contrib" data-id="${g.id}">Aportar</button><button class="btn small" type="button" data-act="edit-goal" data-id="${g.id}">Editar</button></div>
      </div>
    </div>`;
  }).join("")}</div></section>`;
}

// ---------- Cuentas
function cuentasTab(state) {
  const accs = state.finance.accounts;
  return `<section class="card">
    <div class="btn-row">
      <button class="btn primary" type="button" data-act="new-account">${icon.plus} Nueva cuenta</button>
      ${accs.length > 1 ? `<button class="btn" type="button" data-act="transfer">⇄ Transferir</button>` : ""}
    </div>
    <div class="list">${accs.map(a => {
      const b = accountBalance(state, a.id);
      return `<button class="item tap" type="button" data-act="edit-account" data-id="${a.id}">
        <span class="cat-ico" style="--c:var(--fin)"></span>
        <span class="t">${esc(a.name)}<small>${ACCOUNT_TYPES[a.type] || "Cuenta"}</small></span>
        <b class="num ${b < 0 ? "neg" : ""}">${money(b)}</b></button>`;
    }).join("")}</div>
  </section>`;
}

// ---------- Interacción
export function mount(root, _state, signal) {
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const id = b.dataset.id;
    const rerender = () => window.dispatchEvent(new Event("pv:render"));
    switch (b.dataset.act) {
      case "tab": ui.tab = b.dataset.tab; ui.open = null; rerender(); break;
      case "acc": ui.acc = id || null; rerender(); break;
      case "month": ui.ym = shiftMonth(ui.ym, Number(b.dataset.n)); rerender(); break;
      case "range": ui.range = Number(b.dataset.n); rerender(); break;
      case "open-cat": ui.open = ui.open === id ? null : id; rerender(); break;
      case "new-tx": openTxForm(); break;
      case "edit-tx": openTxForm({ id }); break;
      case "transfer": openTxForm({ type: "transfer" }); break;
      case "new-account": openAccountForm(); break;
      case "edit-account": openAccountForm(id); break;
      case "new-rec": openRecurringForm(); break;
      case "edit-rec": openRecurringForm(id); break;
      case "charge-rec": chargeRec(id); break;
      case "new-goal": openGoalForm(); break;
      case "edit-goal": openGoalForm(id); break;
      case "contrib": openContribute(id); break;
      case "cats": openCategories(); break;
      case "q-more": ui.qLimit += 50; paintSearch(root); break;
    }
  }, { signal });
  mountBankImport(root, signal);
  root.querySelector("#exp-search")?.addEventListener("input", e => {
    ui.q = e.target.value; ui.qLimit = 50;
    paintSearch(root);
  }, { signal });
}

function paintSearch(root) {
  const on = !!ui.q.trim();
  root.querySelector("#exp-results").hidden = !on;
  root.querySelector("#exp-hint").hidden = on;
  root.querySelector("#exp-cats").hidden = on;
  root.querySelector("#exp-results").innerHTML = on ? searchResults(getState()) : "";
}

// Cobro manual de un fijo: se apunta hoy y no se repite en el mismo periodo
async function chargeRec(id) {
  const st = getState();
  const r = st.finance.recurring.find(x => x.id === id);
  if (!r) return;
  if (chargedInPeriod(st, r)) { toast("Ya está apuntado en este periodo"); return; }
  const acc = st.finance.accounts.find(a => a.id === r.accountId)?.name || "su cuenta";
  const ok = await confirmSheet({
    title: `¿${r.amount > 0 ? "Cobrar" : "Pagar"} «${r.name}» hoy?`,
    text: `Se apunta hoy ${signed(r.amount)} en ${acc}. ${({ week: "Esta semana", year: "Este año" })[r.every] || "Este mes"} ya no se volverá a apuntar solo; el siguiente será el ${shortDate(nextAfterCharge(r))}.`,
    ok: r.amount > 0 ? "Cobrar" : "Pagar"
  });
  if (!ok) return;
  let tx = null;
  update(s => { tx = chargeRecurringNow(s, id); });
  toast(tx ? `Apuntado: ${r.name} ${signed(r.amount)}` : "Ya estaba apuntado");
}
