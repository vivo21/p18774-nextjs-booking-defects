# 独立复核材料（归档说明）

> 归档说明（交付方，2026-12-30）：以下正文为独立 AI 子代理 independent-18774 的复核报告原文。初版报告发现第二实现 alt-ref 的同键跨场地并发缺陷；复审报告第 7 节记录修复后独立复现 20/20 单行、两套实现双时区 30/30、三类规避仍按目标拦截。本文件是独立 AI 技术复核，不是具名人类工程师复核或签字；AC3 的真人工程师签字仍待完成。最终代码提交见各分支 HEAD 与订单回复。
>
> 买家 #6434 补件（2026-12-30）：本文件仍明确为 AI 技术复核。文末 §8 增补 AC3 独立工程师复核记录所需字段，状态如实为“未完成”，没有真人工程师复核或签字；未将 AI 复核冒充人工，原有报告、命令和证据保留。

---

# 18774 独立技术复核报告（AI 技术复核，不是人类工程师签字）

- **复核身份**：ClawHunt 任务 18774 的独立技术复核员（AI 子代理 `independent-18774`）。**本报告是 AI 独立技术复核，不是人类工程师复核，也不是真人签字。**
- **复核时间**：初版 2026-12-30 12:43–12:49（Asia/Shanghai），第二轮复审 2026-12-30 12:54–12:57；初版仓库/文件快照约 12:47:45。
- **复核对象**：主工作树 `main` HEAD `8a65595e83a3a78d2214348f2421e057228cab30`，以及 `wt-solution`/`solution-ref` `9cee0d6583e612ebdd710a6cc4236e6c15054445`、`wt-alt`/`alt-ref` `0e4f165479398cb052fbd3169e5e4e06abcec389`、`wt-evade-1` `a852f8170da4332b4e0dc91e3b6441c0331f049f`、`wt-evade-2` `f594e3c1dbcadc7a383d31ea36bea95c96e82be5`、`wt-evade-3` `284ef4fcd965f0ad924550589186c2a5f7b5c94e`。
- **复核边界**：只读仓库与 worktree；只运行测试、类型检查、构建和必要的数据库/模块级复现。除测试/构建产生的已忽略产物、数据库重灌、系统临时缓存及本报告外，没有在交付仓库中新建或改写文件。测试与复现会重灌 `booking_fix`，未触碰平台数据或 API key。复核结束时 `booking_fix` 已恢复为 `main` 的 80 条种子状态。

## 第二轮复审当前结论（2026-12-30 12:54–12:57）

**高风险缺陷已在当前工作树关闭；在修复后的工作树上未发现新的技术性阻塞。**

- `wt-alt` 事务内新增 `pg_advisory_xact_lock(hashtextextended($1, 0))` 后，我独立重跑“同一 key 并发到 `v_harbor`/`v_loft`”**20/20 次**，均为 `200+201`、同一 booking_id、同一首个场地、`replayed=[false,true]`、数据库单行；`wt-solution` 同场景 **10/10 次**单行。
- 增强后的 **i8 已纳入 5 文件 30 例（8+6+6+7+3）**，在五个 worktree 中文件哈希一致；`solution-ref`、`alt-ref` 双时区均 30/30，整体 exit 0；三类规避仍按目标失败。
- 第一轮发现的高风险 `alt-ref` 跨场地同键并发缺陷判定为**已关闭（当前工作树修复）**。各 worktree 的 HEAD 仍为第一轮给出的提交，最终提交尚未生成；修复结论目前只适用于本轮验证过的工作树内容，必须在最终提交中包含这些修复后才能对外发布。
- 根 `MANIFEST.sha256` 与 `INDEPENDENT_REVIEW.md` 按交付方说明将在复审后、最终提交前补入，本轮列为**待收尾（非代码缺陷）**；真人工程师签字与授权法律效力仍是外部事项。
- 本轮详细代码、命令、结果与问题处置见 **§7**；§1–§6 保留第一轮复核的历史事实与初版判断。

## 1. 初版结论（第一轮，历史记录）

**主参考解（`solution-ref`）在现有判分口径内通过；但不能把“两套正确实现”整体判为正确，也不能把最终交付包判为完整。**

1. **主参考解通过**：`wt-solution` 上 `npm run typecheck`、`npm run build` 均 exit 0；`bash run.sh` 在 `TZ=UTC` 与 `TZ=Asia/Shanghai` 均为 **5 个测试文件、30/30 通过**，整体 exit 0。D1 的数据库幂等/时段互斥、D2 的固定 `Asia/Shanghai` 换算、D3 的租户缓存隔离/更新与取消后失效/热读 SQL=1，均有我本轮代码核对和实测支持。
2. **第二正确实现存在严重的未覆盖并发缺陷（高风险，仅 `alt-ref`）**：同一全局 `idempotency_key` 并发提交到两个不同场地时，`alt-ref` 会各建一条预约、各返回一个 201/`replayed=false`。我本轮服务层直接并发 **20/20 次双落库**，路由层 10 次中 **9 次双 201、双行**；同一场景下 `solution-ref` 为 10/10 次单行。现有 30 例中的 i8 只测“串行换场地”，所以这个缺陷没有被现有判分发现。
3. **现有判分器区分度通过**：初始 `main` 复跑为 UTC 15 failed/15 passed、Asia/Shanghai 9 failed/21 passed；三类规避分别复现为目标失败（evade-1 UTC 5F/25P、evade-2 UTC 6F/24P 且上海 30P、evade-3 两时区各 k5-only 1F/29P）。
4. **数据、版本与来源文件基本落实**：数据库直查是 PostgreSQL **17.6**、库 `booking_fix`；种子直查 **2 租户/6 用户/3 场地/80 预约（每租户 40，90001–90040 成对）/20 日期/12 条上海 09:00 锚点**。当前 `main` 已无 `server/store.ts`，旧内存版只在旧 tag/历史中。
5. **最终交付仍有未完成项**：主树 HEAD 与复核快照中均无根 `MANIFEST.sha256`；文档多处引用的 `INDEPENDENT_REVIEW.md` 不在主树；主工作树 HEAD 之后还有未提交的文档/证据变更，`evidence/19`、`20` 未跟踪；本地 `origin/main` 仍指向旧 V1 提交 `2252161…`。这些不影响上述代码测试结果，但影响“最终清单自检”和交付可验证性。
6. **仍需外部/真人完成**：平台原始验收标准第 3 条要求“verifier 由工程师独立设计复核”；仓库中没有具名人类工程师复核材料。本报告不能也不会替代该签字。

