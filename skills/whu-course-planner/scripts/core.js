"use strict";
const norm = (x) =>
  String(x || "")
    .normalize("NFKC")
    .replace(/\s/g, "")
    .toLowerCase();
const same = (a, b) =>
  a.code && b.code
    ? norm(a.code) === norm(b.code)
    : norm(a.name) === norm(b.name);
const hits = (a, b) =>
  a.day === b.day &&
  a.start <= b.end &&
  b.start <= a.end &&
  (!a.weeks || !b.weeks || a.weeks.some((w) => b.weeks.includes(w)));
const overlaps = (a, b) => a.slots.some((s) => b.slots.some((t) => hits(s, t)));
const credits = (rows) => rows.reduce((n, c) => n + (c.credit || 0), 0);
const matches = (c, q) =>
  norm(c.name) === norm(q) || (c.code && norm(c.code) === norm(q));
function reason(c, rows, p) {
  if (c.invalid) return "时间信息不完整";
  const other = rows.find((x) => same(c, x) || overlaps(c, x));
  if (other) return (same(c, other) ? "已安排 " : "时间冲突 · ") + other.name;
  if (c.slots.some((s) => p.block.some((b) => hits(s, b))))
    return "占用保留时段";
  if (credits(rows) + c.credit > p.max) return "超过学分上限";
  if (p.exclude.some((q) => matches(c, q))) return "已排除";
  return "";
}

// Keep alternatives alive so a flexible course can move for a later requirement.
function plan(data, p) {
  const locked = data.classes.filter((c) => c.fixed);
  const goals = data.items.filter(
    (i) => i.due && i.required && !i.review && !i.done,
  );
  const targets = [...goals];
  for (const q of p.want) {
    const item =
      data.items.find((i) => matches(i, q)) ||
      data.classes.find((c) => matches(c, q));
    if (item && !targets.some((i) => same(i, item))) targets.push(item);
  }
  const cost = (c) =>
    c.slots.reduce(
      (v, s) =>
        v +
        (p.early && s.start <= 2 ? 4 : 0) +
        (p.late && s.end >= 11 ? 3 : 0) +
        (p.weekend && s.day > 5 ? 5 : 0),
      0,
    ) - (p.teachers.some((t) => t && c.teacher.includes(t)) ? 6 : 0);
  let states = [{ rows: locked, required: 0, extra: 0, penalty: 0 }];
  for (const item of targets) {
    if (locked.some((c) => same(c, item))) continue;
    const options = data.classes.filter(
      (c) => same(item, c) && !reason(c, locked, p),
    );
    const next = [...states];
    for (const st of states)
      for (const c of options) {
        if (reason(c, st.rows, p)) continue;
        const req = goals.includes(item);
        next.push({
          rows: [...st.rows, c],
          required: st.required + Number(req),
          extra: st.extra + Number(!req),
          penalty: st.penalty + cost(c),
        });
      }
    states = next
      .sort(
        (a, b) =>
          b.required - a.required || b.extra - a.extra || a.penalty - b.penalty,
      )
      .slice(0, 100);
  }
  return states[0].rows;
}
if (typeof module !== "undefined")
  module.exports = { norm, same, plan, reason, matches, credits };
