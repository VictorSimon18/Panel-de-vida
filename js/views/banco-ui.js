// Importar movimientos del banco: elegir archivo, vista previa y confirmación.

import { getState, update } from "../state.js";
import { openSheet, closeSheet, toast, esc, money } from "../ui.js";
import { icon } from "../icons.js";
import { parseISO } from "../stats.js";
import { accountBalance, catLabel } from "../finance.js";
import { readTables } from "../bankfile.js";
import { parseBank, analyzeBank, suggestCategory, applyBank } from "../bank.js";
import { categoryOptions, accountOptions } from "./finanzas-forms.js";

/** Botón para elegir el archivo; lo escucha mountBankImport() */
export const bankButton = () => `
  <label class="btn" for="bank-file">${icon.upload} Importar del banco</label>
  <input class="sr-only" type="file" id="bank-file" accept=".xlsx,.xls,.csv,.txt">`;

export function mountBankImport(root, signal) {
  root.querySelector("#bank-file")?.addEventListener("change", async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try { openPreview(parseBank(await readTables(file))); }
    catch (err) { toast(err.message || "No se pudo leer el archivo", { error: true, ms: 6000 }); }
  }, { signal });
}

const shortDate = d => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(parseISO(d));
const signed = n => n > 0 ? `+${money(n)}` : money(n);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function defaultAccount(state) {
  const accs = state.finance.accounts;
  return (accs.find(a => a.id === state.settings.bankAccountId) || accs.find(a => /ibercaja/i.test(a.name)) || accs.find(a => a.type === "banco") || accs[0]).id;
}

