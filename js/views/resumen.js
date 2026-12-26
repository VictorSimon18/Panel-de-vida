// Pantalla de resumen (cristal «maqueta C»): tarjeta principal, mosaico y tarjetas del día.

import { AREAS, levelFromXp, titleFor } from "../game.js";
import { esc, int, money as eur, longDate, monthName, toast, avatar } from "../ui.js";
import { icon } from "../icons.js";
import { backupDue } from "../backup.js";
import { update } from "../state.js";
import { todayItems, money, week, streak, iso, parseISO } from "../stats.js";
import { weightTrend } from "../trends.js";
import { balanceHistory } from "../finance.js";
import { openQuickAdd } from "../quickadd.js";
import { isDesk, deskHeader, spark, tile, bar } from "../desk.js";
import { showHabTab } from "./habitos.js";
import { STEPS_HABIT_ID } from "../inbox.js";
import { habitsToday, habitValue, setHabitValue, AUTO_LABEL } from "../habits.js";
import { toggleTask } from "../agenda.js";
import { weekChart, ring } from "../charts.js";
import { catColor, catLabel } from "../finance.js";
import { openTxForm } from "./finanzas-forms.js";
import { weeklyBanner, closeWeekly, monthlyBanner, closeMonthly, showMonths } from "./semana.js";
import { diaryCard, viewEntry, openEntryForm } from "./diario.js";

const PRI = { alta: ["Alta", "var(--danger)"], media: ["Media", "var(--agenda)"], baja: ["Baja", "var(--muted)"] };
const shortDate = s => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(parseISO(s));
const num1 = n => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, useGrouping: "always" }).format(n);

