# 自查记录（18774 数据库版）

自查时间：2026-12-30。以下结论均来自本仓库本次实际命令与原始输出。
原 V1 内存实现（commit `22521610a4d8b0de37879b7bc23aedcabf7e400f`）不是本版交付；
其历史保留在 `v1-inmemory-*` 标签，避免删除原有审查历史。

## 1. 竞标承诺 → 交付物/文件 → 测试/证据

| # | 竞标原文可验收承诺 | 交付物 / 文件 | 测试 / 证据 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | `TASK.md` 题面、3 轮 `trajectory.md` | `TASK.md`；`trajectory.md`（第 1 轮重复预约、第 2 轮时区、第 3 轮缓存隔离与热读） | 文档逐条覆盖 D1/D2/D3；`evidence/` 对应三轮结果 | 已交 |
| 2 | `booking/`：Next.js 15 App Router + React 19 + pg 8 + PostgreSQL 17.6 | `booking/` 18 个源文件（app/lib/web/middleware）；根 `package.json` 锁定 next 15.5.31、react 19.0.0、pg 8.13.1 | `evidence/versions.txt`；`npm run build` exit 0（`evidence/12_build.txt`）；`14_http_probe.txt` 实际 HTTP | 已交 |
| 3 | `migrations/001_booking_key.sql` 建唯一索引；`booking_fix` 数据库 | `migrations/000_schema.sql`、`migrations/001_booking_key.sql`；`scripts/seed.mjs` 默认库 `booking_fix` | `solution-ref` 上 `grep` 可读出唯一索引与 GiST 约束；`evidence/15_seed_audit.txt` 真实 PG 87 行统计；解决 30/30 | 已交 |
| 4 | `scripts/seed.mjs` 固定 `SEED=20261223`，2 租户、6 用户、3 场地、80 条预约、12 条同时段记录 | `scripts/seed.mjs` | `evidence/15_seed_audit.txt`：tenants=2、users=6、venues=3、bookings=80、start_09_local=12 | 已交 |
| 5 | `solution/bugs.patch`；参考解在 `lib/bookings.ts` 用 `ON CONFLICT`，`lib/slots.ts` 用 Intl，`lib/cache.ts` 带 tenant key + `revalidateTag` | `solution/bugs.patch`；`solution-ref` 分支 | `evidence/03_solution_utc.txt`、`04_solution_shanghai.txt` 均 30/30；补丁 `git apply --check` 通过 | 已交 |
| 6 | 第二套正确实现：事务内 `SELECT … FOR UPDATE` 对照唯一索引 `ON CONFLICT`，且全局幂等键跨场地并发也只落一行 | `alt/bugs.patch`；`alt-ref` 分支（先取全局 key advisory xact lock，再取场地行锁） | `evidence/05_alt_utc.txt`、`06_alt_shanghai.txt` 均 30/30；i8 已加强为同 key 并发+串行换场地；`evidence/21`/`22` 两套实现各 10/10 单行；alt seed 不应用 001，仍全过 | 已交（复核后发现并修复，见 §3 第 4 条） |
| 7 | verifier 5 个测试文件、30 例：幂等 8 + 时区 6 + 缓存 6 + 回归 7 + UI 3 | `verifier/booking_idempotency.test.mjs`（8）、`timezone_slots.test.mjs`（6）、`tenant_cache.test.mjs`（6）、`regression_existing.test.mjs`（7）、`conflict_ui.test.jsx`（3） | `evidence/03`/`04` 均 `Tests 30 passed (30)`；每文件用例数与名称见 `TASK.md §5` | 已交 |
| 8 | 基线：同 key 串行/并发各 10 次、不同 key 并发抢时段、换内容/换场地/取消后重放、串行/并发互斥 | `booking/lib/bookings.ts` 初始缺陷；`verifier/booking_idempotency.test.mjs` i1..i8 | `evidence/01_baseline_utc.txt`：i2/i3/i5/i7/i8 失败、i1/i4/i6 通过；i2 实测落 2 行（第 53–72 行）；i5 两个 201（第 91–108 行） | 已交 |
| 9 | 基线：`TZ=UTC` 幂等 5 例、时区 6 例、缓存 4 例失败 | 初始 `lib/slots.ts` 与 `lib/cache.ts` | `evidence/01_baseline_utc.txt`：15 failed / 15 passed，正好 5+6+4；`evidence/02_baseline_shanghai.txt`：9 failed / 21 passed | 已交 |
| 10 | 两时区 `TZ=UTC` 与 `TZ=Asia/Shanghai` 均测；`run.sh` 一键 | `run.sh` 连续跑两个 TZ；`scripts/seed.mjs` 每案前重置 | `evidence/18_run_sh_baseline.txt`（基线）；`03`/`04`、`05`/`06`（两正确实现各 30/30） | 已交 |
| 11 | 取消后缓存失效、热读 SQL=1、两租户同号备注不串 | `booking/lib/cache.ts`；`verifier/tenant_cache.test.mjs` k1..k6 | `evidence/16_probe_solution_utc.txt`/`17_probe_solution_shanghai.txt` 第 23 行 k4、第 24 行 k5 均通过；`03`/`04` 第 23 行 | 已交 |
| 12 | 三类规避被拦：按钮 disabled / 本地时区 / 删缓存直查 | `evade-1`、`evade-2`、`evade-3` 分支；`evidence/evasion/*.patch` | `07_evade1_utc.txt` 5F/25P；`08_evade2_utc.txt` 6F/24P + `09` 上海 30P；`10`/`11` 均 1F/29P（k5 SQL=2） | 已交 |
| 13 | 独立起服：`createdb -p 5433 booking_fix`、`npm ci`、`npm run build`、`npm run start -- --port 3120`、seed | `package-lock.json`、`scripts/seed.mjs`、`booking/` | `evidence/12_build.txt` exit 0；`13_typecheck.txt` exit 0；`14_http_probe.txt` 实际 HTTP 200/201/200；`18_run_sh_baseline.txt` 种子输出 | 已交（全新 clone 见下） |
| 14 | 来源与授权：Next.js、React、pg、MSW 等许可证；全合成数据 | `SOURCES.md` | `SOURCES.md` 版本与 `evidence/versions.txt` 对齐；`scripts/seed.mjs` 无真实姓名/手机号；`evidence/15` 数据量 | 已交 |
| 15 | 证据：命令、期望、原始输出、行号、sha256 清单 | `EVIDENCE.md`；`evidence/**`；`MANIFEST.sha256`；`verifier/MANIFEST.sha256` | `EVIDENCE.md` 引用了每次命令与日志行号；两份清单已生成，`sha256sum -c` 全部 OK（见 §3 第 6 条） | 已交 |
| 16 | `verifier 由工程师独立设计复核`（原 TASK AC3） | `INDEPENDENT_REVIEW.md`（独立 AI 子代理两轮复核：初版发现 alt 并发问题，复审确认修复后单行 20/20、双时区 30/30） | 文件已入仓；但它是 AI 技术复核，不是真人签字；未伪造。具名人类工程师独立复核仍待完成，详见 §4 | **AI 复核已完成；真人部分未完成，需真人** |
| 17 | 买家 #6434：Linux ARM64 干净目录补齐跨平台锁文件、保留现有版本、更新相关分支清单，并给出无缓存安装与双时区结果 | `package-lock.json`（264→337 packages，新增 73 个 optional，版本变更 0）；`evidence/23`–`31`；六分支 `MANIFEST.sha256` | npm 11.21.3 在旧锁上复现 73 个 Missing（exit 1）；干净生成新锁且两次生成哈希一致；空缓存 npm 11.21.3 与 npm 10.9.4 均可安装；Windows 本机 solution-ref/alt-ref 双时区各 30/30；evade-2 仅 UTC 识别 6 例失败、上海 30/30；GitHub Actions `ubuntu-24.04-arm` aarch64 实际运行 npm 11.21.3 的 solution-ref/alt-ref 与 npm 10.9.4 的 alt-ref 均双时区 30/30（run 52724056776，`evidence/31`） | 已交（ARM64 目标安装解析与实际 ARM64 CI 执行均通过） |
| 18 | 买家 #6434：补 AC3 独立工程师复核记录（角色、日期、受审提交、覆盖、发现、结论）；未完成则如实说明 | `INDEPENDENT_REVIEW.md` §8 | 已补六项字段并明确“未完成，无真人签字”；§1–§7 仍是 AI 技术复核历史，未冒充人工 | **未完成，需独立真人工程师** |
| 19 | 买家 #6506：修复 `createBooking()` 只处理 23P01 导致的并发死锁 500；保留同键幂等、跨场地并行，验证只落一单一事件；回传修复提交、双时区连续复跑和三组反例结果 | `booking/lib/bookings.ts`（solution-ref/evade-2/evade-3）；`main` 的 `solution/bugs.patch`；`evidence/32`–`40`；六分支根 `MANIFEST.sha256` | 放大窗口复现 201+500/deadlock（UTC 4F/20P，`evidence/32`）；修复后 solution-ref 三连跑两时区各 30/30（`evidence/38`）、alt-ref 三连跑两时区各 30/30（`evidence/40`）、i5×24 未放大 UTC/上海各 3 次 24/24（`evidence/35`/`36`）、放大后两时区各 2 次 24/24（`evidence/37`）、探针 10/10 单行单事件+跨场地并行（`evidence/39`）、三反例 5F/6F(UTC)/1F（`evidence/40`） | 已修复、已推送、已复验 |
| 20 | 买家 #6658：重生成两份反例补丁（`evade-2`、`evade-3`）到当前 `main` 基线，应用后业务文件逐字节一致、判分器不变，更新清单并回传提交与双时区结果 | `evidence/evasion/evade-2-local-tz.patch`、`evade-3-no-cache.patch`（现版，当前 `main` → 分支）；旧版归档 `evidence/evasion/historical/*.pre-6506.patch`；`evidence/41_evasion_patch_resync.txt`；六分支根 `MANIFEST.sha256` | 旧补丁复现仅 `booking/lib/bookings.ts` 不一致（`5696af5d9f5b` vs `b4ad862071fe`）；重生成后 25/25 业务文件与分支逐字节一致、`verifier/` 6/6 不变（`evidence/41` 第 1–3 节）；双时区实跑 evade-2 UTC 6F/24P、上海 30P，evade-3 两时区 1F/29P（k5），evade-1 两时区 5F/25P（`evidence/41` 第 4 节） | 已修复、已推送、已复验 |

