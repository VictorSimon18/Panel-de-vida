// Piezas de la vista de ordenador (cabecera, cifras). En el móvil las pantallas usan su propio marcado.

export const DESK = matchMedia("(min-width: 1024px)");
export const isDesk = () => DESK.matches;

/** Título, una línea de contexto y los botones arriba a la derecha */
export const deskHeader = (title, sub, actions = "") => `
  <header class="d-head">
    <div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>
    <div class="d-acts">${actions}</div>
  </header>`;

export function spark(values) {
  if (values.length < 2) return "";
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1) * 100).toFixed(1)},${(20 - (v - lo) / span * 18).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Casilla de cifra. Con href es un enlace; sin él, solo informa. */
export const tile = ({ cls = "", href = "", go = "", color, ico, tag = "", value, label, extra = "" }) => {
  const el = href ? "a" : "div";
  return `
  <${el} class="tile ${cls}"${href ? ` href="${href}"` : ""}${go ? ` data-go="${go}"` : ""} style="${color ? `--c:${color}` : ""}">
    <span class="tile-ic">${ico}</span>${tag ? `<span class="tile-tag num">${tag}</span>` : ""}
    <b class="num">${value}</b><small>${label}</small>${extra}
  </${el}>`;
};

export const bar = (pct, color) => `<span class="hb-track" style="--c:${color}"><i style="width:${Math.min(100, pct)}%"></i></span>`;
