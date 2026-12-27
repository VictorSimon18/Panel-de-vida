// Hábitos y deporte: hábitos con rachas, gimnasio, fútbol, cuerpo y bienestar.

import { areaHeader } from "./area.js";
import { isDesk, tile, bar } from "../desk.js";
import { STEPS_HABIT_ID } from "../inbox.js";
import { esc, openSheet, toast } from "../ui.js";
import { icon } from "../icons.js";
import { iso, addDays, parseISO } from "../stats.js";
import { heatmap, stackChart, ring, mountFitCharts } from "../charts.js";
import { registerQuickAction } from "../quickadd.js";
import { update, getState } from "../state.js";
import { freqText, habitValue, setHabitValue, streaks, dayLevel, heatDays, habitsToday, isScheduled, isDone, AUTO_LABEL } from "../habits.js";
import { records, sportSummary, wellbeingDays, workoutVolume, avg, kg, MOODS, MOOD_COLOR, QUALITY } from "../sport.js";
import { openHabitForm, openHabitDetail, openDayLog } from "./habitos-forms.js";
import { nutricionTab, openNutritionGoals, openNutritionDay } from "./nutricion.js";
import { weightTrendBlock, nutriWeightCard } from "./tendencia.js";
import { pasosTab, openStepsGoal } from "./pasos.js";
import { rutinaTab, openRoutineEditor, startRoutine, undoRoutineUp } from "./rutina.js";
import { openWorkoutForm, openRoutineForm, openBodyForm, openWellbeingForm, openRecordDetail } from "./deporte-forms.js";