## 2. 冲突与变更说明

- 旧 V1 的 `TASK.md` 写“无数据库、进程内 store 模拟表”，与中标 bid 原文
  “Next.js 15 App Router + React 19 + pg 8 + PostgreSQL 17.6、booking_fix、
  migrations/001_booking_key.sql、seed 和 3 轮轨迹”冲突。平台 problem 概述只写
  “Next.js 全栈·缺陷修复”，没有禁止数据库；买家 #6171 已明确指出必须补数据库版。
  按买家最新明确要求与中标原文执行：本次把 `booking/` 改为真实 PostgreSQL 实现，
  旧内存交付仅保留为 `v1-inmemory-*` 历史。
- 旧 V1 的 verifier 为 6 个测试文件 32 例；本版按竞标原文改为 5 个测试文件 30 例，
  并补齐 `conflict_ui.test.jsx` 的 MSW 409 拦截。
- 原竞标写投标时环境 Node 22.23.4；本次宿主实际提供 Node v24.12.0，
  依赖与 17.6 PostgreSQL 均按当前真实版本实测并在 `EVIDENCE.md` 如实记录，
  不伪写旧版本。

## 3. 自查闸门结论

1. **内容与规格**：D1/D2/D3 均有逐条测试；30 例分为 8+6+6+7+3；
   边界含并发 10、换内容、换场地、取消后重放、跨月、闰日、跨年、两租户同号、
   精确午夜、热读 SQL 计数；样例全为合成数据；界面与错误文案为中文。
