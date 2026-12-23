# 题面 18774 · 多租户场地预约：幂等 / 时区 / 缓存三处线上缺陷（Next.js 全栈）

## 1. 背景

Acme Freight（`t_acme`，America/New_York）与 Globex Foods（`t_globex`，Europe/Berlin）
共用一套场地预约系统。Next.js 15（App Router route handlers）+ React 19，
数据层 `server/store.ts` 是进程内单例，模拟一张 bookings 表（生产环境会换成真库，
接口签名不变）。场地：`v_harbor`（共享）、`v_loft`、`v_atelier`。

初始 workspace 已可运行：`npm ci && npm run dev`（或 `npm run build && npm start`），
页面在 `/`，种子数据 15 条（`data/seed_bookings.json`，`booking_id` 90001–90015）。

## 2. 接口契约（不得破坏）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/tenants` | 租户列表 |
| GET | `/api/venues/:venueId/bookings?date=YYYY-MM-DD` | 当日列表，`start_asc, booking_id_asc` |
| POST | `/api/venues/:venueId/bookings` | 创建预约 |
| GET | `/api/bookings/:bookingId` | 详情 |
| POST | `/api/bookings/:bookingId/cancel` | 取消 |
| GET | `/api/venues/:venueId/availability?date=YYYY-MM-DD` | 08:00–18:00 整点空闲网格 |

所有请求带 `X-Tenant-Id` 头；未知租户 403 `unknown_tenant`。
POST body 字段：`date`（严格 YYYY-MM-DD，非法 422 `invalid_date`）、`start`（HH:MM）、
`duration_min`（15 的倍数且 ≤ 480，否则 422 `invalid_duration`）、`title`、
`attendee_count`（1..场地容量，否则 422 `invalid_attendee_count`）、
`client_request_id`（1..80 字符，缺失 422 `invalid_client_request_id`）。
错误统一 `{ error: { code, message } }`；列表与详情条目回显
`date_local / start_local / end_local / minutes / version / replayed` 等字段。

## 3. 客户报障（要修的三处）

**D1 重复预约。** 客户端超时重试（同一 `client_request_id`）会再生成一笔预约，
或者撞上 `409 booking_overlap`，重试方无法区分“自己没成功”。
要求：同一租户下同一 `client_request_id` 只产生一笔预约；
重放返回 `200`、同一 `booking_id`、`replayed: true`（首次 `201`）。
并发三个请求共用同一 key 也只许落一条。

**D2 夏令时错位。** 换算用的是租户上的固定偏移（`legacy_offset_hours`），
3 月夏令时切换前后回显差一小时；`2026-03-08 02:30` 这种拨快空洞里
不存在的墙钟也被接受；跨零点预约（如 90001：3/7 23:00–01:00）挡不住 3/8 00:30 的冲突判断。
要求：一律按租户 IANA 时区（`tz` 字段）换算；空洞墙钟 `422 local_time_unavailable`；
重叠判断用真实 epoch 区间。

**D3 列表缓存串数据。** 列表缓存 key 只有 `venue|date`：租户 A 先拉过
`v_harbor 2026-01-20` 后，租户 B 拉同场地同日会拿到 A 的列表；
新建/取消预约后列表仍显示旧内容。
要求：缓存按租户隔离；写入路径（创建/取消）即时失效。

## 4. 判分口径

`verifier/` 共 30 例：契约 7 + 回归 7 + 幂等 4 + 时区 4 + 缓存 3 + 前端 5。

- 初始 workspace 上：恰好 9 failed / 21 passed（挂的正是 D1/D2/D3 对应案例）。
- 修复后：30/30 通过。
- verifier 只依赖 route handler 签名、`store.reload()` 测试夹具与 HTTP 语义，
  不依赖任何特定修复结构；**不得修改 verifier/ 下任何文件**。
- 判定“做对”之外还有反例口径：把修复退化成
  “只在取数前查重”“只修显示不修存储”“只加租户 key 不做失效”
  都会精确挂掉对应案例（见 evidence/evasion/）。

## 5. 约束

- Node ≥ 20（实测 v22.23.4）；无数据库、无外网依赖；种子与编号确定性（SEED 20261223）。
- 前端页面按服务端回显的 `*_local` 渲染，错误按 `error.code` 映射中文提示。
- 72 小时窗口内交付：修复补丁 + 第二正确实现 + 说明文档。