const greeting = () => { const h = new Date().getHours(); return h < 6 ? "Buenas noches" : h < 14 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches"; };

export function render(state) {
  const g = state.game;
  const lv = levelFromXp(g.xp);
  const days = streak(state);
  if (isDesk()) return deskRender(state, lv, days);

  return `
    <header class="topbar">
      <a class="logo" href="#resumen" aria-label="Resumen">${avatar(state)}</a>
      <div class="who"><div class="hello">${greeting()},</div><div class="alias">${esc(state.profile.alias)}</div></div>
      <div class="streak${days ? "" : " off"}" title="Días seguidos apuntando algo">${icon.flame}<span class="num">${days}</span></div>
      <a class="icon-btn" href="#ajustes" aria-label="Ajustes">${icon.gear}</a>
    </header>

    ${banners(state)}
    ${monthlyBanner(state)}
    ${weeklyBanner(state)}

    <div class="lead">
    ${heroCard(state, lv, days)}
    <section class="card areas" aria-label="Niveles por área">
      <div class="area-levels">${Object.values(AREAS).map(a => {
        const al = levelFromXp(g.areaXp[a.key] || 0);
        return `<a href="#${a.route}" style="--c:${a.color}"><span class="al-ico">${icon[a.key]}</span><div class="lbl">${a.short}</div><div class="lv">Nv. ${al.level}</div><div class="mini"><i style="width:${al.pct}%"></i></div></a>`;
      }).join("")}</div>
    </section>
    ${tiles(state)}
    </div>

    <div class="cols">
    <div class="col col-1">
    ${todayCard(state)}
    ${diaryCard(state)}
    </div>
    <div class="col col-2">
    ${habitsCard(state)}
    ${weekCard(state)}
    </div>
    <div class="col col-3">
    ${moneyCard(state)}
    </div>
    </div>`;
}

// ---------- Ordenador: todo a la vista sin bajar; las filas se reparten el alto de la ventana (ver desktop.css)
function deskRender(state, lv, days) {
  const { pending } = todayItems(state);
  const day = longDate();
  return `
    ${deskHeader(`${greeting()}, ${esc(state.profile.alias)}`,
      `${day.charAt(0).toUpperCase() + day.slice(1)} · ${pending.length ? `${pending.length} ${pending.length === 1 ? "cosa pendiente" : "cosas pendientes"} hoy` : "nada pendiente hoy"}`,
      `<a class="btn" href="#logros">Ver logros</a><button class="btn primary" type="button" data-act="quick">${icon.plus} Nuevo</button>`)}
    ${banners(state)}
    ${monthlyBanner(state)}
    ${weeklyBanner(state)}
    <div class="d-row d-main">
      <div class="d-stack">
        ${heroCard(state, lv, days)}
        ${tiles(state)}
      </div>
      ${todayCard(state)}
    </div>
    <div class="d-row d-three">
      ${habitsCard(state)}
      ${moneyCard(state, true)}
      ${areasCard(state)}
    </div>
    <div class="d-row d-two">
      ${weekCard(state)}
      ${diaryCard(state)}
    </div>`;
}

function areasCard(state) {
  return `<section class="card d-areas">
    <h2 class="card-h">Tus áreas<span class="spacer"></span><a href="#logros">Logros</a></h2>
    ${Object.values(AREAS).map(a => {
      const al = levelFromXp(state.game.areaXp[a.key] || 0);
      return `<a href="#${a.route}" style="--c:${a.color}"><span><b>${a.short}</b><em>Nv. ${al.level}</em></span>${bar(al.pct, a.color)}</a>`;
    }).join("")}
  </section>`;
}

/** Los siete días de la semana en curso, con hoy marcado */
function weekStrip() {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
  return `<div class="d-week">${["L", "M", "X", "J", "V", "S", "D"].map((l, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return `<span${iso(d) === iso(now) ? ' class="on"' : ""}><small>${l}</small>${d.getDate()}</span>`;
  }).join("")}</div>`;
}

function banners(state) {
  let out = "";
  if (state.settings.demo) out += `
    <div class="banner" style="--c:var(--cyan)">${icon.sparkle}
      <div class="t"><b>Estás viendo datos de ejemplo</b>Quítalos en Ajustes cuando quieras empezar con los tuyos.</div>
      <a class="btn small" href="#ajustes">Ajustes</a>
    </div>`;
  else if (backupDue(state)) out += `
    <div class="banner" style="--c:var(--warn)">${icon.download}
      <div class="t"><b>Haz una copia de seguridad</b>${state.settings.lastBackupAt ? "Hace más de 7 días de la última." : "Todavía no has exportado ninguna."}</div>
      <a class="btn small" href="#ajustes">Copiar</a>
    </div>`;
  return out;
}

// ---------- Tarjeta principal: titular calculado con lo que queda hoy, nivel y accesos
function headline(state) {
  const pend = todayItems(state).pending.length;
  if (pend) return pend === 1 ? "Hoy tienes 1 <em>pendiente</em>" : `Hoy tienes ${pend} <em>pendientes</em>`;
  const habits = habitsToday(state).filter(h => !h.done).length;
  if (habits) return habits === 1 ? "Te queda 1 <em>hábito</em>" : `Te quedan ${habits} <em>hábitos</em>`;
  return "Hoy vas <em>al día</em>";
}

function heroCard(state, lv, days) {
  const g = state.game;
  return `<section class="hero" aria-label="Nivel y experiencia">
    <div class="hero-top">
      <div>
        <span class="hero-chip"><i></i>Nivel ${lv.level} · ${titleFor(lv.level)}</span>
        <h2>${headline(state)}</h2>
        <p>Llevas ${int(lv.into)} de ${int(lv.need)} XP. Te faltan ${int(lv.need - lv.into)} para el nivel ${lv.level + 1}.</p>
      </div>
      <div class="hero-ring">${ring(lv.pct, "#fff", { size: 96, stroke: 8 })}<span><b class="num">${lv.pct}%</b><small>del nivel</small></span></div>
    </div>
    <div class="hero-stats">
      <div><b class="num">${(g.achievements || []).length}</b><small>logros</small></div>
      <div><b class="num">${days}</b><small>${days === 1 ? "día de racha" : "días de racha"}</small></div>
      <div><b class="num">${int(g.xp)}</b><small>XP en total</small></div>
    </div>
    <div class="hero-acts">
      <a class="hero-btn solid" href="#logros">Ver logros ${icon.chevron}</a>
      <button class="hero-btn" type="button" data-act="quick">${icon.plus} Apuntar</button>
    </div>
  </section>`;
}

// ---------- Mosaico: saldo, pasos, hábitos y peso
function tiles(state) {
  const today = iso();
  const m = money(state);
  const accounts = state.finance.accounts.length;
  const stepsHabit = state.habits.habits.find(h => h.id === STEPS_HABIT_ID && !h.archived);
  const steps = stepsHabit ? habitValue(state, stepsHabit, today) : 0;
  const goal = stepsHabit?.target || 10000;
  const habits = habitsToday(state);
  const done = habits.filter(h => h.done).length;
  const w = weightTrend(state, 30);
  const d7 = w.change7;
  return `<div class="tiles">
    ${tile({ cls: "wine", href: "#finanzas", ico: icon.fin, tag: m.income > 0 ? `+${int(m.income)} €` : "",
      value: eur(m.total).replace(/,\d\d €$/, " €"), label: accounts ? `Saldo total · ${accounts} ${accounts === 1 ? "cuenta" : "cuentas"}` : "Crea tu primera cuenta",
      extra: accounts ? spark(balanceHistory(state, today.slice(0, 7), 6).map(x => x.value)) : "" })}
    ${tile({ href: "#habitos", go: "pasos", color: "var(--fin)", ico: icon.bolt, tag: stepsHabit ? `${Math.round(steps / goal * 100)}%` : "",
      value: stepsHabit ? int(steps) : "—", label: stepsHabit ? `pasos de ${int(goal)}` : "pasos (sin datos de Salud)",
      extra: stepsHabit ? bar(steps / goal * 100, "var(--fin)") : "" })}
    ${tile({ href: "#habitos", go: "habitos", color: "var(--hab)", ico: icon.hab,
      value: habits.length ? `${done} de ${habits.length}` : "—", label: habits.length ? "hábitos de hoy" : "sin hábitos hoy",
      extra: habits.length ? bar(done / habits.length * 100, "var(--hab)") : "" })}
    ${tile({ href: "#habitos", go: "cuerpo", color: "var(--agenda)", ico: icon.clock,
      tag: d7 != null && Math.abs(d7) >= 0.05 ? `${d7 > 0 ? "+" : "−"}${num1(Math.abs(d7))} kg` : "",
      value: w.last ? `${num1(w.last.avg)} kg` : "—", label: w.last ? "peso · media de 7 días" : "apunta tu peso",
      extra: spark(w.points.map(p => p.avg)) })}
  </div>`;
}

function todayCard(state) {
  const { pending, done, total } = todayItems(state);
  const now = new Date();
  const dateBlock = `<div class="today-date"><b class="num">${now.getDate()}</b><span>${new Intl.DateTimeFormat("es-ES", { weekday: "long" }).format(now)} · ${monthName(now)}</span></div>${isDesk() ? weekStrip() : ""}`;
  const header = `<h2 class="card-h"><span class="h-dot" style="--c:var(--agenda)"></span>Hoy<span class="spacer"></span>${total ? `<span class="count num">${done.length}/${total}</span>` : ""}<a href="#agenda">Agenda</a></h2>`;
  if (!total) return `<section class="card today">${header}${dateBlock}<div class="empty">Nada pendiente para hoy.<br>Pulsa <b>+</b> para añadir una tarea o un evento.</div></section>`;

  const row = it => {
    if (it.kind === "event") return `
      <div class="item" style="--bar:var(--fut)"><span class="tick event">${icon.clock}</span>
        <div class="t">${esc(it.title)}<small>Evento${it.place ? ` · ${esc(it.place)}` : ""}</small></div>
        <span class="tag num" style="--c:var(--hab)">${it.time}</span></div>`;
    const [pl, pc] = PRI[it.priority] || PRI.media;
    return `
      <button class="item tap${it.done ? " is-done" : ""}" type="button" data-task="${it.id}" aria-pressed="${!!it.done}" style="--bar:${it.done ? "var(--dim)" : it.overdue ? "var(--danger)" : pc}">
        <span class="tick" style="--c:${pc}">${icon.check}</span>
        <span class="t">${esc(it.title)}<small>${it.overdue ? `<span style="color:var(--danger)">Atrasada</span>` : "Tarea"}${it.time ? ` · antes de las ${it.time}` : ""}</small></span>
        ${it.done ? "" : `<span class="tag" style="--c:${pc}">${pl}</span>`}
      </button>`;
  };
  return `<section class="card today">${header}${dateBlock}<div class="list">${pending.map(row).join("")}${done.map(row).join("")}</div></section>`;
}

function habitsCard(state) {
  const list = habitsToday(state);
  const doneN = list.filter(h => h.done).length;
  const header = `<h2 class="card-h"><span class="h-dot" style="--c:var(--hab)"></span>Hábitos de hoy<span class="spacer"></span>${list.length ? `<span class="count num">${doneN}/${list.length}</span>` : ""}<a href="#habitos">Hábitos</a></h2>`;
  if (!state.habits.habits.length) return `<section class="card">${header}<div class="empty">Aún no tienes hábitos.<br>Los crearás en la sección <b>Hábitos</b>.</div></section>`;
  if (!list.length) return `<section class="card">${header}<div class="empty">Hoy no te toca ningún hábito. Día libre.</div></section>`;

  return `<section class="card">${header}<div class="list">${list.map(h => `
    <button class="item tap${h.done ? " is-done" : ""}" type="button" data-habit="${h.id}"${h.auto ? ` data-auto="${h.auto}"` : ""} aria-pressed="${h.done}">
      ${ring(h.pct, "#e88fb4", { size: 34, stroke: 4 })}
      <span class="t">${esc(h.name)}<small class="num">${num1(h.value)} / ${num1(h.target)} ${esc(h.unit)}${h.weekly ? ` · ${h.weekly.done}/${h.weekly.goal} esta semana` : ""}</small></span>
      <span class="tick" style="--c:var(--hab)">${icon.check}</span>
    </button>`).join("")}</div></section>`;
}

function moneyCard(state, onlyList = false) {
  const m = money(state);
  const header = `<h2 class="card-h"><span class="h-dot" style="--c:var(--fin)"></span>Dinero<span class="spacer"></span><a href="#finanzas">Ver</a></h2>`;
  if (!m.hasAccounts) return `<section class="card">${header}<div class="money-big num">${eur(0)}</div><div class="empty">Crea tus cuentas en <b>Finanzas</b> para ver aquí el saldo y tus últimos movimientos.</div></section>`;
  const fin = state.finance;
  const accName = id => fin.accounts.find(a => a.id === id)?.name || "Cuenta borrada";
  // últimos movimientos (de una transferencia solo se muestra la salida)
  const last = fin.transactions.filter(t => !(t.transferId && t.amount > 0))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))).slice(0, 5);
  const next = m.upcoming[0];
  return `<section class="card">
    ${onlyList ? `<h2 class="card-h">Últimos movimientos<span class="spacer"></span><a href="#finanzas">Ver</a></h2>` : `${header}
    <div class="money-big num">${eur(m.total)}</div>
    <div class="money-sub">Saldo total de tus ${fin.accounts.length} ${fin.accounts.length === 1 ? "cuenta" : "cuentas"}</div>
    <div class="split">
      <div><small>Ingresado en ${monthName()}</small><b class="num pos">+${eur(m.income)}</b></div>
      <div><small>Gastado en ${monthName()}</small><b class="num neg">${eur(m.expense)}</b></div>
    </div>