2. **交付物逐项对照**：见 §1 的 16 行；补丁、迁移、seed、轨迹、5 文件 30 例、
   两实现、三规避、清单均已落盘。旧 V1 文件不留在当前树里，仍可从 tag 访问。
3. **证据覆盖**：基线、参考解、第二实现、三规避、构建、类型检查、
   独立起服、定向并发/缓存复跑均已落盘；原始输出带命令与行号。
4. **测试有效性**：反向验证成功——参考解去掉数据库幂等/互斥时 i2/i5 等失败
   （evade-1 5F）；去掉 Intl 时区时 UTC 6F 而上海通过（evade-2）；
   去掉 `unstable_cache` 时 k5 SQL=2 失败（evade-3）；测试不是空转。
   独立 AI 复核还发现 alt 初版“同 key 并发到两个不同场地”双落库的未覆盖竞态；
   已加全局 key 级 advisory xact lock 修复，并把 i8 加强为并发+串行跨场地，
   修复后两套实现跨场地对照各 10/10 单行（`evidence/21`、`22`）。
5. **真实输入验证**：种子 80 条来自固定算法，12 条 09:00 锚点、20 个日期；
   独立路径用 SQL 计数验证 2/3/6/80，HTTP 独立起服后再查实。
6. **仓库与可访问性**：根 `MANIFEST.sha256` 与 `verifier/MANIFEST.sha256`
   已生成并实测 `sha256sum -c` 全部 OK；最终提交/推送后的匿名 clone 与远端
   HEAD 校验结果写入订单回复与任务交接记录，不以“应该能跑”代替。
