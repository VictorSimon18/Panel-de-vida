// Lectura de los archivos que exporta un banco, sin salir del dispositivo: Excel (.xlsx), CSV o texto
// y las tablas HTML que algunos bancos guardan con extensión .xls.
// Devuelve una lista de tablas candidatas; cada tabla es una lista de filas y cada fila, una lista de celdas.

import { parseCSV } from "./hevy.js";

export async function readTables(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) throw new Error("El archivo está vacío.");
  const starts = (...sig) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x50, 0x4b)) return readXlsx(bytes);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("Es un Excel antiguo (.xls). Ábrelo en Excel o Numbers, guárdalo como .xlsx o CSV y vuelve a intentarlo.");
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new Error("Es un PDF. Descarga los movimientos en Excel o CSV.");
  const text = decode(bytes);
  if (/<table[\s>]/i.test(text)) return htmlTables(text);
  return [";", "\t", ","].map(sep => parseCSV(text, sep));
}

// Los bancos españoles exportan tanto en UTF-8 como en Windows-1252
function decode(bytes) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("windows-1252").decode(bytes); }
}

function htmlTables(text) {
  const doc = new DOMParser().parseFromString(text, "text/html");
  return [...doc.querySelectorAll("table")].map(t =>
    [...t.rows].map(r => [...r.cells].map(c => c.textContent.trim())));
}

// ---------- Excel: un .xlsx es un ZIP con archivos XML dentro
async function readXlsx(bytes) {
  const files = zipEntries(bytes);
  const xml = async name => {
    const f = files.get(name);
    return f ? new DOMParser().parseFromString(new TextDecoder().decode(await inflate(f)), "application/xml") : null;
  };
  const all = (node, tag) => [...node.getElementsByTagNameNS("*", tag)];
  const textOf = node => all(node, "t").filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join("");

  const names = [...files.keys()].filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (!names.length) throw new Error("Este archivo no es una hoja de Excel.");
  const strings = await xml("xl/sharedStrings.xml");
  const shared = strings ? all(strings, "si").map(textOf) : [];

  const tables = [];
  for (const name of names) {
    const sheet = await xml(name);
    tables.push(all(sheet, "row").map(row => {
      const cells = [];
      for (const c of all(row, "c")) {
        const ref = c.getAttribute("r");
        const i = ref ? colIndex(ref) : cells.length;
        const type = c.getAttribute("t");
        const v = all(c, "v")[0]?.textContent ?? "";
        cells[i] = type === "s" ? shared[Number(v)] ?? "" : type === "inlineStr" ? textOf(c)
          : type === "str" || type === "d" || type === "e" || type === "b" ? v : v === "" ? "" : Number(v);
      }
      return Array.from(cells, x => x ?? "");
    }));
  }
  return tables;
}

const colIndex = ref => [...ref.match(/^[A-Z]+/)[0]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function zipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("El archivo de Excel está incompleto. Vuelve a descargarlo.");
  const files = new Map();
  let p = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameLen = view.getUint16(p + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    const local = view.getUint32(p + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    files.set(name, { method: view.getUint16(p + 10, true), data: bytes.subarray(start, start + view.getUint32(p + 20, true)) });
    p += 46 + nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return files;
}

async function inflate({ method, data }) {
  if (method === 0) return data;
  if (typeof DecompressionStream === "undefined") throw new Error("Este dispositivo no puede abrir Excel. Actualiza iOS o usa un archivo CSV.");
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
