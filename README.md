# 18774 数据库版题包：Next.js 15 + React 19 + pg 8 + PostgreSQL 17.6

【单号 18774 · 多租户场地预约三缺陷（并发幂等 / 服务器时区依赖 / 租户详情缓存）】
数据库版 corrected delivery / 2026-12-30

原 V1（进程内 `server/store.ts`、32 例）保留在 Git 历史与
`v1-inmemory-*` 标签中：`v1-inmemory-main` 为 `22521610a4d8b0de37879b7bc23aedcabf7e400f`。
当前分支按中标 bid 94799 重建：真实 PostgreSQL 17.6、`booking_fix`、
`migrations/001_booking_key.sql`、`scripts/seed.mjs`、3 轮 `trajectory.md`、
5 个 verifier 文件 30 例、两套正确实现与三类规避。平台 `confirmed_contract`
为 null，上次提交时订单线程只有 #6171 一条买家消息，不存在书面改题确认；因此本版不沿用 V1 的内存实现。

买家 #6434 补件（2026-12-30）：已补全 `package-lock.json` 的跨平台可选依赖并更新六个分支的
根清单。当前文件仍明确是 AI 技术复核；`INDEPENDENT_REVIEW.md` §8 已补 AC3 独立工程师复核
记录字段，状态如实为“未完成”，没有真人工程师签字。

买家 #6506 复验反馈（2026-12-30）：不同 key 并发抢同场地同一时段时，`createBooking()` 只处理
23P01，PostgreSQL 40P01 死锁会被 `errorResponse()` 转成 500。已修复：写事务在 INSERT 前对
`booking:venue:<venue_id>` 取 `pg_advisory_xact_lock(hashtextextended(...))` 按场地串行，
整个事务收到 40P01 时最多重试 3 次；`solution-ref`、`evade-2`、`evade-3` 同步修复，
`main` 的 `solution/bugs.patch` 按新参考解重新生成，`main`/`alt-ref`/`evade-1` 业务代码不变；
`verifier/` 仍 5 文件 30 例，未改断言。复验见 `EVIDENCE.md` §11 与 `evidence/32`–`40`。

买家 #6658 复验反馈（2026-12-30）：两份反例补丁 `evidence/evasion/evade-2-local-tz.patch`、
`evade-3-no-cache.patch` 原先停留在 #6506 修复前版本（旧 `booking/lib/bookings.ts` 缺按场地
事务锁）。已从当前 `main` 到对应 `evade-2`/`evade-3` 分支持业务路径重生成，并在全新 `main`
副本核对：应用后 25 个业务文件逐字节一致、`verifier/` 不变；双时区实跑三组反例仍被识别。
旧补丁仅作历史证据归档于 `evidence/evasion/historical/` 并标明对应旧版。详见 `EVIDENCE.md` §12
与 `evidence/41_evasion_patch_resync.txt`。AC3 独立工程师人工复核状态不变。

## 目录

```text
booking/                    初始 workspace（Next.js 15 App Router + React 19 + pg 8）
  lib/slots.ts              业务时区换算（初始实现依赖服务器 TZ）
  lib/bookings.ts           预约服务（初始实现无数据库幂等与时段互斥）
  lib/cache.ts              详情缓存（初始 key/tag 缺 tenantId、写入不失效）
  lib/db.ts / auth.ts / notify.ts / types.ts
  middleware.ts             测试用户 resolveUser() 注入点
  app/api/**                6 组路由
  web/BookingPage.tsx       预约页
migrations/000_schema.sql   表、序列、索引
migrations/001_booking_key.sql 参考解唯一索引 + active 时段 GiST 排他约束
scripts/seed.mjs            固定 SEED=20261223 的 80 条合成预约与 12 条 09:00 锚点
scripts/test-support.mjs    verifier 重置与 Next incremental cache 测试适配器
verifier/                   5 个测试文件，30 例（见 TASK.md §5）
solution/bugs.patch         参考解补丁（ON CONFLICT DO NOTHING + Intl + revalidateTag）
alt/bugs.patch              第二正确实现补丁（事务 SELECT FOR UPDATE + 全局键 advisory xact lock + 固定 +08:00 + 缓存失效）
evidence/                   判分、构建、规避、独立起服实证日志
run.sh                      同一套 30 例在 TZ=UTC 与 TZ=Asia/Shanghai 各跑一遍
TASK.md / trajectory.md     题面与三轮构建轨迹
SOURCES.md / EVIDENCE.md / SELF-CHECK.md / INDEPENDENT_REVIEW.md
```

## 环境与本机实测

- 本次实跑：Node v24.12.0、npm 10.9.4、Next 15.5.31、React 19.0.0、
  pg 8.13.1、vitest 2.1.8、PostgreSQL 17.6（127.0.0.1:5433）。
