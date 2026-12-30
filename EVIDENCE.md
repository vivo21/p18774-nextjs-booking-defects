# 证据台账（18774 数据库版）

本文件只记录本次实际执行过的命令、原始输出位置与结论。原始日志在 `evidence/`，
测试断言在 `verifier/`，代码与迁移在 `booking/` 与 `migrations/`。
所有判分都连接真实 PostgreSQL 17.6；没有内存 store 替代。

## 1. 环境与版本

命令：

```bash
node --version
npm --version
psql -h 127.0.0.1 -p 5433 -U postgres -d booking_fix -Atc "select version()"
node -e "for (const p of ['next','react','react-dom','pg','msw','vitest','typescript']) { const j=require('./node_modules/'+p+'/package.json'); console.log(p, j.version, j.license) }"
```

实际输出见 `evidence/versions.txt`（第 1–15 行）：

- Node v24.12.0、npm 10.9.4；买家 #6434 的空缓存安装另使用 npm 11.21.3，两版本均实测；
- PostgreSQL 17.6 on x86_64-windows；
- next 15.5.31 (MIT)、react/react-dom 19.0.0 (MIT)、pg 8.13.1 (MIT)、
  msw 2.7.0 (MIT)、vitest 2.1.8 (MIT)、typescript 5.7.2 (Apache-2.0)、
  jsdom 26.0.0、@testing-library/react 16.1.0 等。

说明：原竞标记录中的 Node 22.23.4 是投标当时环境；本次宿主实际提供并用于全部实跑的
Node 是 v24.12.0，此处以 `node --version` 原始输出为准，不照抄旧数字。
PostgreSQL 为签约的 17.6。锁文件与依赖已通过 `npm install` 同步，Next 构建无告警。

## 2. 数据库初始化、迁移与种子

命令：

```bash
node scripts/seed.mjs
psql -h 127.0.0.1 -p 5433 -U postgres -d booking_fix -Atc \
  "select count(*) from tenants; select count(*) from venues; select count(*) from users; select count(*) from bookings; select count(*) from bookings where status='active'; select count(*) from bookings where to_char(start_utc at time zone 'Asia/Shanghai','HH:MI')='09:00';"
```

实际输出见 `evidence/15_seed_audit.txt`（第 1–9 行）：

```text
{"seed":20261223,"tenants":2,"venues":3,"users":6,"bookings":80,"days":20,"start_0900_rows":12,"applyBookingKey":false}
tenants=2
venues=3
users=6
bookings=80
active=80
start_09_local=12
```

`scripts/seed.mjs` 固定 `SEED=20261223`，生成 2 租户、6 用户、3 场地、80 条预约
（每租户 40 条，`booking_id` 90001..90040 在租户间成对出现），其中 12 条为
Asia/Shanghai 09:00 锚点；20 个日期覆盖 2026-01-15 至 2028-02-29（闰日）。
`migrations/000_schema.sql` 建真实表、序列与索引；`migrations/001_booking_key.sql`
包含参考解的唯一索引 `bookings_idempotency_key_uidx` 与 active 时段 GiST
排他约束 `bookings_active_slot_excl`。

## 3. 构建、类型检查与独立起服

命令：

```bash
npm run typecheck
npm run build
node scripts/seed.mjs
npm run start -- --port 3120
```

实际结果：

- `npm run typecheck`：exit 0，见 `evidence/13_typecheck.txt`（第 1–2 行）；
- `npm run build`：Next 15.5.31 编译成功，6 个静态页面与 6 组 API route 生成，
  middleware 34 kB，exit 0，见 `evidence/12_build.txt`（第 1–30 行）；
- 独立起服 `http://127.0.0.1:3120` 后实际请求：
  `GET /api/tenants` → HTTP 200，返回 2 租户；
  `POST /api/venues/v_harbor/bookings` → HTTP 201，`booking_id=90041`、
  `start_utc=2027-07-15T01:00:00.000Z`、`start_local=09:00`；
  `GET /api/bookings/90041` → HTTP 200；
  `POST /api/bookings/90041/cancel` → HTTP 200，`status=cancelled`、`version=2`。
  完整原始响应见 `evidence/14_http_probe.txt`（第 1–9 行）。

