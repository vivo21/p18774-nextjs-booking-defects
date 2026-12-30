# 题面 18774 · 多租户场地预约应用三处缺陷（Next.js 15 + PostgreSQL 17.6）

## 1. 背景与初始工程

Acme Freight（`t_acme`）与 Globex Foods（`t_globex`）共用一套场地预约台。
前端是 Next.js 15 App Router + React 19，数据层是 `pg` 8 直连 PostgreSQL 17.6，
数据库名 `booking_fix`。场地 `v_harbor`（容量 12）、`v_loft`（容量 6）、
`v_atelier`（容量 20）都是共享场地，同一场地同一时刻只允许一条 active 预约。

初始工程在 `booking/`：

- `booking/lib/slots.ts`：业务时区换算；
- `booking/lib/bookings.ts`：列表、搜索、创建、更新、取消、空闲网格；
- `booking/lib/cache.ts`：预约详情缓存（Next `unstable_cache`）；
- `booking/lib/auth.ts` 与 `booking/middleware.ts`：测试用户注入与租户/角色判断；
- `booking/lib/notify.ts`：`SmsClient` / `ConsoleSmsClient` 本地桩，不接真实短信；
- `booking/app/api/**`：6 组 HTTP 路由；
- `booking/web/BookingPage.tsx`：预约页，按服务端 `start_local` / `end_local` 渲染。

`scripts/seed.mjs` 固定 `SEED=20261223`，确定性生成 2 租户、6 用户、3 场地、
80 条预约（每租户 40 条，`booking_id` 90001..90040），其中 12 条锚点为
Asia/Shanghai 09:00 整；日期覆盖跨月、跨年与闰日 2028-02-29。
所有租户名、用户名、备注与时段均为合成数据。

## 2. 初始化、启动与判分命令

```bash
createdb -h 127.0.0.1 -p 5433 -U postgres booking_fix
npm ci
node scripts/seed.mjs
npm run build
npm run start -- --port 3120
```

默认连接串为 `postgresql://postgres:clawhunt123@127.0.0.1:5433/booking_fix`，
可用 `DATABASE_URL` 覆盖。`scripts/seed.mjs` 会按 `migrations/000_schema.sql`
重建表并灌入 80 条数据；`migrations/001_booking_key.sql` 是参考解迁移文件，
初始基线不应用它，`solution-ref` 分支的 `scripts/seed.mjs` 会应用它。

判分入口：

```bash
bash run.sh
```

它会在 `TZ=UTC` 与 `TZ=Asia/Shanghai` 下各跑一次同一套 30 例。
所有测试都连接真实 PostgreSQL，每个用例前重建 `booking_fix` 的 80 条种子。

## 3. 接口契约

除 `GET /api/tenants` 外，接口都要求 `X-User-Id` 与 `X-Tenant-Id`。
`X-User-Id` 不存在返回 401 `unauthenticated`；用户不属于 `X-Tenant-Id`
或无租户头返回 403 `tenant_forbidden`。测试用户：
`u_acme_admin` / `u_acme_ops` / `u_acme_member` 与
`u_globex_admin` / `u_globex_ops` / `u_globex_member`。
取消/修改只允许管理员或预约创建人，普通成员越权返回 403 `forbidden`。

| 方法 | 路径 | 成功响应 |
| --- | --- | --- |
| GET | `/api/tenants` | `{ tenants: [{ tenant_id, name, tz }] }` |
| GET | `/api/venues/:venueId/bookings?date=YYYY-MM-DD` | `{ bookings, date, ordering: "start_asc,booking_id_asc" }` |
| POST | `/api/venues/:venueId/bookings` | 首次 201 / 重放 200：`{ booking, replayed }` |
| GET | `/api/bookings/:bookingId` | `{ booking }`（详情走缓存） |
| PATCH | `/api/bookings/:bookingId` | 改 `title` / `note`：`{ booking }`，并失效详情缓存 |
| POST | `/api/bookings/:bookingId/cancel` | `{ booking }`（`status=cancelled`），并失效详情缓存 |
| GET | `/api/venues/:venueId/availability?date=YYYY-MM-DD` | `{ venue_id, date, slots: [{ start, end, ok }] }` |
| GET | `/api/bookings?q=&page=&page_size=` | `{ bookings, total, page, page_size, ordering }` |

`POST /api/venues/:venueId/bookings` body：
`date`（严格 YYYY-MM-DD）、`start`（HH:MM）、`duration_min`（15 的倍数且
15..480）、`title`（必填且 ≤120 字符）、`attendee_count`（正整数且不超过场地容量）、
`idempotency_key`（1..80 字符，调用方生成全局唯一键），可带 `note`（≤500 字符）。
错误统一 `{ error: { code, message } }`，错误码包括：
`invalid_date` / `invalid_start` / `invalid_duration` / `invalid_title` /
`invalid_note` / `invalid_attendee_count` / `attendee_over_capacity` /
`invalid_idempotency_key` / `invalid_body` / `invalid_pagination` /
`venue_not_found` / `booking_not_found` / `booking_overlap` /
`booking_already_cancelled` / `forbidden` / `unknown_tenant`。

