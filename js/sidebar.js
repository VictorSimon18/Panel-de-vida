// Menú lateral para pantallas anchas (ordenador). En el móvil se oculta y se usa la barra inferior.

import { AREAS, ACHIEVEMENTS, levelFromXp, titleFor } from "./game.js";
import { esc, avatar } from "./ui.js";
import { icon } from "./icons.js";
import { openQuickAdd } from "./quickadd.js";
import { streak } from "./stats.js";

// Atajos 1-5 en el mismo orden que el menú
export const SHORTCUT_ROUTES = ["resumen", "finanzas", "futbol", "habitos", "agenda"];

export function renderSidebar(state, route) {
  const el = document.getElementById("sidebar");
  const lv = levelFromXp(state.game.xp);
  const link = (r, ico, label, extra = "", key = null) => `
    <a class="nav" href="#${r}"${route === r ? ' aria-current="page"' : ""}>
      ${ico}<span class="nav-label">${label}</span>${extra}${key ? `<kbd>${key}</kbd>` : ""}
    </a>`;
  const nLv = xp => `<span class="nav-lv">Nv. ${levelFromXp(xp || 0).level}</span>`;
  const days = streak(state);
  el.innerHTML = `
    <a class="brand" href="#resumen">
      <span class="logo" aria-hidden="true">PV</span>
      <span class="brand-t"><b>Panel de Vida</b><small>Nivel ${lv.level} · ${titleFor(lv.level)}</small></span>
    </a>
    <button class="side-new" type="button" id="side-new"><span class="orb" aria-hidden="true"></span>Apuntar algo… <kbd>N</kbd></button>
    <nav class="side-nav">
      <div class="nav-sec">Principal</div>
      ${link("resumen", icon.home, "Resumen", "", "1")}
      ${link("semana", icon.clock, "Semanas y meses")}
      <div class="nav-sec">Áreas</div>
      ${Object.values(AREAS).map((a, i) => link(a.route, icon[a.key], a.short, nLv(state.game.areaXp[a.key]), String(i + 2))).join("")}
      <div class="nav-sec">Tu espacio</div>
      ${link("diario", icon.book, "Diario")}
      ${link("logros", icon.trophy, "Logros", `<span class="nav-lv">${(state.game.achievements || []).length}/${ACHIEVEMENTS.length}</span>`)}
    </nav>
    <div class="side-bottom">
      ${link("ajustes", icon.gear, "Ajustes")}
      <a class="side-me" href="#ajustes">
        <span class="logo" aria-hidden="true">${avatar(state)}</span>
        <span class="brand-t"><b>${esc(state.profile.alias)}</b><small>${days} ${days === 1 ? "día" : "días"} de racha</small></span>
      </a>
      <div class="side-status" id="side-status"></div>
    </div>`;
  el.querySelector("#side-new").onclick = openQuickAdd;
}