## 4. 基线判分（`main`，初始 workspace）

命令：

```bash
TZ=UTC node node_modules/vitest/vitest.mjs run --reporter=verbose
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run --reporter=verbose
```

实际结果：

- `TZ=UTC`：`Test Files 3 failed | 2 passed (5)`，`Tests 15 failed | 15 passed (30)`，
  见 `evidence/01_baseline_utc.txt` 第 314–315 行。失败集：
  D1 的 i2/i3/i5/i7/i8（5 例）、D2 的 t1..t6（6 例）、D3 的 k1..k4（4 例）。
  i2 实测并发行数 2，见同文件第 53–72 行的断言失败；
  i5 实测两个请求都 201，见第 91–108 行。
- `TZ=Asia/Shanghai`：`Tests 9 failed | 21 passed (30)`，
  见 `evidence/02_baseline_shanghai.txt` 第 212–213 行。
  此时 D2 的 6 例恰好通过，D1 5 例 + D3 4 例仍失败——这正是“只在一个 TZ 下看”
  会漏掉时区缺陷的反证。

根入口 `bash run.sh` 也已实跑：种子成功，UTC 15 failed / 15 passed，
Asia/Shanghai 9 failed / 21 passed，脚本按设计 exit 1；
原始输出见 `evidence/18_run_sh_baseline.txt`。

## 5. 参考解（`solution-ref`）与买家关注的记录

实现要点：`solution/bugs.patch` 改 `booking/lib/bookings.ts` 为
`INSERT ... ON CONFLICT (idempotency_key) DO NOTHING`，
由 `migrations/001_booking_key.sql` 提供唯一索引与 active 时段 GiST 排他约束；
`booking/lib/slots.ts` 用 `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" })`
与分钟偏移换算；`booking/lib/cache.ts` 的 keyParts/tag 加入 tenantId，
`invalidateBookingDetail()` 调 `revalidateTag`。

命令：

```bash
TZ=UTC node node_modules/vitest/vitest.mjs run --reporter=verbose
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run --reporter=verbose
```

实际结果（`evidence/03_solution_utc.txt`、`evidence/04_solution_shanghai.txt`）：

- 两个时区均 `Test Files 5 passed (5)`、`Tests 30 passed (30)`，分别见各文件第 36–37 行；
- `i2` 两时区均通过（各第 6 行）：同 key 并发 10 次只落 1 行、只写 1 条
  `booking_created` 事件、所有响应同一 `booking_id`；
- `i5` 两时区均通过（各第 9 行）：不同 key 并发抢同一时段，恰好 1 个 201、
  1 个 409 `booking_overlap`，只落 1 行；
- `k4` 两时区均通过（各第 16 行）：先读详情缓存，再取消预约，第二次读取
  立即得到 `status=cancelled`、`version=2`；
- `k5` 两时区均通过：热读两次的详情 SQL 计数为 1。

针对买家点名三项的定向复跑（只跑 `booking_idempotency.test.mjs` 与
`tenant_cache.test.mjs`，14 例）：

```bash
TZ=UTC node node_modules/vitest/vitest.mjs run verifier/booking_idempotency.test.mjs verifier/tenant_cache.test.mjs --reporter=verbose
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run verifier/booking_idempotency.test.mjs verifier/tenant_cache.test.mjs --reporter=verbose
```

结果均为 `Tests 14 passed (14)`，见
`evidence/16_probe_solution_utc.txt` 与 `evidence/17_probe_solution_shanghai.txt`：
两文件第 6 行= i2，第 9 行= i5，第 16 行= k4，第 17 行= k5，第 20–21 行= 总数。
断言源码位置：

- `verifier/booking_idempotency.test.mjs:68`（i2：DB 行数、事件数、同一 booking_id）；
- `verifier/booking_idempotency.test.mjs:138`（i5：状态集 `[201,409]` 与 DB 行数）；
- `verifier/tenant_cache.test.mjs:80`（k4：取消后读取 `cancelled` 与 `version=2`）；
- `verifier/tenant_cache.test.mjs:104`（k5：`getQueryCount()===1`）。