function openPreview({ rows, unread, finalBalance }) {
  let accountId = defaultAccount(getState());
  let found = [], choice = new Map();
  const lastDate = rows.reduce((d, r) => r.date > d ? r.date : d, rows[0].date);
  const firstDate = rows.reduce((d, r) => r.date < d ? r.date : d, rows[0].date);

  // Al cambiar de cuenta se vuelve a comparar todo
  function analyze() {
    const s = getState();
    found = analyzeBank(s, rows, accountId).sort((a, b) => b.row.date.localeCompare(a.row.date));
    choice = new Map(found.filter(x => x.status !== "done").map(x => [x.row.ref, { on: x.status === "new", target: x.recurring?.categoryId || suggestCategory(s, x.row, accountId) }]));
  }
  const picked = () => found.filter(x => choice.get(x.row.ref)?.on);

  const rowHtml = x => {
    const s = getState(), c = choice.get(x.row.ref);
    const others = s.finance.accounts.filter(a => a.id !== accountId);
    const other = x.tx && s.finance.accounts.find(a => a.id === x.tx.accountId)?.name;
    const why = x.status === "maybe" ? `Se parece a «${esc(x.tx.note || catLabel(s, x.tx.categoryId))}», ${signed(x.tx.amount)}, ${shortDate(x.tx.date)}, en ${esc(other || "otra cuenta")}`
      : x.recurring ? `Es tu fijo «${esc(x.recurring.name)}»` : "";
    return `<div class="bank-row${c.on ? "" : " is-off"}" data-ref="${x.row.ref}">
      <label class="bank-main"><input type="checkbox"${c.on ? " checked" : ""}>
        <span class="t">${esc(x.row.note)}<small>${shortDate(x.row.date)}${why ? ` · ${why}` : ""}</small></span>
        <b class="num ${x.row.amount > 0 ? "pos" : ""}">${signed(x.row.amount)}</b></label>
      ${x.recurring ? "" : `<select class="input" aria-label="Categoría de ${esc(x.row.note)}">${categoryOptions(s, x.row.amount < 0 ? "expense" : "income", c.target)}
        ${others.length ? `<optgroup label="Transferencias">${others.map(a => `<option value="acc:${a.id}"${c.target === `acc:${a.id}` ? " selected" : ""}>⇄ ${x.row.amount < 0 ? "A" : "Desde"} ${esc(a.name)}</option>`).join("")}</optgroup>` : ""}</select>`}
    </div>`;
  };

  // Saldo que quedará en la app el día del último movimiento, frente al del banco
  const balanceGap = () => {
    if (finalBalance == null) return null;
    const after = accountBalance(getState(), accountId, lastDate) + picked().reduce((t, x) => t + x.row.amount, 0);
    return { after, diff: Math.round((finalBalance - after) * 100) / 100 };
  };

  function body() {
    const s = getState();
    const by = st => found.filter(x => x.status === st);
    const fresh = by("new"), maybe = by("maybe"), done = by("done");
    return `
      <h2>Importar del banco</h2>
      <p>${plural(rows.length, "movimiento", "movimientos")} del ${shortDate(firstDate)} al ${shortDate(lastDate)}. No se guarda nada hasta que pulses Importar.</p>
      ${unread ? `<p class="bank-warn">${plural(unread, "fila no se ha podido leer", "filas no se han podido leer")} y no se importará${unread === 1 ? "" : "n"}.</p>` : ""}
      ${s.finance.accounts.length > 1 ? `<div class="field"><label for="bank-acc">Cuenta</label><select class="input" id="bank-acc">${accountOptions(s, accountId)}</select></div>` : ""}
      <h3 class="bank-h">Nuevos <span class="num">${fresh.length}</span></h3>
      ${fresh.length ? fresh.map(rowHtml).join("") : `<div class="empty">No falta nada por apuntar.</div>`}
      ${maybe.length ? `<h3 class="bank-h">Puede que ya estén <span class="num">${maybe.length}</span></h3><p class="hint">Márcalos solo si no los tenías apuntados.</p>${maybe.map(rowHtml).join("")}` : ""}
      ${done.length ? `<details class="bank-done"><summary>Ya apuntados <span class="num">${done.length}</span></summary>${done.map(x => `
        <div class="kv"><span>${esc(x.tx.note || x.row.note)}<small> · ${shortDate(x.row.date)}</small></span><span class="num">${signed(x.row.amount)}</span></div>`).join("")}</details>` : ""}
      <div id="bank-balance"></div>
      <div class="btn-row bank-actions">
        <button class="btn" type="button" data-close>Cancelar</button>
        <button class="btn primary" type="button" id="bank-ok"></button>
      </div>`;
  }

  function paintTotals() {
    const n = picked().length, gap = balanceGap();
    const adjust = !!sheet.querySelector("#bank-adjust")?.checked;
    const ok = sheet.querySelector("#bank-ok");
    ok.textContent = n ? `Importar ${n}` : "Guardar";
    ok.disabled = !n && !found.some(x => x.status === "done" && !x.tx.bankRef) && !(gap?.diff);
    sheet.querySelector("#bank-balance").innerHTML = !gap ? "" : gap.diff === 0
      ? `<p class="hint">Con esto, el saldo cuadra con el del banco: <b class="num">${money(finalBalance)}</b>.</p>`
      : `<div class="kv"><span>Saldo según el banco</span><b class="num">${money(finalBalance)}</b></div>
         <div class="kv"><span>Saldo que quedará en la app</span><b class="num">${money(gap.after)}</b></div>
         <label class="switch-row"><input type="checkbox" id="bank-adjust"${adjust ? " checked" : ""}><span>Corregir el saldo inicial de la cuenta (${signed(gap.diff)}) para que cuadre</span></label>`;
  }

  function paint() {
    sheet.innerHTML = `<div class="grabber"></div>${body()}`;
    paintTotals();
  }

  analyze();
  const sheet = openSheet("");
  sheet.classList.add("bank-sheet");
  paint();

  sheet.addEventListener("change", e => {
    if (e.target.id === "bank-acc") { accountId = e.target.value; analyze(); paint(); return; }
    const row = e.target.closest(".bank-row");
    if (!row) return;
    const c = choice.get(row.dataset.ref);
    if (e.target.type === "checkbox") { c.on = e.target.checked; row.classList.toggle("is-off", !c.on); paintTotals(); }
    else c.target = e.target.value;
  });

  sheet.addEventListener("click", e => {
    if (!e.target.closest("#bank-ok")) return;
    const diff = sheet.querySelector("#bank-adjust")?.checked ? balanceGap().diff : 0;
    const items = picked().map(x => ({ row: x.row, recurring: x.recurring, target: choice.get(x.row.ref).target }));
    let added = 0;
    update(s => {
      added = applyBank(s, { accountId, items, matched: found.filter(x => x.status === "done") });
      if (diff) {
        const a = s.finance.accounts.find(x => x.id === accountId);
        a.initial = Math.round(((a.initial || 0) + diff) * 100) / 100;
      }
    });
    closeSheet();
    toast(added ? `${plural(added, "movimiento importado", "movimientos importados")}` : "Guardado: no había movimientos nuevos", { ms: 4000 });
  });
}