`}
    ${onlyList ? "" : `<h3 class="card-h" style="margin-top:14px">Últimos movimientos</h3>`}
    ${last.length ? `<div class="list tight">${last.map(t => t.transferId ? `
      <button class="item tap" type="button" data-tx="${t.id}">
        <span class="cat-ico" style="--c:var(--cyan)">⇄</span>
        <span class="t">${esc(t.note || "Transferencia")}<small>${shortDate(t.date)} · ${esc(accName(t.accountId))} → ${esc(accName(fin.transactions.find(x => x.transferId === t.transferId && x.amount > 0)?.accountId))}</small></span>
        <b class="num">${eur(-t.amount)}</b></button>` : `
      <button class="item tap" type="button" data-tx="${t.id}">
        <span class="cat-ico" style="--c:${catColor(state, t.categoryId)}"></span>
        <span class="t">${esc(t.note || catLabel(state, t.categoryId))}<small>${shortDate(t.date)} · ${esc(catLabel(state, t.categoryId).split(" › ").pop())} · ${esc(accName(t.accountId))}</small></span>
        <b class="num ${t.amount > 0 ? "pos" : ""}">${t.amount > 0 ? "+" : ""}${eur(t.amount)}</b></button>`).join("")}</div>`
      : `<div class="empty">Aún no hay movimientos. Pulsa <b>+</b> para apuntar un gasto o un ingreso.</div>`}
    ${next ? `<p class="hint" style="margin-top:8px">Próximo cargo fijo: <b>${esc(next.name)}</b> · ${shortDate(next.nextDate)} · ${eur(next.amount)}</p>` : ""}
  </section>`;
}