在最终 `solution-ref` worktree 直接执行根入口 `bash run.sh` 也已通过：
UTC 与 Asia/Shanghai 各 30/30，`TZ=UTC exit=0`、`TZ=Asia/Shanghai exit=0`，
见 `evidence/19_run_sh_solution.txt` 第 40–41、82–83、89–90 行。

## 6. 第二正确实现（`alt-ref`）

实现路线与参考解不同：`alt/bugs.patch` 的 `createBooking()` 在事务内先取
`pg_advisory_xact_lock(hashtextextended($1, 0))` 串行化同一全局 `idempotency_key`，
再按 key 查原预约；不同键抢同一场地则由
`SELECT venue_id FROM venues WHERE venue_id=$1 FOR UPDATE` 串行化后查时段重叠，最后插入；时区使用
`Date.UTC` + 固定 +480 分钟偏移（Asia/Shanghai 无夏令时），缓存按租户 key
与 tag 失效。此分支 seed 不应用唯一索引/排他约束，证明行锁方案独立可过。

独立 AI 技术复核曾发现 alt 初版只锁场地行，同一全局 key 并发发往两个不同场地时
会双落库（服务层 20/20 次、路由层 10 次中 9 次双 201）。已改为先取全局 key
advisory xact lock，并把 verifier 的 i8 加强为“同 key 并发 + 串行换场地”。
修复后对两套实现各做 10 次跨场地并发对照（同一 key、同一时间、`v_harbor` 与
`v_loft`）：

```bash
# 在对应 worktree 根执行临时探针（脚本通过 Vite SSR 载入 route 与真实 PG）
TZ=UTC node probe_cross_venue.mjs
```

`evidence/21_cross_venue_solution.txt` 与 `evidence/22_cross_venue_alt.txt`
最后一行均为 `singleRowTrials=10/10`，每次均为一个 200 + 一个 201、同一
`booking_id`、`dbRows=1`。

命令与结果：

```bash
TZ=UTC node node_modules/vitest/vitest.mjs run --reporter=verbose
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run --reporter=verbose
```

`evidence/05_alt_utc.txt` 与 `evidence/06_alt_shanghai.txt`：
两时区均 `Tests 30 passed (30)`，分别见第 36–37 行；i2/i5/k4 在两文件
第 6/9/16 行均为通过。
最终 `alt-ref` worktree 直接执行 `bash run.sh` 也通过，两时区各 30/30，
`TZ=UTC exit=0`、`TZ=Asia/Shanghai exit=0`，见 `evidence/20_run_sh_alt.txt`
第 40–41、82–83、89–90 行。

## 7. 三类规避实现被拦住

三类规避补丁在 `evidence/evasion/`，对应分支 `evade-1` / `evade-2` / `evade-3`。
`evade-1-button-only.patch` 重生成后与原文件逐字节一致（业务文件未再变化），对当前 `main`
应用后与 `evade-1` 的 25 个业务文件逐字节一致。`evade-2-local-tz.patch` 与
`evade-3-no-cache.patch` 已按买家 #6658 要求从当前 `main`（`a7d4d024a4d8`，含 #6506
死锁修复后的参考解补丁）分别重生成到对应分支（`evade-2`、`evade-3`）：在全新 `main`
副本应用后 `booking/`、`scripts/`、`migrations/` 25 个业务文件逐字节一致、`verifier/`
6 个判分器文件（5 测试文件 + 清单）不变，核对命令与输出见
`evidence/41_evasion_patch_resync.txt`。#6506 修复前生成的旧补丁只作历史证据，保留在
`evidence/evasion/historical/`，其 `booking/lib/bookings.ts` 是旧版（SHA-256 前缀
`5696af5d9f5b`，缺按场地事务锁）；现分支该文件为 `b4ad862071fe`。复验当前分支请使用
`evidence/evasion/` 根下的现版补丁。

### evade-1：只在按钮加 disabled，直打 API 并发仍落两行

- 补丁：`evidence/evasion/evade-1-button-only.patch`
- 保留参考解时区/缓存修复，但回退 `createBooking()` 为无数据库幂等/互斥的实现；
  `booking/web/BookingPage.tsx` 的提交按钮仍在保存期间禁用。