const ui = { tab: "habitos", archived: false, gymView: "entrenos", gymMonths: 3, recQuery: "" };
const TABS = { habitos: "Hábitos", rutina: "Rutina", gym: "Gimnasio", cuerpo: "Cuerpo", nutricion: "Nutrición", pasos: "Pasos", bienestar: "Bienestar" };
const FIT = ["rutina", "gym", "cuerpo", "nutricion", "pasos"];   // en el ordenador caben enteras en la ventana
const num = n => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, useGrouping: "always" }).format(n);
const shortDate = s => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(parseISO(s)).replace(".", "");
const dayName = s => { const t = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short" }).format(parseISO(s)).replace(/\./g, ""); return t[0].toUpperCase() + t.slice(1); };

// Botón "+": registro del día; y gimnasio/fútbol desde "Entreno o tiempo"
registerQuickAction("habit", () => openDayLog());

/** Abrir Hábitos en una pestaña concreta (lo usa el mosaico del Resumen) */
export const showHabTab = tab => { ui.tab = tab; };

export function render(state) {
  const today = iso();
  const ht = habitsToday(state);
  const doneN = ht.filter(h => h.done).length;
  const sp = sportSummary(state);
  const sl = state.habits.sleep.find(x => x.date === today);
  const md = state.habits.mood.find(x => x.date === today);

  if (isDesk()) {
    const st = state.habits.habits.find(h => h.id === STEPS_HABIT_ID && !h.archived);
    const steps = st ? habitValue(state, st, today) : 0;
    const goal = st?.target || 10000;
    const left = ht.length - doneN;
    return `
    ${areaHeader(state, "hab", { sub: !ht.length ? "Hoy no toca ningún hábito" : left ? `${left} ${left === 1 ? "hábito pendiente" : "hábitos pendientes"} hoy` : "Todo hecho hoy",
      actions: `<button class="btn primary" type="button" data-act="daylog">Registro de hoy</button>` })}
    <div class="tiles">
      ${tile({ cls: "wine", ico: icon.hab, value: ht.length ? `${doneN} de ${ht.length}` : "—", label: "hábitos de hoy", extra: bar(ht.length ? doneN / ht.length * 100 : 0, "#fff") })}
      ${tile({ color: "var(--hab)", ico: icon.dumbbell, tag: `${sp.weekFutbol} de fútbol`, value: sp.weekGym, label: "gimnasio esta semana" })}
      ${tile({ color: "var(--fin)", ico: icon.bolt, tag: st ? `${Math.round(steps / goal * 100)}%` : "", value: st ? new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format(steps) : "—", label: st ? "pasos hoy" : "pasos (sin datos)",
        extra: st ? bar(steps / goal * 100, "var(--fin)") : "" })}
      ${tile({ color: "var(--cyan)", ico: icon.clock, tag: md ? MOODS[md.value] : "", value: sl ? `${num(sl.hours)} h` : "—", label: "sueño" })}
    </div>
    <div class="chips" role="tablist">${Object.entries(TABS).map(([k, l]) =>
      `<button type="button" role="tab" class="chip" data-act="tab" data-tab="${k}" aria-selected="${ui.tab === k}">${l}</button>`).join("")}</div>
    <div class="d-content${FIT.includes(ui.tab) ? ` d-fit d-${ui.tab}` : ""}">${({ habitos: habitosTab, rutina: rutinaTab, gym: gymTab, cuerpo: cuerpoTab, nutricion: nutricionTab, pasos: pasosTab, bienestar: bienestarTab })[ui.tab](state)}</div>`;
  }
  return `
    ${areaHeader(state, "hab")}

    <div class="duo"><div class="duo-a">
    <section class="card wine">
      <h2 class="card-h"><span class="h-dot" style="--c:var(--hab)"></span>Hoy<span class="spacer"></span></h2>
      <h2 class="wine-h">${!ht.length ? "Tu <em>día</em>" : doneN === ht.length ? "Todo <em>hecho</em>" : ht.length - doneN === 1 ? "Te queda 1 <em>hábito</em>" : `Te quedan ${ht.length - doneN} <em>hábitos</em>`}</h2>
      <div class="today-hab">
        ${ring(ht.length ? doneN / ht.length * 100 : 0, "#ffffff", { size: 64, stroke: 6, label: `${doneN}/${ht.length}` })}
        <div class="today-stats">
          <div><b class="num">${sp.weekGym}</b><small>gimnasio esta semana</small></div>
          <div><b class="num">${sp.weekFutbol}</b><small>fútbol esta semana</small></div>
          <div><b class="num">${sl ? num(sl.hours) + " h" : "—"}</b><small>sueño</small></div>
          <div><b class="num" style="${md ? `color:${MOOD_COLOR[md.value]}` : ""}">${md ? MOODS[md.value] : "—"}</b><small>ánimo</small></div>
        </div>
      </div>
      <button class="btn primary" type="button" data-act="daylog" style="width:100%;margin-top:12px">Registro de hoy</button>
    </section>

    </div><div class="duo-b">

    <div class="chips" role="tablist">${Object.entries(TABS).map(([k, l]) =>
      `<button type="button" role="tab" class="chip" data-act="tab" data-tab="${k}" aria-selected="${ui.tab === k}">${l}</button>`).join("")}</div>

    ${({ habitos: habitosTab, rutina: rutinaTab, gym: gymTab, cuerpo: cuerpoTab, nutricion: nutricionTab, pasos: pasosTab, bienestar: bienestarTab })[ui.tab](state)}
    </div></div>`;
}

// ---------- Hábitos
function habitosTab(state) {
  const today = iso();
  const all = state.habits.habits;
  const list = all.filter(h => !!h.archived === ui.archived);
  const archivedN = all.filter(h => h.archived).length;
  const last7 = Array.from({ length: 7 }, (_, i) => iso(addDays(parseISO(today), i - 6)));

  const row = h => {
    const v = habitValue(state, h, today), st = streaks(state, h);
    const done = v >= (h.target || 1);
    return `<div class="habit${done ? " is-done" : ""}">
      <button class="habit-main" type="button" data-act="habit-detail" data-id="${h.id}">
        <span class="habit-top"><b>${esc(h.name)}</b>${st.current ? `<span class="flame num">${icon.flame}${st.current}</span>` : ""}</span>
        <small>${freqText(h)}${h.auto === "steps" ? ` · ${num(v)}/${num(h.target)} ${esc(h.unit)} · auto` : h.auto ? ` · auto (${AUTO_LABEL[h.auto]})` : ` · ${num(v)}/${num(h.target)} ${esc(h.unit)}`}</small>
        <span class="dots">${last7.map(d => {
          const sch = isScheduled(h, d) || h.frequency?.type === "weekly";
          return `<i class="${isDone(state, h, d) ? "on" : sch ? "" : "off"}${d === today ? " today" : ""}" title="${d}"></i>`;
        }).join("")}</span>
      </button>
      ${h.auto ? `<span class="tag" style="--c:var(--hab)">Auto</span>` :
        `<div class="stepper"><button class="btn small" type="button" data-act="hstep" data-id="${h.id}" data-n="-1" aria-label="Restar a ${esc(h.name)}">−</button><button class="btn small primary" type="button" data-act="hstep" data-id="${h.id}" data-n="1" aria-label="Sumar a ${esc(h.name)}">+</button></div>`}
    </div>`;
  };

  const days = heatDays(17, today).map(date => ({ date, level: dayLevel(state, date) }));
  return `
    ${all.length ? `<section class="card">
      <h2 class="card-h">Constancia · últimas 17 semanas</h2>
      ${heatmap(days, { color: "#e88fb4", today })}
      <div class="legend"><span style="--c:rgba(255,61,154,.3)">Algún hábito</span><span style="--c:var(--hab)">Todos los del día</span></div>
    </section>` : ""}
    <section class="card">
      <div class="btn-row"><button class="btn primary" type="button" data-act="new-habit">${icon.plus} Nuevo hábito</button></div>
      ${list.length ? `<div class="habits">${list.map(row).join("")}</div>` : `<div class="empty">${ui.archived ? "No hay hábitos archivados." : "Crea tu primer hábito: beber agua, leer, meditar…<br>Puedes fijar una cantidad y cada cuánto te toca."}</div>`}
      ${archivedN || ui.archived ? `<button class="btn small link-btn" type="button" data-act="toggle-arch">${ui.archived ? "Ver activos" : `Ver archivados (${archivedN})`}</button>` : ""}
    </section>`;
}

// ---------- Gimnasio
function gymTab(state) {
  const routines = state.habits.routines;
  const hevy = state.settings.gymSource === "hevy";
  const all = state.habits.workouts.filter(w => w.type === "gym").sort((a, b) => b.date.localeCompare(a.date));
  const recs = records(state);   // ya vienen ordenados por los más recientes
  if (isDesk()) return gymDesk(state, all, recs, hevy);
  return `
    ${hevy ? "" : `<section class="card">
      <h2 class="card-h">Entrenar</h2>
      <div class="routine-picks">
        ${routines.map(r => `<button class="quick" type="button" data-act="start-routine" data-id="${r.id}" style="--c:var(--hab)">${icon.dumbbell}<b>${esc(r.name)}</b><small>${r.exercises.length} ejercicios</small></button>`).join("")}
        <button class="quick" type="button" data-act="start-free" style="--c:var(--cyan)">${icon.plus}<b>Entreno libre</b><small>Sin rutina</small></button>
      </div>
    </section>`}
    <div class="gym-switch" role="tablist">
      <button type="button" role="tab" data-act="gym-view" data-v="entrenos" aria-selected="${ui.gymView === "entrenos"}"><b>Últimos entrenos</b><small class="num">${all.length} ${all.length === 1 ? "entreno" : "entrenos"}</small></button>
      <button type="button" role="tab" data-act="gym-view" data-v="records" aria-selected="${ui.gymView === "records"}"><b>Récords</b><small class="num">${recs.length} ${recs.length === 1 ? "ejercicio" : "ejercicios"}</small></button>
    </div>
    ${ui.gymView === "records" ? recordsZone(recs) : entrenosZone(state, all, hevy)}
    ${hevy || ui.gymView === "records" ? "" : `<section class="card">
      <h2 class="card-h">Rutinas<span class="spacer"></span><button class="btn small" type="button" data-act="new-routine">+ Nueva</button></h2>
      ${routineList(routines)}
    </section>`}`;
}

const routineList = routines => routines.length ? `<div class="list">${routines.map(r => `
        <button class="item tap" type="button" data-act="edit-routine" data-id="${r.id}">
          <span class="t">${esc(r.name)}<small>${r.exercises.map(e => esc(e.name)).join(" · ")}</small></span>
          ${icon.chevron}
        </button>`).join("")}</div>` : `<div class="empty">Crea rutinas (Torso, Pierna…) con sus ejercicios, series y repeticiones.</div>`;

// Ordenador: a la izquierda los entrenos del mes y a la derecha los últimos récords; lo demás, en ventanas
function gymDesk(state, all, recs, hevy) {
  const routines = state.habits.routines;
  const bar = hevy ? "" : `<div class="gym-bar">
    ${routines.map(r => `<button class="btn small" type="button" data-act="start-routine" data-id="${r.id}">${icon.dumbbell} ${esc(r.name)}</button>`).join("")}
    <button class="btn small" type="button" data-act="start-free">${icon.plus} Entreno libre</button>
    <span class="spacer"></span><button class="btn small" type="button" data-act="routines">Rutinas</button>
  </div>`;
  if (!all.length) return bar + entrenosZone(state, all, hevy) + recordsZone(recs);
  // si este mes aún no hay ninguno, se ve el último mes con entrenos
  const now = iso().slice(0, 7), month = all.some(w => w.date.startsWith(now)) ? now : all[0].date.slice(0, 7);
  const list = all.filter(w => w.date.startsWith(month)), older = all.filter(w => w.date.slice(0, 7) < month).length;
  return `${bar}<section class="card gym-month">
    <h2 class="card-h">Entrenos de ${monthLabel(month).toLowerCase()}<span class="spacer"></span><small class="muted num">${monthTotals(list)}</small></h2>
    ${month === now ? "" : `<p class="hint">Este mes aún no hay entrenos: estos son los últimos.</p>`}
    <div class="list${list.length > 6 ? " many" : ""}${list.length > 12 ? " dense" : ""}">${list.map(w => workoutRow(state, w)).join("")}</div>
    ${older ? `<button class="btn" type="button" data-act="gym-older">Ver meses anteriores · ${older} ${older === 1 ? "entreno" : "entrenos"}</button>` : ""}
  </section>
  ${!recs.length ? recordsZone(recs) : `<section class="card gym-recs">
    <h2 class="card-h">Últimos récords<span class="spacer"></span><small class="muted">por fecha</small></h2>
    <div class="list" data-fit-list>${byRecordDate(recs).slice(0, 40).map(recordRow).join("")}</div>
    <button class="btn" type="button" data-act="gym-records">Ver todos los récords · ${recs.length} ${recs.length === 1 ? "ejercicio" : "ejercicios"}</button>
  </section>`}`;
}

const byRecordDate = recs => [...recs].sort((a, b) => b.best.date.localeCompare(a.best.date));

/** Las acciones de la vista también valen para las filas que se abren en una ventana */
function openListSheet(html, handlers) {
  const sheet = openSheet(`${html}<button class="btn" type="button" data-close>Cerrar</button>`);
  sheet.addEventListener("click", e => {
    const b = e.target.closest("[data-act]");
    if (b) handlers[b.dataset.act]?.(b);
  });
  return sheet;
}

function openOlderWorkouts() {
  const state = getState();
  const all = state.habits.workouts.filter(w => w.type === "gym").sort((a, b) => b.date.localeCompare(a.date));
  const now = iso().slice(0, 7), month = all.some(w => w.date.startsWith(now)) ? now : all[0]?.date.slice(0, 7);
  openListSheet(`<h2>Meses anteriores</h2>
    <div class="pop-list">${monthGroups(all.filter(w => w.date.slice(0, 7) < month)).map(([m, list]) => monthBlock(state, m, list)).join("")}</div>`,
    { "view-workout": b => viewWorkout(getState(), b.dataset.id), "edit-workout": b => openWorkoutForm({ id: b.dataset.id }) });
}

function openAllRecords() {
  ui.recQuery = "";
  const sheet = openListSheet(`<h2>Todos los récords</h2>
    <div class="pop-recs">${recordsBody(byRecordDate(records(getState())))}</div>`, { record: b => openRecordDetail(b.dataset.name) });
  mountRecordSearch(sheet);
}

const openRoutines = () => openListSheet(`<h2>Rutinas</h2>
    <button class="btn small" type="button" data-act="new-routine">+ Nueva</button>
    <div class="pop-list">${routineList(getState().habits.routines)}</div>`,
  { "new-routine": () => openRoutineForm(), "edit-routine": b => openRoutineForm(b.dataset.id) });

/** Deja a la vista solo las filas que caben enteras en la lista */
function mountFitList(root, signal) {
  const el = root.querySelector("[data-fit-list]");
  if (!el) return;
  const ROW = 44, GAP = 6, MIN_COL = 235;
  const ro = new ResizeObserver(([{ contentRect: r }]) => {
    const cols = Math.max(1, Math.floor((r.width + GAP) / (MIN_COL + GAP))), rows = Math.max(1, Math.floor((r.height + GAP) / (ROW + GAP)));
    el.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    [...el.children].forEach((x, i) => { x.hidden = i >= cols * rows; });
  });
  ro.observe(el);
  signal.addEventListener("abort", () => ro.disconnect());
}

// Entrenos agrupados por mes, de más reciente a más antiguo
function entrenosZone(state, all, hevy) {
  if (!all.length) return `<section class="card"><div class="empty">${hevy ? "Aún no hay entrenos." : "Aún no hay entrenos. Elige una rutina arriba para empezar."}<br>Si usas Hevy, importa tus entrenos en <a href="#ajustes">Ajustes → Hevy</a>.</div></section>`;
  const months = monthGroups(all), shown = months.slice(0, ui.gymMonths), left = months.length - shown.length;
  return `<section class="card">
    ${shown.map(([m, list]) => monthBlock(state, m, list)).join("")}
    ${left > 0 ? `<button class="btn small link-btn" type="button" data-act="gym-more">Ver más (${left} ${left === 1 ? "mes" : "meses"} anteriores)</button>` : ""}
    <p class="hint" style="margin-top:10px">t = toneladas movidas (peso × repeticiones).</p>
  </section>`;
}

/** [["2026-12", entrenos], …] en el mismo orden que la lista */
function monthGroups(list) {
  const months = new Map();
  list.forEach(w => { const m = w.date.slice(0, 7); if (!months.has(m)) months.set(m, []); months.get(m).push(w); });
  return [...months];
}
const monthLabel = ym => { const t = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(parseISO(ym + "-01")); return t[0].toUpperCase() + t.slice(1); };
const monthTotals = list => `${list.length} ${list.length === 1 ? "entreno" : "entrenos"} · ${num(list.reduce((a, w) => a + workoutVolume(w), 0) / 1000)} t`;
const monthBlock = (state, m, list) => `<div class="day-h"><span>${monthLabel(m)}</span><span class="num">${monthTotals(list)}</span></div>
      <div class="list tight">${list.map(w => workoutRow(state, w)).join("")}</div>`;

function workoutRow(state, w) {
  const name = w.title || state.habits.routines.find(r => r.id === w.routineId)?.name || "Entreno libre", exN = (w.exercises || []).length;
  return `
        <button class="item tap" type="button" data-act="${w.source === "hevy" ? "view-workout" : "edit-workout"}" data-id="${w.id}">
          <span class="cat-ico" style="--c:var(--hab)"></span>
          <span class="t">${esc(name)}${w.source === "hevy" ? ` <span class="tag" style="--c:var(--cyan)">Hevy</span>` : ""}<small>${dayName(w.date)}<span class="w-ex"> · ${exN} ${exN === 1 ? "ejercicio" : "ejercicios"}</span>${w.minutes ? ` · ${w.minutes} min` : ""}</small></span>
          <b class="num">${num(workoutVolume(w) / 1000)} t</b>
        </button>`;
}

// Récords con buscador (el filtrado se hace sin repintar, para no perder el teclado)
function recordsZone(recs) {
  if (!recs.length) return `<section class="card"><div class="empty">Aún no hay récords. Aparecerán al apuntar o importar entrenos con peso.</div></section>`;
  return `<section class="card">
    ${recordsBody(recs)}
  </section>`;
}
const recordRow = r => `
      <button class="item tap" type="button" data-act="record" data-name="${esc(r.name)}" data-search="${esc(searchKey(r.name))}">
        <span class="t">${esc(r.name)}<small>${r.best.r} reps · ${shortDate(r.best.date)} · ${r.sessions} ${r.sessions === 1 ? "sesión" : "sesiones"}</small></span>
        <b class="num" style="color:var(--hab)">${kg(r.best.w)}</b>
      </button>`;
const recordsBody = recs => `<div class="search"><span>${icon.search}</span><input class="input" type="search" id="rec-search" placeholder="Buscar ejercicio…" autocomplete="off" value="${esc(ui.recQuery)}" aria-label="Buscar ejercicio"></div>
    <div class="list" id="rec-list">${recs.map(recordRow).join("")}</div>
    <div class="empty" id="rec-none" hidden>Ningún ejercicio coincide con la búsqueda.</div>`;
const searchKey = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Detalle de un entreno importado de Hevy (solo lectura: se edita en Hevy)
function viewWorkout(state, id) {
  const w = state.habits.workouts.find(x => x.id === id);
  if (!w) return;
  const setTxt = st => `${num(st.w)} kg × ${st.r}${st.t === "warmup" ? " (calentamiento)" : st.t === "failure" ? " (al fallo)" : st.t === "dropset" ? " (drop set)" : ""}`;
  openSheet(`
    <h2>${esc(w.title || "Entreno")}</h2>
    <p>${dayName(w.date)}${w.minutes ? ` · ${w.minutes} min` : ""} · ${num(workoutVolume(w) / 1000)} t · importado de Hevy</p>
    <div class="wo-view">${w.exercises.map(ex => `
      <div class="wo-ex"><b>${esc(ex.name)}</b><ol>${ex.sets.map(st => `<li class="num${st.t === "warmup" ? " warm" : ""}">${setTxt(st)}</li>`).join("")}</ol></div>`).join("")}</div>
    <p class="hint">Para cambiarlo, edítalo en Hevy y vuelve a importar.</p>
    <button class="btn primary" type="button" data-close>Cerrar</button>`);
}


// ---------- Cuerpo
function cuerpoTab(state) {
  const desk = isDesk();
  const list = byDateDesc(state);
  const withW = list.filter(b => b.weight != null);
  const last = withW[0], prev = withW[1];
  const delta = last && prev ? last.weight - prev.weight : null;
  const card = `<section class="card">
    <div class="btn-row"><button class="btn primary" type="button" data-act="new-body">${icon.plus} Nueva medición</button></div>
    ${last ? `
      <div class="body-now">
        <div><small>Peso actual</small><b class="num">${kg(last.weight)}</b></div>
        ${delta != null ? `<span class="tag" style="--c:${delta <= 0 ? "var(--fin)" : "var(--agenda)"}">${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${kg(Math.abs(delta))} desde el ${shortDate(prev.date)}</span>` : ""}
      </div>
      ${weightTrendBlock(state)}` : ""}
    ${!list.length ? `<div class="empty">Apunta tu peso (y si quieres, % de grasa y cintura) para ver cómo evoluciona.</div>` : desk ? "" : `<div class="list">${bodyRows(list.slice(0, 12))}</div>`}
  </section>`;
  if (!desk) return `${card}
  ${nutriWeightCard(state)}`;
  return `${card}<div class="d-stack">${nutriWeightCard(state)}${list.length ? `
    <button class="card body-log" type="button" data-act="body-log">
      <span class="t"><b>Peso día a día</b><small>${list.length} ${list.length === 1 ? "medición" : "mediciones"} · última: ${dayName(list[0].date)}</small></span>
      <span class="btn small">Ver todo</span>
    </button>` : ""}</div>`;
}

const byDateDesc = state => [...state.habits.body].sort((a, b) => b.date.localeCompare(a.date));
const bodyRows = list => list.map(b => `
      <button class="item tap" type="button" data-act="edit-body" data-id="${b.id}">
        <span class="t">${dayName(b.date)}<small>${[b.fat != null ? `${num(b.fat)} % grasa` : "", b.waist != null ? `${num(b.waist)} cm cintura` : ""].filter(Boolean).join(" · ") || "Solo peso"}</small></span>
        <b class="num">${b.weight != null ? kg(b.weight) : "—"}</b>
      </button>`).join("");

/** Ventana con todas las mediciones (ordenador); al pulsar una se edita */
function openBodyLog() {
  const sheet = openSheet(`
    <h2>Peso día a día</h2>
    <p class="hint">Pulsa una medición para editarla o borrarla.</p>
    <div class="list body-log-list">${bodyRows(byDateDesc(getState()))}</div>
    <button class="btn" type="button" data-close>Cerrar</button>`);
  sheet.addEventListener("click", e => {
    const row = e.target.closest('[data-act="edit-body"]');
    if (row) openBodyForm(row.dataset.id);
  });
}

// ---------- Bienestar: sueño y ánimo
function bienestarTab(state) {
  const days = wellbeingDays(state, 14);
  const has = days.some(d => d.sleep != null || d.mood != null);
  const aSleep = avg(days.map(d => d.sleep)), aMood = avg(days.map(d => d.mood)), aQ = avg(days.map(d => d.quality));
  const recent = days.slice().reverse().filter(d => d.sleep != null || d.mood != null).slice(0, 7);
  return `<section class="card">
    <div class="btn-row"><button class="btn primary" type="button" data-act="wellbeing">${icon.moon} Apuntar sueño y ánimo</button></div>
    ${has ? `
      <div class="week-stats">
        <div><b class="num" style="color:var(--cyan)">${aSleep != null ? num(aSleep) + " h" : "—"}</b><small>sueño medio</small></div>
        <div><b class="num">${aQ != null ? QUALITY[Math.round(aQ)] : "—"}</b><small>calidad media</small></div>
        <div><b class="num" style="${aMood ? `color:${MOOD_COLOR[Math.round(aMood)]}` : ""}">${aMood != null ? MOODS[Math.round(aMood)] : "—"}</b><small>ánimo medio</small></div>
      </div>
      <h3 class="card-h" style="margin-top:14px">Sueño · últimos 14 días</h3>
      ${stackChart(days.map((d, i) => ({ label: d.label, values: [d.sleep || 0], highlight: i === days.length - 1 })), { colors: ["#7cc4e4"], labelEvery: 2 })}
      <h3 class="card-h" style="margin-top:10px">Ánimo</h3>
      <div class="mood-strip">${days.map(d => `<span title="${d.date}"><i style="${d.mood ? `background:${MOOD_COLOR[d.mood]}` : ""}"></i><small>${d.label}</small></span>`).join("")}</div>
      <div class="list">${recent.map(d => `
        <button class="item tap" type="button" data-act="edit-wb" data-date="${d.date}">
          <span class="t">${dayName(d.date)}<small>${d.sleep != null ? `${num(d.sleep)} h · ${QUALITY[d.quality] || ""}` : "Sin sueño apuntado"}</small></span>
          ${d.mood ? `<span class="tag" style="--c:${MOOD_COLOR[d.mood]}">${MOODS[d.mood]}</span>` : ""}
        </button>`).join("")}</div>`
    : `<div class="empty">Apunta cada día cuánto has dormido y cómo te sientes para ver tus tendencias.</div>`}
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
      case "tab": ui.tab = b.dataset.tab; rerender(); break;
      case "toggle-arch": ui.archived = !ui.archived; rerender(); break;
      case "daylog": openDayLog(); break;
      case "new-habit": openHabitForm(); break;
      case "habit-detail": openHabitDetail(id); break;
      case "hstep": update(s => {
        const h = s.habits.habits.find(x => x.id === id);
        const today = iso();
        setHabitValue(s, h.id, today, Math.max(0, habitValue(s, h, today) + Number(b.dataset.n) * (h.step || h.target || 1)));
      }); break;
      case "start-routine": openWorkoutForm({ routineId: id }); break;
      case "start-free": openWorkoutForm({ routineId: "" }); break;
      case "edit-workout": openWorkoutForm({ id }); break;
      case "view-workout": viewWorkout(_state, id); break;
      case "gym-view": ui.gymView = b.dataset.v; rerender(); break;
      case "nutri-goals": e.preventDefault(); openNutritionGoals(); break;
      case "nutri-edit": openNutritionDay(); break;
      case "steps-goal": openStepsGoal(getState()); break;
      case "rt-start": startRoutine(); break;
      case "rt-edit": openRoutineEditor(); break;
      case "rt-undo": undoRoutineUp(); break;
      case "gym-older": openOlderWorkouts(); break;
      case "gym-records": openAllRecords(); break;
      case "routines": openRoutines(); break;
      case "gym-more": ui.gymMonths += 3; rerender(); break;
      case "gym-source": update(s => { s.settings.gymSource = b.dataset.v; }); break;
      case "new-routine": openRoutineForm(); break;
      case "edit-routine": openRoutineForm(id); break;
      case "record": openRecordDetail(b.dataset.name); break;
      case "new-body": openBodyForm(); break;
      case "body-log": openBodyLog(); break;
      case "edit-body": openBodyForm(id); break;
      case "wellbeing": openWellbeingForm(); break;
      case "edit-wb": openWellbeingForm(b.dataset.date); break;
    }
  }, { signal });

  mountFitCharts(root, signal);
  mountFitList(root, signal);

  // que la pestaña elegida se vea en la fila de pestañas (en el móvil no caben todas)
  const chips = root.querySelector(".chips"), sel = chips?.querySelector('[aria-selected="true"]');
  if (sel && (sel.offsetLeft + sel.offsetWidth > chips.scrollLeft + chips.clientWidth || sel.offsetLeft < chips.scrollLeft)) chips.scrollLeft = sel.offsetLeft - 16;

  mountRecordSearch(root);
}

// Buscador de récords (en la pestaña o en su ventana; el elemento desaparece al repintar)
function mountRecordSearch(root) {
  const search = root.querySelector("#rec-search");
  const filterRecords = () => {
    const q = searchKey(search.value.trim());
    ui.recQuery = search.value;
    let n = 0;
    root.querySelectorAll("#rec-list [data-search]").forEach(el => { const show = !q || el.dataset.search.includes(q); el.hidden = !show; if (show) n++; });
    root.querySelector("#rec-none").hidden = n > 0;
  };
  search?.addEventListener("input", filterRecords);
  if (search?.value) filterRecords();
}