- 跨平台锁文件补件（#6434）：`package-lock.json` 由 npm 11.21.3 在无 `node_modules`
  的干净副本中补全，新增 73 个可选依赖并保留原有 264 个包的版本；npm 11.21.3 与
  npm 10.9.4 均已在空缓存干净目录完成 `npm ci --ignore-scripts`。本机为 Windows x64；
  Linux ARM64 用 npm 的 `--os=linux --cpu=arm64 --libc=glibc` 目标参数验证了
  `@rollup/rollup-linux-arm64-gnu@4.71.1` 的安装解析与原生二进制落地，未在本机执行
  ARM64 原生二进制。另在 GitHub Actions 的 `ubuntu-24.04-arm`（aarch64）上完成实际执行：
  Node v24.12.0、PostgreSQL 17.6，npm 11.21.3 的 `solution-ref`/`alt-ref` 与 npm 10.9.4 的
  `alt-ref` 均在空缓存安装后双时区各 30/30，run 52724056776；
  证据见 `evidence/23`–`31`（ARM64 CI 日志摘录为 `evidence/31`）。
- 仓库依赖与 `package-lock.json` 锁定；代码只要求 Node ≥20，
  原竞标记录中的 Node 22.23.4 是当时环境，当前宿主实际为 Node v24.12.0，
  版本差异如实记录于 `evidence/versions.txt`；PostgreSQL 为签约的 17.6。
- 默认库 `booking_fix`；默认 DSN 仅用于本机隔离测试，可由 `DATABASE_URL` 覆盖。

## 启动与判分

```bash
createdb -h 127.0.0.1 -p 5433 -U postgres booking_fix
npm ci
node scripts/seed.mjs
npm run build
npm run start -- --port 3120
```

判分（仓库根）：

```bash
bash run.sh
```

`run.sh` 先用 `scripts/seed.mjs` 重置数据库，再在 `TZ=UTC` 与 `TZ=Asia/Shanghai`
各跑一次 `verifier/` 的 5 个文件。每个用例前都会重灌 80 条种子。

## 分支模型

| 分支 | 内容 | 30 例判分预期（两时区） |
| --- | --- | --- |
| `main` | 初始 workspace + 题面/轨迹/判分器/补丁/证据 | UTC 15 failed / 15 passed；上海 9 failed / 21 passed |
| `solution-ref` | 参考解：唯一索引 + `ON CONFLICT DO NOTHING` + Intl + `revalidateTag` | 30 passed |
| `alt-ref` | 第二实现：事务内 `SELECT ... FOR UPDATE` + 全局 key advisory xact lock + 固定 +08:00 偏移 + 缓存失效 | 30 passed |
| `evade-1` | 规避 1：只保留按钮 disabled 与旧幂等逻辑，直打 API 并发仍落两行 | 5 failed / 25 passed |
| `evade-2` | 规避 2：时区改回 `new Date(y,m,d)`，只在 `TZ=UTC` 失败 6 例 | UTC 6 failed / 24 passed；上海 30 passed |
| `evade-3` | 规避 3：删掉 `unstable_cache` 改直查，热读 SQL=2 | 1 failed / 29 passed |

两套正确实现均通过同一套 30 例；三类规避都至少挂掉其目标用例。
补丁在 `main` 上 `git apply solution/bugs.patch` 或 `git apply alt/bugs.patch`
即可复现对应分支（补丁不触碰 `verifier/`）。
三类规避补丁也在 `evidence/evasion/`：`evade-1-button-only.patch`、
`evade-2-local-tz.patch`、`evade-3-no-cache.patch` 均已核对可从当前 `main` 应用到对应分支
（`booking/`、`scripts/`、`migrations/` 25 个业务文件逐字节一致，`verifier/` 不变）；
#6506 修复前的两份旧规避补丁归档在 `evidence/evasion/historical/`，只作历史证据。

## 买家关注的记录

在 `solution-ref` 与 `alt-ref` 的 UTC / Asia/Shanghai 四次完整日志中：

- `i2`：同键并发 10 次只落 1 行、只写 1 条 `booking_created` 事件，所有响应同一 `booking_id`；
- `i5`：不同键并发抢同一时段，恰好一个 201、一个 409 `booking_overlap`，只落 1 行 booking 和
  1 条 `booking_created` 事件（#6506 并发探针，`evidence/39`）；
- `k4`：先读详情缓存，取消预约后第二次读取立即看到 `status=cancelled` 且 `version=2`。

完整命令、输出与定位见 `EVIDENCE.md` 和 `evidence/`。

## 独立复核

`INDEPENDENT_REVIEW.md` 是独立复核材料的位置。该文件由独立子代理做技术复核，
不是具名人类工程师签字；原 AC3 要求的“工程师独立设计复核”仍需真人工程师完成。
§8 已按买家 #6434 要求列出角色、日期、受审提交、覆盖、发现、结论字段，并明确人工复核
尚未完成；此前 AI 技术复核历史保留。未伪造签字，此点如实写入 `SELF-CHECK.md` 与本单订单回复。
买家 #6506 要求修复后由独立工程师实际复核判分器、双解及反例；当前仍未委派真人工程师，
人工复核未开始，状态登记在 `INDEPENDENT_REVIEW.md` §9。
