// node lines.test.mjs
import assert from "node:assert/strict";
import { toggleComment, indent, outdent, moveLines, duplicateLines, deleteLines, selectLine } from "./lines.js";

// "|" marks the cursor, or the two ends of a selection.
function parse(s) {
  const start = s.indexOf("|"), end = s.indexOf("|", start + 1);
  return { text: s.replaceAll("|", ""), sel: { start, end: end < 0 ? start : end - 1 } };
}
function show(text, { start, end }) {
  return start === end ? `${text.slice(0, start)}|${text.slice(start)}` : `${text.slice(0, start)}|${text.slice(start, end)}|${text.slice(end)}`;
}
function run(op, input, ...args) {
  const { text, sel } = parse(input);
  const r = op(text, sel, ...args);
  return r ? show(text.slice(0, r.from) + r.text + text.slice(r.to), r.select) : null;
}
const same = (got, want) => assert.equal(got, want);

same(run(toggleComment, "a\n  b|c\nd", "java"), "a\n  // b|c\nd");
same(run(toggleComment, "a\n  // b|c\nd", "java"), "a\n  b|c\nd");
same(run(toggleComment, "|  x\n    y|", "python"), "|  # x\n  #   y|");
same(run(toggleComment, "<p>|</p>", "html"), "<!-- <p>|</p> -->");
same(run(toggleComment, "<!-- <p>|</p> -->", "html"), "<p>|</p>");
same(run(toggleComment, "a|", "txt"), null);
same(run(indent, "a|b\nc", "  "), "  a|b\nc");
same(run(indent, "|a\nb\n|c", "  "), "  |a\n  b\n|c");
same(run(outdent, "    a|", "  "), "  a|");
same(run(outdent, "a|", "  "), null);
same(run(moveLines, "a|1\nb\nc", true), "b\na|1\nc");
same(run(moveLines, "b\na|1\nc", false), "a|1\nb\nc");
same(run(moveLines, "a\nb|", true), null);
same(run(moveLines, "a|\nb", false), null);
same(run(duplicateLines, "a|1\nb", true), "a1\na|1\nb");
same(run(duplicateLines, "a|1\nb", false), "a|1\na1\nb");
same(run(deleteLines, "one\ntw|o\nthree", ), "one\nth|ree");
same(run(deleteLines, "one\ntw|o"), "on|e");
same(run(deleteLines, "o|ne"), "|");
same(run(selectLine, "a\nb|b\nc"), "a\n|bb\n|c");
same(run(selectLine, "a\n|bb\n|c"), "a\n|bb\nc|");
console.log("ok");
