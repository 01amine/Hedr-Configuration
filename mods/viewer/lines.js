// VS Code's line commands over a plain string. Each takes the text and the selection
// { start, end } (UTF-16 offsets) and returns what to replace and what to select after:
// { from, to, text, select }, or null when there's nothing to do.

const COMMENT = {
  java: ["//"], js: ["//"], json: ["//"], c: ["//"], cpp: ["//"], rust: ["//"], go: ["//"], scala: ["//"], php: ["//"],
  bash: ["#"], python: ["#"], ruby: ["#"], yaml: ["#"], make: ["#"], sql: ["--"], lua: ["--"],
  html: ["<!--", "-->"], markdown: ["<!--", "-->"], css: ["/*", "*/"],
};

const startOfLine = (text, at) => (at === 0 ? 0 : text.lastIndexOf("\n", at - 1) + 1);
const endOfLine = (text, at) => { const i = text.indexOf("\n", at); return i < 0 ? text.length : i; };

// The whole lines the selection touches. A selection ending at a line's start doesn't include that line.
function block(text, { start, end }) {
  const from = startOfLine(text, start);
  const to = endOfLine(text, end > start && text[end - 1] === "\n" ? end - 1 : end);
  return { from, to, lines: text.slice(from, to).split("\n") };
}

// Rewrites each line with edit(line) -> { line, at, delta }, keeping the selection on the same characters.
function rewrite(text, sel, edit) {
  const b = block(text, sel);
  let oldAt = b.from, newAt = b.from;
  const select = { ...sel }, out = [];
  for (const line of b.lines) {
    const r = edit(line);
    for (const k of ["start", "end"]) {
      const col = sel[k] - oldAt;
      if (col < 0 || col > line.length) continue;
      const moved = col < r.at || (col === r.at && r.delta < 0) ? col : Math.max(r.at, col + r.delta);
      select[k] = newAt + moved;
    }
    out.push(r.line);
    oldAt += line.length + 1;
    newAt += r.line.length + 1;
  }
  // A selection reaching past the block (onto the next line's start) moves with the text's length.
  const grown = newAt - oldAt;
  if (sel.end > b.to) select.end = sel.end + grown;
  const next = out.join("\n");
  return next === b.lines.join("\n") ? null : { from: b.from, to: b.to, text: next, select };
}

export function toggleComment(text, sel, lang) {
  const [open, close] = COMMENT[lang] ?? [];
  if (!open) return null;
  const used = block(text, sel).lines.filter((l) => l.trim());
  if (!used.length) return null;
  const commented = used.every((l) => l.trimStart().startsWith(open) && (!close || l.trimEnd().endsWith(close)));
  const column = Math.min(...used.map((l) => l.length - l.trimStart().length));
  return rewrite(text, sel, (line) => {
    if (!line.trim()) return { line, at: 0, delta: 0 };
    if (!commented) {
      const next = `${line.slice(0, column)}${open} ${line.slice(column)}${close ? ` ${close}` : ""}`;
      return { line: next, at: column, delta: open.length + 1 };
    }
    const at = line.indexOf(open), width = open.length + (line[at + open.length] === " " ? 1 : 0);
    let next = line.slice(0, at) + line.slice(at + width);
    if (close) next = next.trimEnd().slice(0, -close.length).replace(/ $/, "");
    return { line: next, at, delta: -width };
  });
}

export function indent(text, sel, unit) {
  return rewrite(text, sel, (line) => (line ? { line: unit + line, at: 0, delta: unit.length } : { line, at: 0, delta: 0 }));
}

export function outdent(text, sel, unit) {
  return rewrite(text, sel, (line) => {
    const width = line.startsWith("\t") ? 1 : Math.min(line.length - line.replace(/^ +/, "").length, unit === "\t" ? 4 : unit.length);
    return { line: line.slice(width), at: 0, delta: -width };
  });
}

export function moveLines(text, sel, down) {
  const b = block(text, sel);
  if (down ? b.to === text.length : b.from === 0) return null;
  const from = down ? b.from : startOfLine(text, b.from - 1);
  const to = down ? endOfLine(text, b.to + 1) : b.to;
  const other = down ? text.slice(b.to + 1, to) : text.slice(from, b.from - 1);
  const mine = b.lines.join("\n");
  const shift = down ? other.length + 1 : -(other.length + 1);
  return { from, to, text: down ? `${other}\n${mine}` : `${mine}\n${other}`, select: { start: sel.start + shift, end: sel.end + shift } };
}

// Copying down selects the new copy; copying up leaves the selection on the upper one.
export function duplicateLines(text, sel, down) {
  const b = block(text, sel), mine = b.lines.join("\n");
  const shift = down ? mine.length + 1 : 0;
  return { from: b.to, to: b.to, text: `\n${mine}`, select: { start: sel.start + shift, end: sel.end + shift } };
}

export function deleteLines(text, sel) {
  const b = block(text, sel);
  const column = sel.start - b.from;
  // The last line takes the newline before it, so no empty line is left behind.
  const from = b.to === text.length && b.from > 0 ? b.from - 1 : b.from;
  const to = b.to === text.length ? b.to : b.to + 1;
  if (from === to) return null;
  const rest = text.slice(0, from) + text.slice(to);
  const line = startOfLine(rest, Math.min(from, rest.length));
  const at = Math.min(line + column, endOfLine(rest, line));
  return { from, to, text: "", select: { start: at, end: at } };
}

// Again selects one more line.
export function selectLine(text, sel) {
  const from = startOfLine(text, sel.start);
  const to = Math.min(text.length, endOfLine(text, sel.end) + 1);
  return { from, to: from, text: "", select: { start: from, end: to } };
}