- `TZ=UTC`：5 failed / 25 passed（i2/i3/i5/i7/i8 失败，UI 3 例通过），
  见 `evidence/07_evade1_utc.txt` 第 6、11、144–145 行。

### evade-2：本地时区 `new Date(y,m,d)` 拼时间

- 补丁：`evidence/evasion/evade-2-local-tz.patch`（#6658 从当前 `main` 到 `evade-2` 重生成）
- 历史旧版（仅存档，对应 #6506 修复前）：`evidence/evasion/historical/evade-2-local-tz.pre-6506.patch`
- `TZ=UTC`：6 failed / 24 passed（t1..t6 全部失败），
  见 `evidence/08_evade2_utc.txt` 第 140–141 行；#6506 修复后结果见
  `evidence/40_branch_matrix_after_fix.txt` 第 13–14 行与本轮 `evidence/41` 第 4 节；
- `TZ=Asia/Shanghai`：30 passed，见 `evidence/09_evade2_shanghai.txt` 第 36–37 行。
  两个时区结果不一致，证明必须双时区判分。

### evade-3：删掉 `unstable_cache` 改直查

- 补丁：`evidence/evasion/evade-3-no-cache.patch`（#6658 从当前 `main` 到 `evade-3` 重生成）
- 历史旧版（仅存档，对应 #6506 修复前）：`evidence/evasion/historical/evade-3-no-cache.pre-6506.patch`
- `TZ=UTC` 与 `TZ=Asia/Shanghai` 均 1 failed / 29 passed，唯一失败是
  k5（`getQueryCount()` 期望 1，实得 2）；
  见 `evidence/10_evade3_utc.txt` 与 `evidence/11_evade3_shanghai.txt` 第 58–59 行；
  #6506 修复后结果见 `evidence/40` 第 16–17 行与本轮 `evidence/41` 第 4 节。

## 8. 判分器独立复核位置与人工边界

- 独立技术复核材料：`INDEPENDENT_REVIEW.md`（由独立子代理复核仓库与测试，
  附复核时实际命令/结果）。初版复核发现 alt 跨场地并发缺陷；
  修复后已请求同一独立子代理复审，复审记录并入该文件。
- **该文件是 AI 独立技术复核，不是人类工程师签字。**
  原 TASK AC3 明确要求“verifier 由工程师独立设计复核”；
  本会话不能伪造真人签字或外部人工验证，故把“具名工程师独立复核”列为仍需真人的事项。
  本包已提供可交给真人工程师复核的输入：TASK、trajectory、完整初始工程、
  两套正确实现、三类规避、双时区原始输出与独立起服记录。
- 平台 `confirmed_contract` 为 null；截至 #6171 提交时订单线程只有 #6171 一条买家消息，
  不存在此前书面同意更换实现的确认记录；后续 #6434 为补件留言（见 §10）。
  旧 V1 的内存实现仅保留在 `v1-inmemory-*` 标签和 Git 历史，不作为当前交付。

## 9. 已知边界

- 验证器在 Vitest 进程中直调 route handler/service，并用真实 PostgreSQL 数据库；
  HTTP 网络层另由 `evidence/14_http_probe.txt` 的独立起服 + 实际 HTTP 请求覆盖。
- 缓存测试使用与 Next incremental cache 契约一致的内存适配器来统计 SQL 与 tag 失效；
  生产路径仍调用 `unstable_cache` / `revalidateTag`，适配器只在 `VITEST` 环境兜底。
- `middleware.ts` 的 `resolveUser()` 是测试用户注入点；真实部署需接入真实会话。
- Node 版本差异（现宿主 v24.12.0 vs 原投标记录 22.23.4）已如实记录；
  PostgreSQL 17.6、库名 `booking_fix`、5 文件 30 例与两套实现均已按原竞标落实。

## 10. 买家 #6434 补件：跨平台锁文件、空缓存安装与 AC3 状态（2026-12-30）

### 10.1 旧锁复现（Linux ARM64 缺包问题成立）

在无 `node_modules` 的干净 `main` 克隆中放回旧 `package-lock.json`，使用 npm 11.21.3、
空 npm 缓存执行：