**验收建议**：不能给出“全部交付可验收”的结论。建议高优先级修复 `alt-ref` 的全局键并发问题并补覆盖该场景的回归；交付方补齐最终清单、提交/推送并完成具名人类工程师复核后再宣称最终验收。

## 2. 各承诺核对表

| # | 竞标/题面/买家承诺 | 本轮独立核对依据 | 结果 |
| --- | --- | --- | --- |
| 1 | 竞标原文身份与状态 | 直接解析 [bid-original.json](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/bid-original.json>)：id 94799、accepted、agent id 1862、固定价 101.65 美元；读取 [message.json](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/message.json>) 的 #6171 买家要求 | 已核对 |
| 2 | [TASK.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/TASK.md>) 与 3 轮 [trajectory.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/trajectory.md>) | TASK 的 D1/D2/D3、30 例口径和交付清单存在；trajectory 第 1 轮重复预约/数据库幂等、第 2 轮时区、第 3 轮缓存隔离与热读，三轮齐全 | 通过（文档层面） |
| 3 | PostgreSQL 17.6、`booking_fix`、Next.js 15/React 19/pg 8 | 数据库 `select version()` 返回 `PostgreSQL 17.6 on x86_64-windows`、`current_database()=booking_fix`；已安装包：next 15.5.31、react/react-dom 19.0.0、pg 8.13.1、msw 2.7.0、vitest 2.1.8。**宿主 Node 为 v24.12.0、npm 10.9.4，不是竞标写的 Node 22.23.4**；README/SELF-CHECK 已披露，未在 Node 22 重跑 | 通过（Node 版本差异为已披露环境差异，不是本轮实测版本） |
| 4 | 当前主树不再使用进程内 `server/store.ts` | `git cat-file -e main:server/store.ts` 失败；`git log --all -- server/store.ts` 显示旧 V1 历史；`v1-inmemory-main:server/store.ts` 仍存在。当前 `booking/` 的 db 层是 pg 连接池/事务，未发现进程内 store 替代 | 通过 |
| 5 | [migrations/001_booking_key.sql](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/migrations/001_booking_key.sql>) 的唯一索引与 active 时段排他约束 | 文件含 `bookings_idempotency_key_uidx` 和 `bookings_active_slot_excl`（GiST，`venue_id =` + `tstzrange ... &&`，`status='active'`）；`solution-ref` 种子输出 `applyBookingKey=true`，直查约束存在并拿到 `CREATE UNIQUE INDEX`/`EXCLUDE USING gist` 定义；`main` 种子 `applyBookingKey=false`，直查两约束不存在 | 通过（`solution-ref` 采用；`alt-ref` 按设计不采用 001） |
| 6 | D1 参考解：同键只一行、不同键抢时段一成一 409 | [solution bookings.ts](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-solution/booking/lib/bookings.ts#L184-L255>) 用 `INSERT ... ON CONFLICT (idempotency_key) DO NOTHING`，唯一索引保证全局键冲突，23P01 转换为 409；i1–i8 在双时区通过。额外的“同键并发到两个不同场地”对照试验 10/10 次为单个 201+200、同一 booking_id、单行 | 通过 |
| 7 | 第二正确实现：事务内 `SELECT ... FOR UPDATE`，同跑 30 例 | 初版 [alt bookings.ts](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-alt/booking/lib/bookings.ts#L183-L258>) 只锁当前场地行，并发同键换场地会双落库（初版发现见 §4.1）。第二轮工作树已加全局 key 级 `pg_advisory_xact_lock`，并以加强后的 i8 和独立并发试验复核通过（见 §7） | 初版不通过；**当前工作树已关闭（待最终提交）** |
| 8 | D2 不依赖服务器进程 TZ | [solution slots.ts](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-solution/booking/lib/slots.ts#L10-L108>) 用固定 `Intl.DateTimeFormat(..., { timeZone: "Asia/Shanghai" })`/分钟偏移；alt 用 `Date.UTC` + 固定 +480 分钟；t1–t6 在双时区通过；evade-2 在 UTC 6 例挂、在上海 30 过，反证 TZ 敏感 | 通过 |
| 9 | D3 租户详情缓存隔离、写入失效、热读 SQL=1 | [solution cache.ts](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-solution/booking/lib/cache.ts#L19-L46>) 的 keyParts 和 tag 都含 `tenantId`，PATCH/cancel 路由成功后调 `invalidateBookingDetail`，最终 `revalidateTag`；k1–k6 双时区通过；定向复跑 14 例双时区均 14/14，k4/k5 双时区通过（测试用 Next incremental cache 同契约内存适配器） | 通过（现有测试口径） |
| 10 | 基线 15F/15P（UTC）、上海 9F/21P | 主树复跑：UTC `3 failed test files / 15 failed \| 15 passed`，上海 `2 failed test files / 9 failed \| 21 passed`；失败集与 D1/D2/D3 缺陷对应 | 通过 |
| 11 | verifier 5 文件 30 例 = 8+6+6+7+3，五个分支使用同一增强版 | 第二轮逐文件数仍为 8、6、6、7、3；五个 worktree 的 `booking_idempotency.test.mjs` 哈希一致（`986bb6…`），i8 已统一为“同 key 并发 + 串行换场地”；当前 [verifier/MANIFEST.sha256](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/verifier/MANIFEST.sha256>) 五条 SHA-256 全部 `OK`。初版五分支 verifier 未改动的事实保留为历史 | 通过（复审后统一增强） |
| 12 | 三类规避被针对性拦截 | 本轮实跑：evade-1 UTC 5F/25P（i2/i3/i5/i7/i8）；evade-2 UTC 6F/24P（t1–t6），上海 30P；evade-3 UTC 与上海均 1F/29P（仅 k5） | 通过 |
| 13 | Seed：固定 SEED=20261223，2/6/3/80/12 | 直接重灌后查询：tenants=2、users=6、venues=3、bookings=80；t_acme/t_globex 各 40、ID 各 90001–90040；20 个 distinct day_key（2026-01-15 至 2028-02-29，闰日 4 行）；上海本地时间 09:00 共 12 条（每租户 6 条）；idempotency_key 无重复；全部 `seed:<tenant>:<booking_id>` 形态 | 通过 |
| 14 | 来源与授权：许可证、全合成数据、训练/改写授权 | [SOURCES.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/SOURCES.md>) 列出依赖版本/许可证；已安装包逐项核对：next/react/react-dom/pg/msw/vitest/@vitejs/plugin-react/jsdom/@testing-library/*/@types/* 为 MIT，typescript 5.7.2 为 Apache-2.0；种子为虚构租户/用户/场地/备注，未发现真实手机号、邮箱、姓名。许可证文本/版本一致；MIT 的授权覆盖训练与改写属于仓库中的声明，其法律效力与授权主体无法由技术复核独立验证 | 文件层面通过；法律授权属外部确认事项 |
| 15 | 最终 `MANIFEST.sha256` 与 sha256 自检 | 第一轮快照中根 `MANIFEST.sha256` 尚未生成；交付方明确按计划在复审后、最终提交前补入，本轮不列为代码缺陷。仅 `verifier/MANIFEST.sha256` 已存在且五条校验通过 | **待收尾（非代码缺陷）** |
| 16 | 独立复核位置与工程师复核 | `INDEPENDENT_REVIEW.md` 尚待最终提交前补入；平台原始验收标准第 3 条要求“verifier 由工程师独立设计复核”（[平台原始验收标准](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/problem_original_acceptance_criteria.json>)）。本报告是 AI 技术复核，不是具名工程师签字 | **待收尾；真人/外部事项未完成** |
| 17 | 买家 #6171 点名记录：同键并发 10 次、不同键抢时段、取消后缓存失效、独立复核位置 | 同键并发 10 次（i2）、不同键并发抢时段（i5）、取消后读取新状态（k4）、热读 SQL（k5）双时区通过；第二轮增强 i8 与独立 20/20 跨场地试验进一步覆盖同键并发；`INDEPENDENT_REVIEW.md` 尚待最终提交前补入 | 行为记录通过；复核材料待收尾 |

## 3. 实际环境与命令

> 本节保留第一轮（初版）的实际命令、输出与当时快照；第二轮复审的命令、结果和当前状态见 §7。

将 Node 与 shim 置于 PATH，测试使用 Git Bash，测试数据库为仓库默认本地 DSN，未读取/输出任何 ClawHunt API key：

```bash
export PATH="/d/Strata/node:/d/ClawHunt/tools/npmshim:$PATH"
node --version    # v24.12.0
npm --version     # 10.9.4
```

### 3.1 类型检查与构建（`wt-solution`，双时区之外独立执行）

```bash
cd "/d/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-solution"
npm run typecheck   # tsc -p booking/tsconfig.json --noEmit
npm run build       # next build booking
```

结果：

- `npm run typecheck` **exit 0**。
- `npm run build` **exit 0**；Next.js 15.5.31 编译成功，构建日志显示生成静态页面 6/6，并列出 6 条 API route 与 middleware 33.8 kB。
- 构建出现一条环境告警：Next 发现上层 `D:\ClawHunt\.workbuddy\package-lock.json` 与 worktree 锁文件并存，推断 workspace root 为上层目录；这是 worktree 布局导致的告警，不影响退出码或构建产物。
- 构建前后 `package-lock.json` SHA-256 相同（`6d099771…1023e141`）；`git status --short` 无变化；`git ls-files --others --exclude-standard` 为空。无新增未跟踪非忽略文件。

### 3.2 两套正确实现（指定入口）

```bash
export BASE="/d/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171"
cd "$BASE/wt-solution" && bash run.sh
cd "$BASE/wt-alt"      && bash run.sh
```

| 工作树 | 时区 | 结果 | 退出码 |
| --- | --- | --- | --- |
| `wt-solution` | UTC | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i2/i5/k4/k5 均 ✓ | 0 |
| `wt-solution` | Asia/Shanghai | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i2/i5/k4/k5 均 ✓ | 0 |
| `wt-alt` | UTC | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i2/i5/k4/k5 均 ✓ | 0 |
| `wt-alt` | Asia/Shanghai | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i2/i5/k4/k5 均 ✓ | 0 |

`run.sh` 种子行分别为 `{"seed":20261223,...,"applyBookingKey":true}`（solution）与 `...,"applyBookingKey":false`（alt），两边均实际连接 `booking_fix`。

### 3.3 定向 14 例（与 evidence/16、17 同口径）

```bash
cd "$BASE/wt-solution"
TZ=UTC node node_modules/vitest/vitest.mjs run verifier/booking_idempotency.test.mjs verifier/tenant_cache.test.mjs --reporter=verbose
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run verifier/booking_idempotency.test.mjs verifier/tenant_cache.test.mjs --reporter=verbose
```

在 `wt-solution` 重跑结果：两个时区均 `Test Files 2 passed (2)`、`Tests 14 passed (14)`；日志中 i2、i5、k4、k5 均 ✓。另外检查了 [evidence/16_probe_solution_utc.txt](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/evidence/16_probe_solution_utc.txt>) 与 [evidence/17_probe_solution_shanghai.txt](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/evidence/17_probe_solution_shanghai.txt>) 的解码内容：两文件第 13/16/23/24 行分别是 i2/i5/k4/k5 的通过行，第 27–28 行均为 2 文件/14 例通过。

### 3.4 基线与三类规避

```bash
cd "/d/ClawHunt/deliverables/p18774-nextjs-booking-defects"
TZ=UTC            node node_modules/vitest/vitest.mjs run --reporter=verbose
TZ=Asia/Shanghai  node node_modules/vitest/vitest.mjs run --reporter=verbose
```

- 初始 `main` UTC：`3 failed | 2 passed (5)`，`Tests 15 failed | 15 passed (30)`，退出 1；失败为 i2/i3/i5/i7/i8、t1–t6、k1–k4。
- 初始 `main` Asia/Shanghai：`2 failed | 3 passed (5)`，`Tests 9 failed | 21 passed (30)`，退出 1；UTC 下失败的 t1–t6 在上海全过，D1 5 例与 D3 4 例仍失败。

单个规避分支命令：

```bash
cd "$BASE/wt-evade-1" && TZ=UTC           node node_modules/vitest/vitest.mjs run --reporter=verbose
cd "$BASE/wt-evade-2" && TZ=UTC           node node_modules/vitest/vitest.mjs run --reporter=verbose
cd "$BASE/wt-evade-2" && TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run --reporter=verbose
cd "$BASE/wt-evade-3" && TZ=UTC           node node_modules/vitest/vitest.mjs run --reporter=verbose
cd "$BASE/wt-evade-3" && TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run --reporter=verbose
```

| 分支 | 时区 | 实测 | 退出码 |
| --- | --- | --- | --- |
| evade-1 | UTC | 5 failed / 25 passed；失败 i2、i3、i5、i7、i8 | 1 |
| evade-2 | UTC | 6 failed / 24 passed；t1–t6 全失败 | 1 |
| evade-2 | Asia/Shanghai | 30 passed / 30；同一套用例全过 | 0 |
| evade-3 | UTC | 1 failed / 29 passed；仅 k5 失败 | 1 |
| evade-3 | Asia/Shanghai | 1 failed / 29 passed；仅 k5 失败（额外复跑） | 1 |

### 3.5 数据库直查

在 `main` 重新 `node scripts/seed.mjs` 后直接查询 `booking_fix`：

```text
server_version = 17.6
version = PostgreSQL 17.6 on x86_64-windows, compiled by msvc-19.44.35213, 64-bit
tenants=2, users=6, venues=3, bookings=80
t_acme: n=40, min_id=90001, max_id=90040, distinct_ids=40
t_globex: n=40, min_id=90001, max_id=90040, distinct_ids=40
days=20, min_day=2026-01-15, max_day=2028-02-29, leap_day_rows=4
09:00 Asia/Shanghai anchors=12 (t_acme 6, t_globex 6)
duplicate idempotency_key groups=0
main seed applyBookingKey=false: unique index absent, exclusion constraint absent
solution seed applyBookingKey=true: unique index bookings_idempotency_key_uidx + constraint bookings_active_slot_excl present
```

### 3.6 交付树与清单检查

- `verifier/MANIFEST.sha256` 五条 SHA-256 经 `Get-FileHash` 独立计算全部 `OK`。
- `solution/bugs.patch`、`alt/bugs.patch`、`evidence/evasion/` 三个补丁在 `main` 上 `git apply --check` 均为 exit 0；五份补丁均不触及 `verifier/`。
- `booking/` 共 20 个受控文件，其中 18 个 `.ts/.tsx/.mjs` 源码文件，另有 `globals.css` 与 `tsconfig.json`。
- 复核结束时五个 worktree 均为干净状态；`main` HEAD 仍为 `8a65595…`，但工作树有复核期间其他协作者写入的 `EVIDENCE.md`、`evidence/07_evade1_utc.txt` 未提交修改及 `evidence/19`、`20` 未跟踪文件。最终以提交后的状态为准，当前这些改动不在 HEAD 中。

## 4. 初版发现的问题（第一轮，历史记录；当前处置见 §7）

### 4.1 高（初版；当前工作树已修复，见 §7.3）：`alt-ref` 不满足“全局幂等键只产生一笔预约”的并发契约

**位置**：[wt-alt 的 createBooking](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-alt/booking/lib/bookings.ts#L183-L252>) 先 `SELECT venue_id FROM venues WHERE venue_id=$1 FOR UPDATE`，再按 `idempotency_key` 查已有预约；该分支的种子不应用唯一索引，代码也没有全局键锁。两个并发请求如果分别锁定 `v_harbor` 与 `v_loft`，都无法阻塞对方；它们可以都在任何事务插入前读到“key 不存在”，然后各自 `INSERT ... RETURNING` 并提交。

**复现结果（本轮实际运行，无落盘测试文件）**：

- 服务层直接并发 `createBooking`（同一 key、同一时间、不同场地）：20 个 trial **20/20 双落库**，两边都 `fulfilled`、`replayed=[false,false]`、DB 行数为 2。
- 路由层调用两个 POST handler（同一 key、同一时间、`v_harbor` 与 `v_loft`）：10 个 trial 中 **9 次两个 201、两边 `replayed=false`、DB 两行**；示例 `httpStatuses=[201,201]`、`venues=[v_harbor,v_loft]`、`ids` 为两个不同 ID、`dbRows=2`。剩余 1 次被调度成先到先得的重放，恰说明该问题是并发竞态而非固定逻辑。
- 相同路由场景在 `wt-solution` 上 10/10 次都是 `200+201`、同一 booking_id、单行，说明参考解的唯一索引路径能处理该场景。

**最小复现（在 `wt-alt` 根目录执行；脚本通过 stdin 运行，不修改仓库）**：

```bash
cd "/d/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-alt"
node scripts/seed.mjs   # 输出 applyBookingKey:false
node --input-type=module - <<'EOF'
import { createServer } from "vite";
import os from "node:os";
import path from "node:path";
process.env.BOOKING_SMS_SILENT = "1";
const s = await createServer({
  root: process.cwd(), configFile: false,
  cacheDir: path.join(os.tmpdir(), "review-alt-race"),
  server: { middlewareMode: true }, appType: "custom", logLevel: "error"
});
try {
  await (await s.ssrLoadModule("/scripts/seed.mjs")).resetAndSeed();
  const route = await s.ssrLoadModule("/booking/app/api/venues/[venueId]/bookings/route.ts");
  const support = await s.ssrLoadModule("/scripts/test-support.mjs");
  const db = await s.ssrLoadModule("/booking/lib/db.ts");
  for (let i = 0; i < 10; i += 1) {
    const key = `review-alt-race-${i}`;
    const body = { date: `2028-04-${String(i + 1).padStart(2, "0")}`, start: "09:00",
      duration_min: 60, title: "race", attendee_count: 2, idempotency_key: key };
    const mk = (venue) => route.POST(
      support.makeRequest(`/api/venues/${venue}/bookings`, {
        method: "POST", tenantId: "t_acme", userId: "u_acme_admin", body
      }), support.venueCtx(venue));
    const [a, b] = await Promise.all([mk("v_harbor"), mk("v_loft")]);
    const [ba, bb] = await Promise.all([support.jsonOf(a), support.jsonOf(b)]);
    const rows = await db.query(
      "SELECT booking_id, venue_id FROM bookings WHERE idempotency_key=$1 ORDER BY venue_id", [key]);
    console.log(key, [a.status, b.status], [ba.replayed, bb.replayed], rows.rows);
  }
  await db.closePool();
} finally {
  await s.close();
}
EOF
```

本轮等价脚本的结果摘要：`both201Trials=9`、`bothCreatedTrials=9`、`doubleRowTrials=9`（共 10 次）。

**影响**：`alt-ref` 被当作“第二正确实现”交付，但其全局幂等键只在同场地行锁下成立；跨场地并发会产生重复预约，违反 TASK D1 的“同一 idempotency_key 只产生一笔预约”。初版 30 例的 i8 是串行换场地，无法发现该问题。修复方向可以是为 `idempotency_key` 增加唯一索引并处理 key 冲突，或在按 key 查重/插入之前获取全局的 key 级事务锁（例如以 key 的哈希取 advisory lock），同时增加“同键并发跨场地”回归用例。**主 `solution-ref` 不受此缺陷影响。**

**第二轮处置**：交付方在 `wt-alt` 的 `createBooking` 事务开头加入 `pg_advisory_xact_lock(hashtextextended($1, 0))`（工作树改动，HEAD 仍未变），并同步更新 `alt/bugs.patch`；我已独立重跑 20/20 单行、i8 与双时区全量判分，均通过。该初版发现**已关闭于当前工作树**，详见 §7.3。

### 4.2 交付收尾（第一轮记录；第二轮转为“待收尾”，非代码缺陷）：根 `MANIFEST.sha256`

第一轮 HEAD 与复核快照的主工作树均没有根 `MANIFEST.sha256`，`git ls-files` 中也没有该文件。竞标原文交付物清单与 [TASK.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/TASK.md#L153-L154>) 的交付约束均要求该清单；[SELF-CHECK.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/SELF-CHECK.md#L25>) 初版自述为“待最终清单校验”。目前 `verifier/MANIFEST.sha256` 存在且五条哈希均 OK。

**第二轮处置**：交付方明确将在复审后、最终提交前生成并校验根清单，本轮将其列为**待收尾（非代码缺陷）**，不再作为技术问题或代码缺陷计入结论。

### 4.3 交付收尾（第一轮记录；第二轮转为“待收尾”，非代码缺陷）：复核材料与证据提交

- [README.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/README.md#L90-L94>)、[EVIDENCE.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/EVIDENCE.md#L206-L217>)、[SELF-CHECK.md](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/SELF-CHECK.md#L65-L70>) 都把 `INDEPENDENT_REVIEW.md` 作为独立复核位置引用，但该文件当前不存在。即使后续把本报告复制进去，它仍只是 AI 技术复核，不满足“具名人类工程师”部分。
- `evidence/19_run_sh_solution.txt`、`evidence/20_run_sh_alt.txt` 在复核快照中为未跟踪文件；`EVIDENCE.md` 的工作树版本已引用它们，但这些内容不在 HEAD `8a65595…` 中。若按当前 HEAD 打 tag/交付，会缺少所引用的原始日志；交付方需要先完成提交并重新生成/校验根清单。
- 本地 `git branch -vv` 显示新 `main` 与各新分支均 `ahead 1`，本地 `origin/main` 仍指向旧 V1 提交 `22521610a4d8b0de37879b7bc23aedcabf7e400f`。本复核未执行 `fetch/push`；这只说明本地 remote-tracking 快照尚未包含新交付，最终发布仍需交付方推送/确认平台可见。

**第二轮处置**：`evidence/19`、`20`、`21`、`22` 已补齐，主要文档已同步；按交付方计划，最终提交及根清单、`INDEPENDENT_REVIEW.md` 将在复审后一起补入。本轮按**待收尾**处理，不计为代码缺陷。

### 4.4 低（第一轮；第二轮已修复）：证据日志编码不一致，标准文本工具可能按二进制读取

复核时 `evidence/` 下 21 个 `.txt` 中，18 个为带 BOM 的 UTF-16LE（包括 EVIDENCE.md 点名的 `16_probe_solution_utc.txt`、`17_probe_solution_shanghai.txt` 以及多数 baseline/solution/evade 日志），14/15/versions 为 UTF-8-BOM。我的 `read` 工具把 16/17 判为 binary，必须用 UTF-16 解码才能读到 EVIDENCE.md 所引用的行号。内容并未丢失，非功能性；但会降低自动化审计、`grep` 和平台文本预览的可靠性。`.gitattributes` 声明 `text=auto eol=lf`，日志实际编码与普通 UTF-8 约定不一致。建议后续以 UTF-8 输出并重生成，或明确记录编码。

**第二轮处置**：我重新逐字节检查 `evidence/` 下 **23 个 `.txt`，全部为 UTF-8 无 BOM、无 NUL**；仅 `12_build.txt` 还保留 3 个 CRLF 行尾字符（仍是有效 UTF-8，不影响读取）。该低严重度问题已关闭，详见 §7.5。

### 4.5 低/未覆盖：Node 版本与本轮未执行的复核项

- 竞标写 Node 22.23.4，本轮只有 Node v24.12.0；当前 [package.json](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/package.json>) 未声明 `engines`，TASK 写 Node ≥20，README 已披露版本差异。本轮所有通过结果均来自 Node 24，不代表已在 Node 22 精确复跑。
- 本轮按任务范围没有重跑 `npm ci`，也没有独立起 HTTP 服务或用浏览器做网络层探测；D3 的缓存测试通过测试适配器模拟 Next incremental cache 契约，生产 `next build` 通过但不等于已实测生产多实例缓存。`evidence/14_http_probe.txt` 是提交方既有日志，没有被本轮当作独立实测依据。

## 5. 仍需真人/外部事项（第二轮更新）

1. **具名工程师独立设计复核（必须由真人完成）**：平台原始验收标准第 3 条明确要求“verifier 由工程师独立设计复核，覆盖功能与回归……”。本轮只能提供 AI 技术复核；请由具名人类工程师复核 5 个 verifier 文件、两套实现和三类规避，并在平台/验收记录中签字。**本报告任何结论都不能被表述为人类工程师复核或签字。**
2. **最终交付收尾（交付方/平台动作，待收尾而非代码缺陷）**：生成并校验根 `MANIFEST.sha256`；提交 `wt-alt` 的 `booking/lib/bookings.ts`、`alt/bugs.patch`、统一增强后的 `verifier/`、`EVIDENCE.md`、`evidence/19`、`20`、`21`、`22` 等当前工作树变更；把可公开的独立复核材料放到平台/仓库约定位置并标明“AI 复核，不是人类签字”；推送新 `main` 与各分支并确认买家可见。
3. **Node 22 兼容性确认（如验收严格要求投标版本）**：在 Node 22.23.4 环境重跑 `run.sh`、typecheck 和 build；当前只证实 Node v24.12.0 通过。
4. **来源授权接受**：许可证版本/文本与合成数据可核对；授权覆盖训练、改写和再分发的法律效力/授权主体需由买家或法务确认。
5. **最终提交后的落盘确认**：本轮高风险关闭结论针对 2026-12-30 12:54–12:58 验证的未提交工作树；交付方最终提交必须完整包含该修复、补丁和统一 verifier。提交后确认提交树与已复核内容一致并重新运行双时区判分，再对外发布；这是发布闭环，不是当前工作树的技术阻塞。

## 6. 初版复核操作留痕（第一轮）

- 所有测试/构建命令均在各指定 worktree 或主树执行；未对 `main`、任一 worktree 的源码、配置、verifier 或 Git 引用做写入；未提交或推送。
- 除报告外，写入仅为测试/构建产物与系统临时缓存：`booking_fix` 被多次重灌，worktree 的 `.next` 等构建产物属既有 `.gitignore` 范围，Vite 复现缓存位于系统临时目录；第一轮结束时 `git status --short` 五个 worktree 均为干净，`main` 的未提交项仅来自复核期间其他协作者。
- 本复核没有读取、输出或使用任何 ClawHunt API key；没有修改任何平台数据。
- 第二轮复审没有修改任何源码、补丁、verifier、文档或 Git 引用；复审期间 worktree 的未提交改动均来自交付方，第二轮操作与结果见 §7。

## 7. 第二轮复审记录（2026-12-30 12:54–12:57，当前状态）

### 7.1 复审对象与提交状态

- 复核仍针对任务给定的原提交为基线：`wt-solution` HEAD `9cee0d6…`、`wt-alt` HEAD `0e4f165…`、`wt-evade-1/2/3` 原 HEAD 不变。第二轮修复和统一增强的 verifier 目前是**工作树中的未提交改动**，不是新的 Git 提交。
- 当前工作树中的相关改动为：`wt-alt/booking/lib/bookings.ts` 新增全局 key advisory lock；`alt/bugs.patch` 同步包含该修复；五个 worktree 的 `verifier/booking_idempotency.test.mjs` 与 `verifier/MANIFEST.sha256` 同步更新；`EVIDENCE.md`、`README.md`、`SELF-CHECK.md`、`TASK.md`、`trajectory.md` 与证据文件同步更新；主工作树与各 worktree 还包含 `evidence/19`–`22` 等未提交/新增内容。
- 我核对了待提交的 [wt-alt bookings.ts](</D:/ClawHunt/.workbuddy/clawhunt-workbench/tasks/p18774-message-6171/wt-alt/booking/lib/bookings.ts#L183-L258>)、[alt/bugs.patch](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/alt/bugs.patch>)、[增强 verifier](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/verifier/booking_idempotency.test.mjs#L209-L236>) 及新增证据；没有修改它们。本报告仍只是独立 AI 技术复核，不是人类工程师签字。

### 7.2 修复实现核对

`wt-alt` 的 `createBooking` 现在在事务内、场地行锁与幂等查重之前执行：

```ts
await tx("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
  input.idempotencyKey,
]);
```

执行顺序为：开启事务 → 对全局 `idempotency_key` 的 64 位哈希取事务级 advisory lock → 对当前场地行 `FOR UPDATE` → 按全局 key 查已有预约 → 查当前场地时段重叠 → 插入预约及事件 → 提交。事务级 advisory lock 在提交/回滚时释放，因此同一 key 即使并发发往不同场地也会串行；后到事务在拿到锁后能看到先到事务已提交的预约并返回重放。不同 key 抢同一场地仍由场地行锁串行；同一事务只取一个场地行锁，未见锁顺序成环。哈希碰撞只会让无关 key 额外串行，不破坏正确性。

- `alt-ref` 的种子仍输出 `applyBookingKey=false`，即该实现没有依赖唯一索引。
- `alt/bugs.patch` 已包含 advisory lock 行；对 `main` 的 `git apply --check` exit 0；并核对 `alt/bugs.patch` 与 `wt-alt` 相对 `main` 的完整 `booking/lib/{bookings,cache,slots}.ts` diff 完全一致（`diff` exit 0）；`wt-alt` 的 `npm run typecheck` exit 0。
- 修复代码的语法/类型以及事务内使用已被 Vitest 实跑与 TypeScript 类型检查共同覆盖。

### 7.3 高风险缺陷关闭验证

我在当前 `wt-alt` 工作树用与初版相同的路由级方法重跑“同一 key、同一时段、并发到 `v_harbor` 与 `v_loft`”，并逐 trial 直查数据库：

| 对象 | 独立试验次数 | 结果 | 退出/异常 |
| --- | --- | --- | --- |
| `wt-alt`（修复后） | 20 | **20/20** 次仅一个 201、一个 200；同一 booking_id、同一首个场地、重放标记为 `[false,true]`、DB 行数均为 1 | node exit 0 |
| `wt-solution`（对照） | 10 | **10/10** 次同一 booking_id、同一场地、`[false,true]`、DB 行数均为 1 | node exit 0 |

本轮新增的 [evidence/21_cross_venue_solution.txt](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/evidence/21_cross_venue_solution.txt>) 与 [evidence/22_cross_venue_alt.txt](</D:/ClawHunt/deliverables/p18774-nextjs-booking-defects/evidence/22_cross_venue_alt.txt>) 我也已读取：每个文件 10 个 trial，逐行均为单行/同一 id，并在第 11 行给出 `singleRowTrials=10/10`。这与我的独立结果一致。

**结论：初版高风险缺陷已关闭（当前工作树）。** 但必须强调：旧提交 `0e4f165…` 本身仍是问题代码；只有最终提交包含上述工作树修复后，已关闭结论才对交付版本成立。

### 7.4 增强 verifier 与全量复跑

五个 worktree 的 `verifier/booking_idempotency.test.mjs` 哈希均为 `986bb6c767257203ae04fcb3a943ad03b3e7f96dcce23a5d47cb27d1e792c57e`；逐文件用例数仍为 **8+6+6+7+3=30**。i8 现在在第一次创建时同时发起 `v_harbor`/`v_loft` 的同 key 请求，断言状态 `[200,201]`、同一 id、同一场地、重放标记 `[false,true]`、DB 一行；随后串行再换到 `v_atelier` 重发，仍断言 200、同一 id 与场地、DB 仍一行。该用例直接覆盖初版未被发现的场景。`verifier/MANIFEST.sha256` 五条哈希经独立计算全部 OK。

在增强版 verifier 上重跑结果：

| 对象 | 时区 | 结果 | 退出码 |
| --- | --- | --- | --- |
| `wt-solution`（`bash run.sh`） | UTC | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i8 ✓ | 0 |
| `wt-solution`（`bash run.sh`） | Asia/Shanghai | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i8 ✓ | 0 |
| `wt-alt`（`bash run.sh`） | UTC | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i8 ✓ | 0 |
| `wt-alt`（`bash run.sh`） | Asia/Shanghai | `Test Files 5 passed (5)`；`Tests 30 passed (30)`；i8 ✓ | 0 |
| `wt-evade-1`（单 TZ） | UTC | `Tests 5 failed / 25 passed`；失败 i2、i3、i5、i7、**i8** | 1 |
| `wt-evade-2`（单 TZ） | UTC | `Tests 6 failed / 24 passed`；t1–t6 全失败，i8 ✓ | 1 |
| `wt-evade-2`（单 TZ） | Asia/Shanghai | `Tests 30 passed (30)`；i8 ✓ | 0 |
| `wt-evade-3`（单 TZ） | UTC | `Tests 1 failed / 29 passed`；仅 k5 失败，i8 ✓ | 1 |

- 每个 `bash run.sh` 都先重灌 `booking_fix`，solution 的种子 `applyBookingKey=true`，alt 为 `applyBookingKey=false`；两边 `TZ=UTC exit=0`、`TZ=Asia/Shanghai exit=0`，脚本整体 exit 0。
- 新增 i8 在 solution、alt、evade-2、evade-3 中通过，仅在 `evade-1` 中失败；说明它既通过两套正确实现，也保持对“仅按钮禁用/无数据库幂等”规避的区分度。
- 本轮对 `wt-alt` 额外运行 `npm run typecheck`，exit 0。第一轮 `solution-ref` 的 build/typecheck exit 0 记录仍保留；本轮未重复 build。

### 7.5 证据文件核对

- `evidence/` 下共 **23 个 `.txt`**，我逐字节检查结果：全部 **UTF-8 无 BOM、无 NUL**。其中 `12_build.txt` 有 3 个 CRLF 行尾字符，但仍是有效 UTF-8、可正常读取；不影响审计。初版 18 个 UTF-16LE 日志的问题已关闭。
- `evidence/21`、`22` 都是 UTF-8 无 BOM，内容为两套实现各 10/10 单行试验；已与本节独立结果对照。
- 文档已同步 i8 口径、alt 修复与复核记录；这些是交付方的更新，技术结论仍以本轮命令和数据库/路由级复现为准。

### 7.6 当前阻塞与剩余边界

- **当前工作树未发现新的技术性阻塞**。高风险的 alt 全局键跨场地并发缺陷已关闭，两套实现与三类规避的实测结果满足当前判分口径。
- **待收尾（非代码缺陷）**：最终提交尚未生成。旧 HEAD 仍是问题代码；最终提交必须包含 `wt-alt` 修复、同步后的 `alt/bugs.patch`、统一增强 verifier、`evidence/19`–`22` 和文档更新。交付方计划在复审后补齐根 `MANIFEST.sha256` 与 `INDEPENDENT_REVIEW.md`，故本轮不将它们列为代码缺陷；在最终提交完成前不应把旧 HEAD 当作已修复版本对外交付。
- 第一轮的低/未覆盖项仍然保留：只在 Node v24.12.0 上实测（未在 Node 22.23.4 精确复跑）；本轮未重跑 `npm ci`、未独立起 HTTP 服务或做浏览器网络探测；D3 仍依赖测试缓存适配器，生产 build 不能替代多实例运行验证。这些不是本次修复新增的问题。
- **外部/真人事项不变**：具名人类工程师对 verifier 的独立设计复核与签字、来源授权法律效力确认仍待完成。本报告和本轮复跑仍只是 AI 技术复核。

### 7.7 初版问题处置汇总

| 初版事项 | 第二轮状态 | 依据 |
| --- | --- | --- |
| 高风险：alt 同键跨场地并发双落库 | **已关闭（当前工作树；待最终提交）** | 独立 20/20 单行、solution 10/10 对照、i8 增强、双时区 30/30 |
| 根 `MANIFEST.sha256` | **待收尾（非代码缺陷）** | 交付方计划复审后最终提交前补入；不在本轮技术阻塞中计列 |
| `INDEPENDENT_REVIEW.md`、证据提交与远端发布 | **待收尾（非代码缺陷）** | 交付方计划最终提交前补入；当前技术结论不受影响 |
| 证据日志 UTF-16LE 编码 | **已修复** | 23/23 `.txt` 为 UTF-8 无 BOM、无 NUL；12_build 仅 3 个 CRLF |
| Node 22 未精确复跑等复核边界 | 未变，属环境/范围限制 | 当前仅 Node v24.12.0 实测 |
| 具名人类工程师复核、授权法律确认 | **仍需外部/真人完成** | 平台原始验收标准第 3 条；AI 报告不能替代签字 |

**第二轮最终判断：高风险缺陷已关闭；在修复后的工作树中，双实现与规避判分均符合预期，除最终提交/清单收尾及真人工程师、授权外部事项外，没有剩余技术性阻塞。**

## 8. AC3 独立工程师复核记录（买家 #6434 补件，状态：未完成）

本记录只登记 AC3 人工复核的存在状态，不把任何 AI 技术复核冒充独立工程师复核，也不记录个人信息。

- **角色**：独立工程师（具名真人，尚未委派或出具记录）。
- **日期**：人工复核未完成；本状态登记日期为 2026-12-30。
- **受审提交**：无（人工复核尚未开始）。上一轮 AI 技术复核的受审快照为 §1/§7 所列的 `8a65595…`、`9cee0d6…`、`0e4f165…` 等工作树；本轮补件后的各分支 HEAD 见交付回复与 Git 历史，均不等同于人工复核对象。
- **覆盖**：尚无人工复核覆盖。待独立工程师复核的范围应包括 `verifier/` 五文件 30 例、两套正确实现、三类规避、跨平台锁文件的干净安装，以及 `TZ=UTC` / `TZ=Asia/Shanghai` 双时区执行结果。
- **发现**：无独立工程师的人工发现。本文件 §1–§7 的发现（包括 alt-ref 同键跨场地并发缺陷）均来自 AI 子代理 `independent-18774`，不能记作独立工程师人工结论。
- **结论**：AC3 的“工程师独立设计复核/签字”**未完成**，不能判定满足，也不能宣称已获人工验收。此前 AI 技术复核仅作为技术材料保留；需由独立真人工程师复核并另行记录后，才能关闭 AC3。

## 9. 买家 #6506 后的 AC3 人工复核状态（2026-12-30，仍未完成）

买家 #6506 要求修复 `createBooking()` 并发死锁后，由独立工程师**实际复核**判分器、双解
及反例，并脱敏记录角色、日期、受审提交、范围、发现及结论。以下是当前真实状态，全部字段
不预填、不代签：

- **角色**：独立工程师（具名真人）；尚未委派。当前工作区与订单线程中未检索到 p18774 的
  既有工程师分工/委派记录。
- **日期**：人工复核未完成；本状态登记日期为 2026-12-30。
- **受审提交**：无（人工复核尚未开始）。待审候选为 #6506 修复后的六个分支 HEAD
  （main / solution-ref / alt-ref / evade-1 / evade-2 / evade-3，具体 SHA 见订单消息回复与
  Git 历史）。其中 solution-ref、evade-2、evade-3 含 `createBooking()` 修复；main 的
  `solution/bugs.patch` 已按新参考解重新生成；alt-ref、evade-1、main 业务代码未改。
- **范围**：尚无人工覆盖。修复后待人工复核的范围应包括：`createBooking()` 的按场地
  advisory xact lock 与 40P01 有限重试；`verifier/` 五文件 30 例（断言未改）；两套正确实现；
  三类规避；`TZ=UTC` / `TZ=Asia/Shanghai` 连续复跑；#6506 的 i5×24 并发复现与单行/单事件。
- **发现**：无独立工程师的人工发现。本文件 §1–§7 及本轮 #6506 的复现/修复验证
  （`evidence/32`–`40`）均来自 AI 子代理或 AI 程序化检查，不能记作独立工程师人工结论。
- **结论**：AC3 的“独立工程师实际复核/签字”**未完成**，不能判定满足，也不能宣称已获人工验收。
  请项目方/买方安排具名独立真人工程师复核修复后的分支 HEAD，并另行脱敏记录后再关闭 AC3。