function weekCard(state) {
  const w = week(state);
  const header = `<h2 class="card-h"><span class="h-dot" style="--c:var(--fut)"></span>Tu semana<span class="spacer"></span><a class="btn small" href="#semana">Semanas</a></h2>`;
  if (!w.hasData) return `<section class="card">${header}<div class="empty">Aquí verás tus horas de deporte (gimnasio y fútbol) y tu sueño, de lunes a domingo.</div></section>`;
  return `<section class="card">${header}
    <div class="week-stats">
      <div><b class="num" style="color:var(--fut)">${num1(w.totalHours)} h</b><small>de deporte</small></div>
      <div><b class="num" style="color:var(--cyan)">${w.avgSleep != null ? num1(w.avgSleep) + " h" : "—"}</b><small>sueño medio</small></div>
      <div><b class="num" style="color:var(--hab)">${w.workouts}</b><small>entrenos</small></div>
    </div>
    ${weekChart({ bars: w.hours, line: w.sleep, labels: w.labels, today: w.todayIdx, ...(isDesk() ? { w: 400, h: 110 } : {}) })}
    <div class="legend"><span style="--c:var(--fut)">Horas de deporte</span><span style="--c:var(--cyan)">Horas de sueño</span></div>
  </section>`;
}

// ---------- Interacción: marcar tareas y hábitos desde el resumen
export function mount(root, _state, signal) {
  root.addEventListener("click", e => {
    if (e.target.closest("[data-act=quick]")) { openQuickAdd(); return; }
    const go = e.target.closest("[data-go]");
    if (go) { showHabTab(go.dataset.go); return; }          // el enlace navega solo
    const tx = e.target.closest("[data-tx]");
    if (tx) { openTxForm({ id: tx.dataset.tx }); return; }
    const da = e.target.closest("[data-act=view-entry], [data-act=write-today]");
    if (da) { if (da.dataset.act === "write-today") openEntryForm(iso()); else viewEntry(da.dataset.date); return; }
    const mc = e.target.closest("[data-act=monthly-close]");
    if (mc) { closeMonthly(mc.dataset.ym); toast("Lo tienes cuando quieras en «Semanas y meses»"); return; }
    if (e.target.closest("[data-act=open-months]")) { showMonths(); return; }   // el enlace navega solo
    const wc = e.target.closest("[data-act=weekly-close]");
    if (wc) { closeWeekly(wc.dataset.ws); toast("Lo tienes cuando quieras en «Semanas y meses»"); return; }
    const t = e.target.closest("[data-task]");
    if (t) {
      let r = null;
      update(s => { r = toggleTask(s, t.dataset.task); });
      if (r?.next) toast(`Hecha · la siguiente es el ${parseISO(r.next).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`);
      return;
    }
    const h = e.target.closest("[data-habit]");
    if (h?.dataset.auto) { const a = h.dataset.auto; toast(a === "routine" ? "Se marca solo al terminar la rutina en Hábitos → Rutina" : ["steps", "kcal", "protein"].includes(a) ? `Se marca solo con ${AUTO_LABEL[a]} al llegar al objetivo` : `Se marca solo al apuntar ${AUTO_LABEL[a]}`); return; }
    if (h) {
      update(s => {
        const habit = s.habits.habits.find(x => x.id === h.dataset.habit);
        if (!habit || habit.auto) return;
        const today = iso();
        const value = habitValue(s, habit, today);
        setHabitValue(s, habit.id, today, value >= (habit.target || 1) ? 0 : habit.target || 1);
      });
    }
  }, { signal });
}