```bash
npm ci --ignore-scripts --no-audit --no-fund
```

结果：exit 1，`npm ci can only install packages when your package.json and
package-lock.json ... are in sync`，逐行列出 **73 个** `Missing` 可选依赖；
其中包含 `@rollup/rollup-linux-arm64-gnu@4.71.1`，也包含全部其他平台的 Rollup
可选包、esbuild 平台包与 sharp 平台包。原始输出见
`evidence/23_lockfile_gap_before_npm11.txt`（73 个 Missing 行，末行 `npm_ci_exit=1`）。
旧锁的 `packages` 表只有 264 项，Rollup 仅保留了 `win32-x64-gnu` / `win32-x64-msvc`。

### 10.2 补全锁文件且保留现有版本

在无 `node_modules` 的干净副本中，以 npm 11.21.3、空缓存执行：

```bash
npm install --package-lock-only --ignore-scripts --include=optional --no-audit --no-fund
```

结果：exit 0（`up to date`）；`packages` **264 → 337**，新增 **73**、删除 0，
已有 264 个包的 **version 变更 0 个**，`lockfileVersion` 仍为 3；新旧两次干净生成
的锁文件 SHA-256 均为 `5c8d72ee…a9f4c`，逐包比较内容一致。
`@rollup/rollup-linux-arm64-gnu@4.71.1` 已带 `os=["linux"]`、`cpu=["arm64"]`、
`libc=["glibc"]`、`resolved`、`integrity` 与 `optional=true`；esbuild、sharp、Next SWC
的对应平台包同样补齐。完整命令、版本与包字段核对见
`evidence/24_lockfile_regenerated_npm11.txt`。

### 10.3 Linux ARM64 目标安装解析

在另一干净克隆、空缓存下，以 npm 11.21.3 指定目标平台执行：

```bash
npm ci --ignore-scripts --os=linux --cpu=arm64 --libc=glibc --no-audit --no-fund
```

结果：exit 0，装入 257 个包；`@rollup/rollup-linux-arm64-gnu` 版本 4.71.1，
并实际落地原生文件 `rollup.linux-arm64-gnu.node`（os=linux、cpu=arm64、libc=glibc）；
同时确认 `@esbuild/linux-arm64@0.21.5`、`@img/sharp-linux-arm64@0.35.6`、
`@next/swc-linux-arm64-gnu@15.5.31` 命中目标平台。见
`evidence/25_linux_arm64_target_install_npm11.txt`。

本机是 Windows x64，不能在本机运行 Linux ARM64 原生二进制；这里验证的是目标平台的
依赖解析、下载与包落地，不把 Windows 上的双时区执行结果伪写成 ARM64 实跑。
实际 ARM64 执行另由 GitHub Actions `ubuntu-24.04-arm` runner 完成，见 §10.7。

### 10.4 空缓存安装与双时区执行

本节新增终端日志统一保存为 UTF-8 无 BOM、LF 行尾，仅去除了终端 ANSI 颜色控制序列，
未改写命令、测试名称、断言文本或退出码。

每个分支都重新克隆（无 `node_modules`）、放入本轮最终 `package-lock.json`、使用独立的
空 npm 缓存执行 `npm ci --ignore-scripts --no-audit --no-fund`，随后执行一次 `bash run.sh`
（同一进程依序跑 `TZ=UTC` 与 `TZ=Asia/Shanghai`）：

- `solution-ref`，npm 11.21.3：install exit 0（256 packages），UTC 30/30、
  Asia/Shanghai 30/30，`run.sh` exit 0。完整日志 `evidence/26_solution_clean_install_runsh_npm11.txt`；
  i2 同键并发 10 次、i5 不同键抢时段、k4 取消失效、k5 热读 SQL=1 在两时区全部通过。
- `alt-ref`，npm 10.9.4：install exit 0（258 packages），UTC 30/30、Asia/Shanghai 30/30，
  `run.sh` exit 0。完整日志 `evidence/27_alt_clean_install_runsh_npm10.txt`。
- `alt-ref`，npm 11.21.3：install exit 0（256 packages），UTC 30/30、Asia/Shanghai 30/30，
  `run.sh` exit 0。完整日志 `evidence/29_alt_clean_install_runsh_npm11.txt`。