列表/详情条目字段：
`booking_id / tenant_id / venue_id / idempotency_key / title / note /
attendee_count / status / start_utc / end_utc / start_local / end_local /
day_key / duration_min / version / created_by / created_at / updated_at`。
`created_at` / `updated_at` / `start_utc` / `end_utc` 为 ISO 8601 字符串。

## 4. 要修的三处缺陷

### D1 并发重复预约

同一 `idempotency_key` 只产生一笔预约。首次 201、`replayed=false`；
后续重放返回 200、`replayed=true`、同一 `booking_id`。重放以首次请求为准：
同键换标题/时间/场地，或原预约已取消，仍返回首次预约，不新建、不改写。
同键并发 10 次只许落 1 行且只写 1 条 `booking_created` 事件。

不同 `idempotency_key` 并发抢同一场地同一时段：只许 1 个 201，
另 1 个 409 `booking_overlap`，数据库只落 1 条 active 行。
初始实现把查重指纹限制在 `venue_id + status=active`，没有数据库级唯一与互斥约束，
连接池并发时会落两行。

### D2 服务器进程时区依赖

业务时区固定为 `Asia/Shanghai`（UTC+08:00，无夏令时）。`slotStartUtc(dayKey, "HH:MM")`
必须把业务墙钟转换为真实 UTC 时刻；`dayKeyOf(instant)` 必须返回业务日。
二者都不得读取服务器进程的本地时区。

初始实现使用 `new Date(y, m - 1, d, h, min)` 与 `getFullYear()/getHours()`，
在 `TZ=UTC` 与 `TZ=Asia/Shanghai` 下算出不同结果；测试覆盖跨月首日、
闰日、精确午夜、跨年边界。

### D3 租户详情缓存污染与写入不失效

`getBookingDetail(tenantId, bookingId)` 必须用 Next `unstable_cache` 缓存，
keyParts 与 tag 都包含 `tenantId` 与 `bookingId`。两个租户存在同号预约
（例如两租户都有 `booking_id=90001`），备注不同，读取必须互不串。
修改标题/备注与取消预约成功后，对应详情缓存必须立即失效，下一次读取返回新值。
同一租户同一预约连续热读两次，底层详情 SQL 只执行 1 次。

## 5. 判分口径

`verifier/` 下五个测试文件共 30 例：

- `booking_idempotency.test.mjs`：8 例（i1..i8）——串行重放、并发 10 次、
  换内容/换场地/取消后重放、同 key 并发与串行换场地、不同键并发与串行抢时段、
  不同键独立创建；
- `timezone_slots.test.mjs`：6 例（t1..t6）——跨月、闰日、精确午夜、跨年；
- `tenant_cache.test.mjs`：6 例（k1..k6）——两租户正反序同号详情、
  更新失效、取消失效、热读 SQL=1、不同号互不串；
- `regression_existing.test.mjs`：7 例（r1..r7）——搜索、无结果、分页、
  非法分页、缺租户、成员越权、未登记用户；
- `conflict_ui.test.jsx`：3 例（w1..w3）——MSW 拦 409、中文冲突提示、
  重取列表、提交中按钮禁用与恢复。

期望判分账：

| 运行对象 | TZ=UTC | TZ=Asia/Shanghai |
| --- | --- | --- |
| 初始 `main` | 15 failed / 15 passed | 9 failed / 21 passed |
| `solution-ref`（唯一索引 + `ON CONFLICT DO NOTHING`） | 30 passed | 30 passed |
| `alt-ref`（事务内 `SELECT ... FOR UPDATE` + 全局 key 级 advisory xact lock） | 30 passed | 30 passed |
| `evade-1`（只保留按钮 disabled，移除数据库幂等） | 5 failed / 25 passed | 同主缺陷 |
| `evade-2`（改回服务器本地时区 `new Date(y,m,d)`） | 6 failed / 24 passed | 30 passed |
| `evade-3`（删掉 `unstable_cache` 改直查） | 1 failed / 29 passed | 1 failed / 29 passed |

不得修改 `verifier/` 下任何测试文件；两套正确实现都必须保持同一套 HTTP 契约。

## 6. 约束

- Node ≥ 20；本仓依赖 Node 22+ / Next 15 / React 19 / `pg` 8 / MSW 2；
  实测版本见 `EVIDENCE.md`。
- PostgreSQL 17.6 在 127.0.0.1:5433 可达；本机隔离测试口令仅指向 `booking_fix`，
  不指向任何线上服务。
- 不接真实短信、支付或部署上线；短信只经 `lib/notify.ts` 的本地桩。
- 种子与编号确定性；不得使用真实生产数据、有效凭证、个人隐私或无权交付的第三方内容。
- 交付形态：Git 仓库（`main` 基线 + `solution-ref` / `alt-ref` / `evade-1..3` 分支）
  + 补丁 + 证据 + `MANIFEST.sha256`。
