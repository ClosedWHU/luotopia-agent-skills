const test = require("node:test");
const assert = require("node:assert/strict");
const { prepare, preferences, weeks } = require("../scripts/planner.cjs");
const { plan, reason } = require("../scripts/core.js");
const demo = require("./demo.json");

test("上学期通过、本学期不及格和教务锁定的课程分别处理", () => {
  const data = prepare(demo, 2026, 1);
  const rows = plan(data, preferences());
  assert.deepEqual(data.passed, [{ name: "高等数学", credit: 5 }]);
  assert.equal(rows[0].credit, 2);
  assert.deepEqual(
    rows.map((c) => c.name),
    ["大学英语", "数据结构", "离散数学", "概率论", "大学物理", "物理实验"],
  );
});
test("换班腾出想修课程所需时段，保留同一教学班的所有节次", () => {
  const data = prepare(demo, 2026, 1);
  const rows = plan(data, preferences({ want: ["摄影基础"] }));
  assert.equal(rows[1].section, "C201-02");
  assert.equal(rows[1].slots.length, 2);
  assert.equal(rows.at(-1).name, "摄影基础");
});
test("单双周可共存，指定周的保留不能误伤其他周", () => {
  const data = prepare(demo, 2026, 1);
  const film = data.classes.find((c) => c.name === "电影赏析");
  const lab = data.classes.find((c) => c.name === "物理实验");
  const p = preferences({ block: [{ day: 3, start: 7, end: 7, weeks: [3] }] });
  assert.equal(reason(film, [lab], p), "");
  assert.equal(reason(lab, [], p), "占用保留时段");
  assert.deepEqual(weeks("1-5单周，6-8周(双)"), [1, 3, 5, 6, 8]);
});
test("必修优先于选修与教师偏好，锁定课计入学分上限", () => {
  const data = prepare(demo, 2026, 1);
  const p = preferences({ max: 7, teachers: ["余老师"], want: ["摄影基础"] });
  const rows = plan(data, p);
  assert.equal(rows.reduce((n, c) => n + c.credit, 0) <= 7, true);
  assert.equal(
    rows.some((c) => c.name === "摄影基础"),
    false,
  );
});
test("不把时间残缺的教学班当作空闲课", () => {
  const data = prepare(
    { ...demo, courses: [], master: [{ ...demo.master[1], weeks: "待定" }] },
    2026,
    1,
  );
  assert.deepEqual(plan(data, preferences()), []);
});