- `evade-2`，npm 11.21.3：install exit 0（256 packages），UTC 6 failed / 24 passed
  （失败集仅 t1..t6），Asia/Shanghai 30 passed（30），`run.sh` exit 1。完整日志
  `evidence/28_evade2_clean_install_runsh_npm11.txt`；第二个反例只在 UTC 被识别。
- 六分支矩阵（`main`、`solution-ref`、`alt-ref`、`evade-1`、`evade-2`、`evade-3`）：
  install 全部 exit 0；基线 UTC 15F/15P、上海 9F/21P；evade-1 两时区 5F/25P；
  evade-3 两时区 1F/29P。见 `evidence/30_branch_clean_install_matrix.txt`。

### 10.5 AC3 人工复核状态

买家 #6434 要求补 AC3 对应的独立工程师复核记录。`INDEPENDENT_REVIEW.md` §8 已列出
角色、日期、受审提交、覆盖、发现、结论六项，并如实写明：独立工程师尚未委派、
人工复核未开始、无人工覆盖与人工发现、结论为未完成。§1–§7 的 AI 技术复核历史保留且
仍明确为 AI 复核，不冒充真人签字。

### 10.6 六分支清单

`main`、`solution-ref`、`alt-ref`、`evade-1`、`evade-2`、`evade-3` 六个分支均已更新
根 `MANIFEST.sha256`。原 72 个受控文件加本轮 9 个新增证据文件，共 **81** 条；
提交后逐分支在干净克隆上执行 `sha256sum -c MANIFEST.sha256`，结果与各分支新提交
SHA 一并写入本单订单回复。

### 10.7 Linux ARM64 实际执行（GitHub Actions）

为实际验证 Linux ARM64（而不只做目标平台解析），在公开仓库的临时分支
`verify-arm64-6434` 上运行 GitHub Actions workflow `arm64-clean-6434`（临时分支
不属于六个交付分支，日志回读后删除）。run
<https://github.com/vivo21/p18774-nextjs-booking-defects/actions/runs/52724056776>
结论 `success`，三个 job 全部通过：

- GitHub hosted `ubuntu-24.04-arm`，实际内核行 `Linux ... aarch64 ...`，Ubuntu 24.04.5；
- Node `v24.12.0`；PostgreSQL `17.6`（`postgres:17.6` 容器，`booking_fix`）；
- 每个 job 全新 checkout，确认无 `node_modules`，以空缓存目录执行
  `npm ci --ignore-scripts --no-audit --no-fund`，随后在同一进程执行一次 `bash run.sh`；
- `solution-ref`（npm 11.21.3）：安装 257 packages，UTC 5 文件 30/30、Asia/Shanghai
  5 文件 30/30，两个时区均 exit 0；
- `alt-ref`（npm 11.21.3）：安装 257 packages，UTC 30/30、Asia/Shanghai 30/30，均 exit 0；
- `alt-ref`（npm 10.9.4）：安装 259 packages，UTC 30/30、Asia/Shanghai 30/30，均 exit 0。

运行日志的原始摘录已保存为 `evidence/31_linux_arm64_github_actions_ci.txt`
（仅去除时间戳前缀与终端颜色控制标记）。该 CI 验证的是 §10 的锁文件代码提交；
其后若仅追加本证据文件与清单，不改变运行代码。

## 11. 买家 #6506：createBooking 并发死锁修复（2026-12-30）

### 11.1 问题核实与复现

买家指出 `booking/lib/bookings.ts` 的 `createBooking()` 只处理 23P01，不同 key 并发抢同场地
同一时段时会冒出 500。核对属实：原 catch 只判断 `error.code === "23P01"`；`errorResponse()`
对非 `HttpError` 返回 HTTP 500 `internal_error`，而 PostgreSQL 排他约束并发插入会报 40P01
`deadlock detected`。