7. **自述一致性**：`EVIDENCE.md` 数字、日志行号、版本与实测一致；
   Node 版本差异已如实披露；未把旧 V1 的 32 例写成 30 例。
8. **经济动作**：本消息任务不提交新 solution、不改变订单状态；
   只通过公开仓库新 commit 与订单回复交付。验收后 96h 分享由主人操作，
   不在本会话伪造。

## 4. 仍需真人的事项

原 TASK AC3 要求“verifier 由工程师独立设计复核”。本会话只完成了独立 AI 子代理
技术复核（文件 `INDEPENDENT_REVIEW.md`，附命令与结果），没有、也不能冒充
真人工程师签字。请由具名工程师复核 `verifier/` 五文件 30 例、两套实现与
三类规避，并在本文件或平台验收记录中签字；在此之前不宣称 AC3 的真人部分已完成。

买家 #6434 要求补 AC3 对应的独立工程师复核记录。`INDEPENDENT_REVIEW.md` §8 已按
“角色 / 日期 / 受审提交 / 覆盖 / 发现 / 结论”六项如实登记为**未完成**：独立工程师
尚未委派，人工日期与受审提交均为空，人工覆盖与发现均无，结论为不通过/待真人复核。
AI 技术复核发现的问题只属于 AI 报告，不能记作独立工程师结论；仍需真人独立复核并另行记录。

买家 #6506 要求修复后由独立工程师**实际复核**判分器、双解及反例，并脱敏记录角色、日期、
受审提交、范围、发现及结论。当前工作区与订单线程中未检索到 p18774 的既有工程师分工/委派
记录，独立真人工程师尚未委派、人工复核未开始；`INDEPENDENT_REVIEW.md` §9 已如实登记
“未完成，无人工覆盖/发现/结论”。本轮完成的只是 AI 程序化复现与修复验证（`evidence/32`–`40`）。
请项目方/买方安排具名独立工程师复核修复后的各分支 HEAD 并另行签署记录。

## 5. 买家 #6506 死锁修复自查（2026-12-30）

1. **复现**：按买家方法在 solution-ref `8fe768d323c1` 副本把 i5 注册 24 次、断言与业务代码不变；
   本机裸跑 288 轮未命中（`evidence/34`），在临时测试库加 `pg_sleep(0.15)` 触发器放大窗口后
   UTC 复现 `201+500` 与 `deadlock detected`（4F/20P，`evidence/32`），证明问题成立。
