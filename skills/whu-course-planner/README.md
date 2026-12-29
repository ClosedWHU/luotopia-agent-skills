# 珞珈选课 · WHU Course Planner

在本机把武大本科培养方案、已通过课程、教务个人课表和全校开课班次合成一张交互式课表。支持作为 Agent Skill 使用，也可以直接运行 Node 脚本。只读规划，不会提交选退课。

> 示例请求：我是 2025 级计算机专业，帮我排 2026 秋季课表。周五下午要实习，尽量不早八。想修羽毛球，总共不超过 24 学分。告诉我还有哪些必修没排上。

## 一分钟体验

需要 Node.js 20 或更新版本，无需安装 npm 依赖。以下演示使用虚构数据，无需账号。

```sh
git clone https://github.com/ClosedWHU/luotopia-agent-skills.git
cd luotopia-agent-skills/skills/whu-course-planner
node scripts/planner.cjs build --year 2026 --term 1 --input tests/demo.json --prefs tests/prefs.json --out demo.html
```

用现代浏览器打开 `demo.html`。点击左侧课表的「数据结构」，右侧会显示课程说明和所有匹配的教学班。悬停在可选班次上，左侧用虚线预览上课时间。改选余老师后就能在「全校」里加入「摄影基础」。切换到单周、双周看看「物理实验」和「电影赏析」如何共用时段。

- **本学期** 显示建议本学期修读的课程。打开「培养方案」可查看其他学期、原备注及课程号。
- **全校** 可按课程、院系、教师、班号查找。点击查看所有上课时段、教室和冲突。锁形图标表示教务已排课程。
- **空白格** 可保留时段。全部周次视图保留每周，周视图只保留当周。点击斜纹格会移除对应的整条保留规则。
- **智能重排** 按当前偏好重新计算，清除手动选课，支持撤销。想保留的课程请写入想修清单。
- **保存副本** 会下载含当前选择和偏好的独立 HTML。关闭前请保存。再次打开副本可继续编辑，或运行 `node scripts/planner.cjs inspect --input 文件.html` 读取结果。

## 安装 Skill

将本仓库克隆到支持 SKILL.md 的宿主技能目录，然后将 `skills/whu-course-planner` 链接或复制为独立技能目录，保留整个 scripts 文件夹。例如 Codex 用户可运行以下命令，之后启动新会话并提及 `$whu-course-planner`。

```sh
git clone https://github.com/ClosedWHU/luotopia-agent-skills.git ~/.agents/skills/luotopia-agent-skills
ln -s ~/.agents/skills/luotopia-agent-skills/skills/whu-course-planner ~/.agents/skills/whu-course-planner
```

## 读取本人数据

在线版需要另行取得支持下列命令的 Luotopia CLI，并在本机完成校园账号和 Luotopia 账号登录。可用环境变量 `LUOTOPIA_CLI` 指定可执行文件路径，默认从 PATH 查找 `luotopia-cli`。旧版如报 `response_too_large`，请升级到支持大课表快照的构建。公开仓库不附带 CLI、学校数据或账号权限。

```sh
node scripts/planner.cjs periods
node scripts/planner.cjs programs --cohort 2025 --query 计算机
node scripts/planner.cjs build --program PROGRAM_UUID --year 2026 --term 1 --prefs my-prefs.json --out my-plan.html
```

从专业列表选择正确的方案 ID 替换 PROGRAM_UUID，列表每页 100 项，使用 `--page 2` 翻页。可省略 `--prefs my-prefs.json`。每次在线生成都会重新读取数据。脚本调用 `service curriculum-list-programs`、`service curriculum-get-program`、`score`、`schedule`、`service timetable-master-periods` 和 `service timetable-master-snapshot`，无需 Git 子模块。

| 学期 | --term | 全校课表代码 | 培养方案序号 |
| --- | --- | --- | --- |
| 秋季 | 1 | 3 | 入学学年为 1，此后每年加 2 |
| 春季 | 2 | 12 | 入学学年为 2，此后每年加 2 |
| 夏季 | 3 | 16 | 请显式指定 --index |

`--year 2026` 表示 2026–2027 学年，含 2027 春季。可用 `--index 3` 指定实际培养学期。也可参照 [离线示例](tests/demo.json) 提供 program、items、scores、courses 和 master，使用 --input 代替 --program。

### 偏好文件

```json
{
  "max": 24,
  "want": ["羽毛球"],
  "exclude": ["摄影基础"],
  "teachers": ["余老师"],
  "early": true,
  "late": false,
  "weekend": true,
  "block": [{"day": 5, "start": 6, "end": 10}]
}
```

max 默认为 30，限制已知总学分。want 和 exclude 使用完整课程名或课程号。教师名按子串匹配。early、late、weekend 分别降低第 1–2 节、11–13 节和周末的优先级。block 为硬约束，周一到周日用 1–7，节次含首尾，可添加 `"weeks":[1,3,5]` 限定周次。已排课程始终保留。

### 判断依据与边界

- 成绩按百分制至少 60 分或明确通过标记判断，排除退课记录。按规范化课名和学分匹配培养方案。同名课、免修和替代学分需要本人核对。
- 按课程号匹配开课班，缺号时按规范化名称。合并同教学班的各时段，按教学周、星期及节次判冲突。时间不完整的班次不能加入。
- 搜索每轮保留最多 100 个候选组合，依次优先未通过的当期必修门数、想修门数、软偏好。限选、选修、待审核及模块要求默认留给本人判断。结果不保证全局最优，不校验余量、跨校区通勤、先修资格或毕业条件。
- 本地 HTML 包含全校班次和个人修读信息，不包含原始分数或登录凭据。请勿公开上传。生成脚本只创建新文件，浏览器不联网。测试使用 `node --test tests/*.test.cjs`。

MIT License