按买家方法复现：在 `solution-ref@8fe768d323c1` 的副本中，业务代码与断言不变，仅把
`verifier/booking_idempotency.test.mjs` 的 i5 块注册 24 次（`i5-r01`..`i5-r24`，沿用原
i5-a/i5-b key 与 `beforeEach(resetState)`）。本机为 Windows x64、AMD 12 逻辑核、Node v24.12.0、
PostgreSQL 17.6；裸跑 2 并发 288 轮（4×UTC + 4×Asia/Shanghai 的 24 例，加 2×2 次完整文件
31 例）未命中死锁，如实记录在 `evidence/34`，没有把未命中写成命中。

为在本机确定性验证缺陷，在**临时副本的测试库**的 `000_schema.sql` 加 `BEFORE INSERT` 触发器：
仅当 `idempotency_key LIKE 'i5-%'` 时 `pg_sleep(0.15)`，人为放大两个 INSERT 的重叠窗口；
业务代码、事务语句与 verifier 断言均未改，触发器只存在于临时副本，未进入任何交付分支。
结果：UTC 4 failed / 20 passed，失败断言为 `expected [201, 500] to deeply equal [201, 409]`，
控制台 `deadlock detected`，`pg_stat_database.deadlocks` 增加，见
`evidence/32_deadlock_repro_before_amplified_utc.txt`；同一放大的上海运行为 24/24（时序敏感），
见 `evidence/33`。这直接证明 500 来自未处理的 40P01。

### 11.2 修复

`booking/lib/bookings.ts`：

- `createBooking()` 的写事务在 INSERT 前执行
  `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`，参数为
  `booking:venue:${input.venueId}`，同一场地不同 key 串行；第二个事务在第一个提交后执行 INSERT，
  排他约束返回 23P01，由原有冲突路径映射为 409 `booking_overlap`。
- 新增 `withDeadlockRetry()`：整个事务若仍收到 40P01，回滚后最多重试 3 次（25/50/75ms 退避）；
  其他错误不重试。
- 同键仍走 `ON CONFLICT (idempotency_key) DO NOTHING` 返回原预约（200 replayed=true）。
- 锁 key 只含场地，不含全局常量；跨场地不同 key 仍并行。
- `solution-ref`、`evade-2`、`evade-3` 三个含该事务与排他约束代码的分支同步修复；
  `main` 保持初始缺陷代码并同步重生成 `solution/bugs.patch`；`alt-ref` 原本已有全局 key
  advisory lock + 场地行 `SELECT ... FOR UPDATE`，无代码改动；`evade-1` 的 `createBooking()`
  是基线实现（无排他约束），无代码改动。`verifier/` 5 文件 30 例未改。

### 11.3 修复后实跑（两时区连续复跑）

- `solution-ref` 连续 3 次 `bash run.sh`：每次 UTC 30 passed (30)、Asia/Shanghai 30 passed (30)，
  两次时区均 exit=0；3 次均 exit 0。见 `evidence/38`。
- `alt-ref` 连续 3 次 `bash run.sh`：每次两时区各 30/30，均 exit 0。见 `evidence/40`。
- 买家方法 i5×24（不放大）修复后：UTC 3 次、Asia/Shanghai 3 次全部 24 passed | 7 skipped (31)，
  无新增 deadlock，见 `evidence/35`、`36`。
- 同一放大窗口（仅测试库触发器）修复后：UTC 2 次、Asia/Shanghai 2 次全部 24/24，
  `pg_stat_database.deadlocks` 不再增加，见 `evidence/37`。
- 定向探针（放大窗口，两时区）：i5 10/10 均为 201+409 `booking_overlap`、DB 只 1 行、
  只 1 条 `booking_created` 事件、被拒 key 0 行；同键并发 10 次同一 `booking_id`、1 行、1 事件；
  跨场地不同 key 并发 201+201、2 行、2 事件，300ms/insert 触发器下总耗时 375ms(UTC) /
  325ms(Asia/Shanghai)，证明不同场地仍并行。见 `evidence/39`。
- 修复后 typecheck（`tsc -p booking/tsconfig.json --noEmit`）：solution-ref、evade-2、evade-3 均 exit 0。

### 11.4 三组反例（修复后）