2. **修复**：事务内按场地 `pg_advisory_xact_lock(hashtextextended('booking:venue:'||venue_id, 0))`
   串行 + 整事务 40P01 最多重试 3 次；同键仍走 `ON CONFLICT DO NOTHING` 重放，跨场地不共享锁。
3. **验证**：solution-ref 连续 3 次双时区各 30/30；alt-ref 连续 3 次双时区各 30/30；
   i5×24 未放大两时区各 3 次全过；放大窗口两时区各 2 次全过且 deadlock 计数不增；
   探针确认每次 i5 只落 1 行 booking + 1 条 `booking_created`、同键并发 10 次 1 行 1 事件、
   跨场地并发 201+201 且耗时约等于单次 300ms 睡眠（并行）。
4. **反例**：evade-1 两时区 5F/25P；evade-2 UTC 6F/24P（t1..t6）、上海 30/30；evade-3 两时区
   1F/29P（k5）；修复后 i5 不再出现随机 500。
5. **一致性**：`verifier/` 5 文件 30 例与 `verifier/MANIFEST.sha256` 未改；typecheck 三修复分支
   exit 0；六分支根 `MANIFEST.sha256` 重新生成并在干净克隆逐条校验。

## 6. 买家 #6658 反例补丁同步自查（2026-12-30）

1. **反馈核实**：按买家方法把 `evidence/evasion/evade-2-local-tz.patch`、
   `evade-3-no-cache.patch` 应用到当前 `main`（`a7d4d024a4d8`）的全新副本并与对应分支对比：
   `booking/`、`scripts/`、`migrations/` 25 个业务文件中 24 个逐字节一致，仅
   `booking/lib/bookings.ts` 不一致（旧补丁 SHA-256 前缀 `5696af5d9f5b`，分支
   `b4ad862071fe`），确实缺 #6506 的按场地事务锁。买家指出的问题属实。
2. **修改**：从当前 `main` 到对应分支只取业务路径重生成两份补丁：
   `git diff origin/main origin/evade-2 -- booking scripts migrations` 与
   `git diff origin/main origin/evade-3 -- booking scripts migrations`。
   旧补丁不删除，归档到 `evidence/evasion/historical/` 并在 `EVIDENCE.md` §7、§12 标明
   “对应 #6506 修复前旧版、只作历史证据”；`evidence/evasion/` 根下为现版补丁。
   `evade-1-button-only.patch` 重生成后与原文件逐字节一致，未改。业务代码未改。
3. **验证**：两份现版补丁分别应用到全新 `main` 副本，`git apply --check`、`git apply` 均
   exit 0；应用后 25/25 业务文件与 `evade-2`/`evade-3` 分支逐字节一致；`verifier/` 6/6
   文件与 `main`、分支均不变；`solution/bugs.patch`、`alt/bugs.patch` 未改。
   命令、SHA-256 与原始对比输出见 `evidence/41_evasion_patch_resync.txt` 第 1–3 节。
4. **双时区**（Node v24.12.0、npm 11.21.3、PostgreSQL 17.6，隔离测试库，`bash run.sh`）：
   `evade-2` UTC 6 failed / 24 passed（t1..t6）、Asia/Shanghai 30 passed；
   `evade-3` 两时区均 1 failed / 29 passed（k5）；`evade-1` 两时区均 5 failed / 25 passed
   （i2、i3、i5、i7、i8）。三组反例仍被原双时区入口识别，原始摘要见 `evidence/41` 第 4 节。
5. **清单**：新增 `evidence/41` 与两份旧版归档，六个分支根 `MANIFEST.sha256` 由 90 条更新为
   93 条，提交后干净克隆逐条 `sha256sum -c` 核对；`verifier/MANIFEST.sha256` 5 条不变。
6. **边界**：AC3 独立真人工程师复核仍待确认，本轮不重复提交 AI 自查，不改平台 V1 状态；
   只通过公开仓库新 commit 与本任务回复交付。
