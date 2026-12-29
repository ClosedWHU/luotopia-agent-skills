"use strict";
const { execFileSync } = require("node:child_process");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseArgs } = require("node:util");
const { norm, same, plan, matches, reason, credits } = require("./core.js");
const read = (path) => readFileSync(path, "utf8");
function cli(...args) {
  try {
    return JSON.parse(
      execFileSync(
        process.env.LUOTOPIA_CLI || "luotopia-cli",
        [...args, "--json"],
        {
          maxBuffer: 96 * 1024 * 1024,
          timeout: 120000,
          stdio: ["ignore", "pipe", "pipe"],
        },
      ),
    );
  } catch (e) {
    const error = e.stderr
      ?.toString()
      .match(
        /\b(auth_required|response_too_large|invalid_arguments|network_error)\b/,
      );
    throw Error(
      [
        args.slice(0, 2).join(" "),
        error?.[1] || e.code || "读取失败",
        "请检查 CLI 版本、登录和网络",
      ].join(" · "),
    );
  }
}
function service(name, params = {}) {
  return cli(
    "service",
    name,
    ...Object.entries(params).flatMap(([k, v]) => ["--param", k + "=" + v]),
  );
}
function weeks(value) {
  const list = [];
  for (const part of String(value || "")
    .normalize("NFKC")
    .replace(/[周\s]/g, "")
    .split(/[,、;]/)) {
    const m = /^(\d+)(?:[-~至](\d+))?(?:\(([单双])\)|([单双]))?$/.exec(part);
    if (!m) return [];
    const first = +m[1],
      last = +(m[2] || first),
      odd = m[3] || m[4];
    if (!first || last > 60 || last < first) return [];
    for (let w = first; w <= last; w++)
      if (!odd || w % 2 === Number(odd === "单")) list.push(w);
  }
  return [...new Set(list)].sort((a, b) => a - b);
}
function valid(s) {
  return (
    [s.day, s.start, s.end].every(Number.isInteger) &&
    s.day >= 1 &&
    s.day <= 7 &&
    s.start >= 1 &&
    s.end >= s.start &&
    s.end <= 13
  );
}
function group(rows, fixed = false) {
  const groups = new Map();
  for (const r of rows) {
    const name = (fixed ? r.title : r.name)?.trim();
    if (!name) throw Error("课程名称缺失");
    const code = fixed ? "" : r.code || "";
    const section = fixed ? r.courseId : r.teaching_class_id;
    const teacher = (fixed ? r.instructor : r.teacher_name) || "";
    const key = JSON.stringify([
      norm(code || name),
      section || (fixed ? teacher : r.upstream_class_id),
    ]);
    const c = groups.get(key) || {
      name,
      code,
      section: section || "",
      teacher: "",
      credit: fixed ? null : Number(r.credits || 0),
      department: r.department || "",
      slots: [],
      fixed,
      invalid: false,
    };
    if (teacher && !c.teacher.split(" / ").includes(teacher))
      c.teacher = [c.teacher, teacher].filter(Boolean).join(" / ");
    const s = {
      day: r.day_of_week ?? r.weekday,
      start: r.start_section ?? r.classFrom,
      end: r.end_section ?? r.classTo,
      weeks: weeks(r.weeks),
      room: fixed
        ? r.location
        : [...new Set([r.campus, r.building, r.room].filter(Boolean))].join(
            " ",
          ),
    };
    if (
      !valid(s) ||
      !s.weeks.length ||
      (!fixed && !section && !r.upstream_class_id)
    )
      c.invalid = true;
    if (!c.slots.some((t) => JSON.stringify(t) === JSON.stringify(s)))
      c.slots.push(s);
    groups.set(key, c);
  }
  return [...groups.values()];
}
function prepare(
  { program, items, scores, courses, master },
  year,
  term,
  index,
) {
  if (!master.length || !items.length)
    throw Error("课表或培养方案为空，请核对学期和专业");
  if (
    master.some(
      (r) =>
        (r.year && +r.year !== year) ||
        (r.semester && +r.semester !== [0, 3, 12, 16][term]),
    )
  )
    throw Error("课表学期不匹配");
  const n = index ?? (term === 3 ? 0 : (year - program.cohort_year) * 2 + term);
  if (!Number.isInteger(n) || n < 1 || n > 30)
    throw Error("请用 --index 指定培养方案学期序号");
  const passed = scores
    .filter(
      (s) =>
        !s.isSpoiler &&
        (Number(s.score) >= 60 ||
          ["合格", "通过", "及格", "良好", "优秀", "中等"].includes(s.score)),
    )
    .map((s) => ({ name: s.name, credit: s.credit }));
  const curriculum = items.map((r) => {
    const name = r.course_name_raw || r.course_name_norm || "未命名模块";
    const semesters = r.recommended_semesters || [];
    return {
      name,
      code: r.course_code || "",
      credit: r.credits,
      semesters,
      due: semesters.includes(n),
      required: ["compulsory", "必修", "required"].includes(r.requirement),
      type:
        { elective: "选修", selective_compulsory: "限选", compulsory: "必修" }[
          r.requirement
        ] ||
        r.requirement ||
        "未分类",
      review: !!(
        r.needs_review ||
        r.is_module_placeholder ||
        (r.applicable_majors?.length &&
          !r.applicable_majors.includes(program.major_name) &&
          !r.applicable_majors.includes(program.major_code))
      ),
      notes: r.notes || "",
      done: passed.some(
        (s) => norm(s.name) === norm(name) && +s.credit === +r.credits,
      ),
    };
  });
  const classes = group(master),
    fixed = group(courses, true);
  for (const c of fixed) {
    if (c.invalid) throw Error("已有课程时间无法识别，请核对个人课表");
    const ref = classes.find(
      (x) =>
        x.section && x.section === c.section && norm(x.name) === norm(c.name),
    );
    c.credit =
      ref?.credit ?? curriculum.find((x) => same(c, x))?.credit ?? null;
    c.code = ref?.code || "";
  }
  return {
    label:
      year +
      "–" +
      (year + 1) +
      " 学年 · " +
      ["", "秋", "春", "夏"][term] +
      "季",
    major: [
      program.cohort_year + " 级",
      program.major_name,
      program.track_name,
      "第 " + n + " 学期",
    ]
      .filter(Boolean)
      .join(" · "),
    items: curriculum,
    passed,
    classes: [...fixed, ...classes].map((c, id) => ({ ...c, id })),
  };
}
function preferences(raw = {}) {
  const p = {
    max: 30,
    block: [],
    want: [],
    exclude: [],
    teachers: [],
    early: false,
    late: false,
    weekend: false,
    ...raw,
  };
  if (
    !(Number.isFinite(p.max) && p.max > 0) ||
    !p.block.every(
      (b) =>
        valid(b) &&
        (!b.weeks ||
          (Array.isArray(b.weeks) &&
            b.weeks.length &&
            b.weeks.every((w) => Number.isInteger(w) && w > 0 && w <= 60))),
    ) ||
    ![p.want, p.exclude, p.teachers].every(
      (a) => Array.isArray(a) && a.every((x) => typeof x === "string"),
    ) ||
    ![p.early, p.late, p.weekend].every((x) => typeof x === "boolean")
  )
    throw Error("偏好格式错误");
  return p;
}
function main() {
  const {
    values: a,
    positionals: [action],
  } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(
      "year term index program cohort query page prefs out input"
        .split(" ")
        .map((k) => [k, { type: "string" }]),
    ),
  });
  if (action === "inspect" && a.input) {
    const payload = read(a.input).match(
      /<script id="payload" type="application\/json">([^<]+)<\/script>/,
    );
    if (!payload) throw Error("未找到课表数据");
    const { data, p, initial } = JSON.parse(payload[1]);
    return summary(
      data,
      p,
      initial.map((id) => data.classes[id]),
      a.input,
    );
  }
  if (action === "periods")
    return console.log(JSON.stringify(service("timetable-master-periods")));
  if (action === "programs" && a.cohort) {
    const list = service("curriculum-list-programs", {
      cohort_year: a.cohort,
      ...(a.query ? { q: a.query } : {}),
      page_size: 100,
      page: a.page || 1,
    });
    return console.log(
      JSON.stringify({
        total: list.total,
        items: list.items.map(
          ({ id, college_name, major_name, track_name, version }) => ({
            id,
            college_name,
            major_name,
            track_name,
            version,
          }),
        ),
      }),
    );
  }
  const year = +a.year,
    term = +a.term;
  if (
    action !== "build" ||
    !a.out ||
    !(a.input || a.program) ||
    ![1, 2, 3].includes(term) ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2200
  )
    throw Error(
      "用法见 README.md · periods / programs --cohort YYYY / build --year YYYY --term 1|2|3 --program UUID --out 文件.html",
    );
  const p = preferences(a.prefs && JSON.parse(read(a.prefs)));
  let raw;
  if (a.input) raw = JSON.parse(read(a.input));
  else {
    const detail = service("curriculum-get-program", { id: a.program });
    const { scores } = cli("score"),
      { courses } = cli("schedule", "--year", a.year, "--semester", a.term);
    const snapshot = service("timetable-master-snapshot", {
      year,
      semester: [0, 3, 12, 16][term],
    });
    if (snapshot.total !== snapshot.items.length) throw Error("全校课表不完整");
    raw = { ...detail, scores, courses, master: snapshot.items };
  }
  const data = prepare(
    raw,
    year,
    term,
    a.index === undefined ? undefined : +a.index,
  );
  const rows = plan(data, p);
  const html = read(join(__dirname, "view.html"))
    .replace("/*ENGINE*/", () => read(join(__dirname, "core.js")))
    .replace("/*DATA*/", () =>
      JSON.stringify({ data, p, initial: rows.map((c) => c.id) }).replaceAll(
        "<",
        "\\u003c",
      ),
    );
  writeFileSync(a.out, html, { flag: "wx", mode: 0o600 });
  summary(data, p, rows, a.out);
}
function summary(data, p, rows, file) {
  const missing = data.items.filter(
    (i) => i.due && !i.done && !rows.some((c) => same(c, i)),
  );
  console.log(
    JSON.stringify(
      {
        file,
        term: data.label,
        major: data.major,
        passed: data.passed.length,
        knownCredits: credits(rows),
        unknownCredits: rows.filter((c) => c.credit == null).length,
        selected: rows.map((c) => ({
          name: c.name,
          section: c.section,
          fixed: c.fixed,
          slots: c.slots,
        })),
        unmatched: p.want.filter((q) => !rows.some((c) => matches(c, q))),
        pending: missing.map((i) => [
          i.name,
          i.type,
          i.review
            ? "需核对"
            : data.classes
                .filter((c) => same(c, i))
                .map((c) => reason(c, rows, p) || "可选")
                .slice(0, 3),
        ]),
      },
      null,
      2,
    ),
  );
}
if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
module.exports = { prepare, preferences, weeks };