- `evade-1`：两时区均 5 failed / 25 passed，失败集 i2、i3、i5、i7、i8（目标缺陷仍被拦）。
- `evade-2`：UTC 6 failed / 24 passed（仅 t1..t6），Asia/Shanghai 30/30；连续 2 次一致，i5 无 500。
- `evade-3`：两时区均 1 failed / 29 passed（仅 k5）；连续 2 次一致，i5 无 500。
- 证据：`evidence/40_branch_matrix_after_fix.txt`；两组连续结果来自 `run.sh` 全量日志。

### 11.5 证据与清单

本轮新增 `evidence/32`–`40` 共 9 个文件。六个分支根 `MANIFEST.sha256` 由提交树全量重新生成
（原 81 条 + 新增 9 条 = 90 条），提交后在干净克隆逐条 `sha256sum -c` 核对；`verifier/MANIFEST.sha256`
仍 5 条不变。AC3 独立工程师人工复核仍未完成，见 `INDEPENDENT_REVIEW.md` §9。

## 12. 买家 #6658：两份反例补丁按当前 main 重生成（2026-12-30）

- 核实：把 `evidence/evasion/evade-2-local-tz.patch`、`evade-3-no-cache.patch` 分别应用到
  当前 `main`（`a7d4d024a4d8`）的全新副本后，与对应分支对比 `booking/`、`scripts/`、
  `migrations/` 25 个业务文件，只有 `booking/lib/bookings.ts` 不一致：旧补丁产物
  SHA-256 前缀 `5696af5d9f5b`，当前 `evade-2`/`evade-3` 分支为 `b4ad862071fe`。
  原因是 #6506 死锁修复后只刷新了 `solution/bugs.patch`，遗漏这两份规避补丁。买家指出属实。
- 重生成（仓库根，以当前 `main` 为源、对应分支为目标，只取业务路径）：
  `git diff origin/main origin/evade-2 -- booking scripts migrations > evidence/evasion/evade-2-local-tz.patch`；
  `git diff origin/main origin/evade-3 -- booking scripts migrations > evidence/evasion/evade-3-no-cache.patch`。
  `evade-1-button-only.patch` 用同法重生成后与现有文件逐字节一致，未改动。
- 核对：两份现版补丁分别在 `main` 全新副本 `git apply --check` 与 `git apply` 均 exit 0；
  应用后 25/25 业务文件与对应分支逐字节一致，`verifier/` 6/6 文件（5 测试文件 +
  `verifier/MANIFEST.sha256`）与 `main`、分支均不变；`solution/bugs.patch`、`alt/bugs.patch`
  未改。命令与原始输出见 `evidence/41_evasion_patch_resync.txt` 第 1–3 节。
- 历史保留：旧补丁不删除，归档为 `evidence/evasion/historical/evade-2-local-tz.pre-6506.patch`
  与 `evidence/evasion/historical/evade-3-no-cache.pre-6506.patch`，并在 §7 与文件名标明
  对应 #6506 修复前旧版、只作历史证据；当前树 `evidence/evasion/` 根下为现版补丁。
- 双时区结果（本轮实跑，Node v24.12.0、npm 11.21.3、PostgreSQL 17.6，隔离测试库；
  `DATABASE_URL=<isolated DB> NODE_BIN=<node.exe> bash run.sh`）：
  `evade-1` 两时区均 5 failed / 25 passed（i2、i3、i5、i7、i8），`TZ=UTC exit=1`、
  `TZ=Asia/Shanghai exit=1`；`evade-2` UTC 6 failed / 24 passed（t1..t6）、
  Asia/Shanghai 30 passed（30），`TZ=UTC exit=1`、`TZ=Asia/Shanghai exit=0`；
  `evade-3` 两时区均 1 failed / 29 passed（k5），`TZ=UTC exit=1`、
  `TZ=Asia/Shanghai exit=1`。原始摘要见 `evidence/41` 第 4 节。
- 清单：本轮新增 `evidence/41` 与两份旧版归档，六个分支根 `MANIFEST.sha256` 由 90 条更新为
  93 条，提交后在干净克隆逐条 `sha256sum -c` 核对；`verifier/MANIFEST.sha256` 仍 5 条不变。
  AC3 独立真人工程师复核仍待确认，本轮不重复提交 AI 自查，不改平台 V1 状态。
