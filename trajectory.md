# 构建与修订轨迹（3 轮）

本轨迹记录的是题包从数据库版初始工程到两套正确实现、三类规避与双时区判分的实际构建过程。
所有命令都在仓库根执行，Node 使用本机实测版本，PostgreSQL 为 17.6（`127.0.0.1:5433`，库名 `booking_fix`）。

## 第 1 轮：重复预约与数据库幂等

**问题设定。** 初始 `booking/lib/bookings.ts` 的 `createBooking()` 占用连接但不开事务，
先按 `venue_id + idempotency_key + 请求指纹 + status=active` 查重，再查时段重叠；
两步之间都有 `await`，连接池只有 2 条连接，10 个同键并发请求会落 2 行。
同时，不同 `idempotency_key` 并发抢同一场地同一时段也会都插入成功。

**数据库与种子。** 新建 `migrations/000_schema.sql`：`tenants`、`venues`、`users`、
`bookings`（复合主键 `tenant_id + booking_id`）、`booking_events`；
`scripts/seed.mjs` 使用 `SEED=20261223` 生成 2 租户、6 用户、3 场地、80 条预约，
其中 12 条是 Asia/Shanghai 09:00 锚点。两租户共享 90001..90040 这组同号，
分别带各自备注，供第 3 轮缓存用例使用。

**参考解。** `solution/bugs.patch` 在 `booking/lib/bookings.ts` 的 `createBooking()`
改为单条 `INSERT ... ON CONFLICT (idempotency_key) DO NOTHING RETURNING ...`；
`migrations/001_booking_key.sql` 建唯一索引与 active 时段 GiST 排他约束；
`solution-ref` 分支的 seed 在基线 schema 后应用 001。

**第二实现。** `alt/bugs.patch` 不开唯一索引也能工作：事务内先用
`pg_advisory_xact_lock(hashtextextended(idempotency_key, 0))` 串行化同一全局键，
再按 `idempotency_key` 查原预约；不同键抢同一场地则由
`venues` 行 `SELECT ... FOR UPDATE` 串行化，再查时段重叠、插入预约与事件；
对应 `alt-ref` 分支。

**复核补强（仍属第 1 轮）。** 独立 AI 技术复核发现：alt 初版只锁场地行，
同一全局键并发发往 `v_harbor` 与 `v_loft` 时会各建一行（10 次试验中 9 次双 201）。
修复为事务内先取全局键 advisory xact lock，再取场地行锁；
把 i8 加强为“同 key 并发 + 串行换场地都只返回首次预约”。
修复后两套实现各做 10 次跨场地并发对照，均为 10/10 单行（见 `EVIDENCE.md §6`）。

**验证记录。**

```bash
cd booking_fix_repo
TZ=UTC node scripts/seed.mjs
TZ=UTC node node_modules/vitest/vitest.mjs run --reporter=verbose
```

- 基线 `main`（UTC）：`i1`、`i4`、`i6` 通过；`i2` 并发落 2 行、`i3`/`i7`/`i8` 的语义与
  `i5` 的并发抢时段失败——幂等 5 failed / 3 passed。
- `solution-ref`（UTC / Asia/Shanghai）：加强后的 `i1..i8` 全过，两时区均 30/30。
- `alt-ref`（UTC / Asia/Shanghai）：修复跨场地并发后 `i1..i8` 全过，两时区均 30/30。

## 第 2 轮：服务器时区错位

**问题设定。** 初始 `booking/lib/slots.ts` 用
`new Date(y, m - 1, d, h, min, 0, 0)` 与 `getFullYear()/getMonth()/getDate()`
解释业务墙钟；在 `TZ=UTC` 下 2026-03-01 09:00 被算成 `09:00Z`，而业务时区应是 `01:00Z`。
同一份测试跑到 `TZ=Asia/Shanghai` 时，初始实现又恰好通过，形成跨环境不一致。

**参考解。** `slotStartUtc()` 改用 `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" })`
读取年月日时分，并用分钟偏移把墙钟转为 UTC；`dayKeyOf()` 与 `localDateTimeOf()`
同样只读 Intl 视图，不读进程本地字段。

**第二实现。** `alt-ref` 的 `slots.ts` 利用 Asia/Shanghai 自 1991 年起固定 UTC+08:00、
无夏令时的事实，直接用 `Date.UTC` 与固定 +480 分钟偏移换算，路线与 Intl 不同。

**验证记录。**

```bash
TZ=UTC node node_modules/vitest/vitest.mjs run verifier/timezone_slots.test.mjs
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run verifier/timezone_slots.test.mjs
```

- 基线 `main`（UTC）：t1..t6 全挂（6 failed）；（Asia/Shanghai）t1..t6 全过。
- `evade-2`（基于参考解但把 `slots.ts` 改回本地时区）：UTC 6 failed / 24 passed，
  Asia/Shanghai 30 passed，证明“只在一个 TZ 下看”会漏掉缺陷。
- `solution-ref` / `alt-ref`：两时区 t1..t6 全过。

## 第 3 轮：租户缓存隔离、取消失效与热读 SQL

**问题设定。** 初始 `booking/lib/cache.ts` 的 `getBookingDetail()` 用
Next `unstable_cache`，keyParts 只有 `["booking-detail", String(bookingId)]`，
tag 只有 `booking:${bookingId}`；两个租户的同号详情会互相命中。
更新/取消路径没有调用 `revalidateTag`，缓存中保留旧标题、旧状态。

**参考解。** keyParts 改为 `["booking-detail", tenantId, String(bookingId)]`，
tag 改为 `booking:${tenantId}:${bookingId}`；`invalidateBookingDetail()` 在
PATCH 与取消成功后调用 `revalidateTag(tag)`。测试环境没有 Next 请求存储时，
由 `scripts/test-support.mjs` 安装与 Next incremental cache 契约一致的内存适配器，
同时保留生产路径的 `revalidateTag` 调用。

**第二实现。** `alt-ref` 沿用同一缓存契约，验证缓存修复不绑定特定写法；
主要差异集中在第 1 轮的事务行锁与第 2 轮的固定偏移换算。

**热读统计。** `booking/lib/db.ts` 的 `getQueryCount()` 统计底层 `query()` 调用；
`k5` 连续两次调用 `getBookingDetail("t_acme", 90005)`，期望 SQL 计数为 1。
删掉 `unstable_cache` 的 `evade-3` 在同一用例得到 2。

**验证记录。**

```bash
TZ=UTC node node_modules/vitest/vitest.mjs run verifier/tenant_cache.test.mjs
TZ=Asia/Shanghai node node_modules/vitest/vitest.mjs run verifier/tenant_cache.test.mjs
```

- 基线 `main`：k1/k2（正反序同号串租户）、k3（修改不失效）、k4（取消不失效）
  共 4 failed；k5 热读、k6 不同号隔离通过。
- `solution-ref` / `alt-ref`：k1..k6 在两时区全过；k4 每次日志返回 `cancelled`、`version=2`。
- `evade-3`：k1..k4、k6 通过，只有 k5 失败（SQL 计数 2），两时区均为 29 passed / 1 failed。

## 收尾证据

- 构建：`npm run build`（Next 15.5.31）与 `npx tsc -p booking/tsconfig.json --noEmit`。
- 独立起服：`npm run start -- --port 3120` 后以 curl 验证 `/api/tenants`、
  列表、创建与取消；输出见 `evidence/`。
- 证据台账：`EVIDENCE.md` 记录每条命令、期望、实际输出与对应日志行号。
- 原始判分输出、构建日志、规避分支输出与版本号全部入库。
