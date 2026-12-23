# 题面 18774 · 多租户场地预约：幂等 / 时区 / 缓存三处线上缺陷（Next.js 全栈）

## 1. 背景

Acme Freight（`t_acme`，America/New_York）与 Globex Foods（`t_globex`，Europe/Berlin）
共用一套场地预约系统。Next.js 15（App Router route handlers）+ React 19，
数据层 `server/store.ts` 是进程内单例，模拟一张 bookings 表（生产环境会换成真库，
接口签名不变）。场地：`v_harbor`（共享）、`v_loft`、`v_atelier`。

初始 workspace 已可运行：`npm ci && npm run dev`（或 `npm run build && npm start`），
页面在 `/`，种子数据 15 条（`data/seed_bookings.json`，`booking_id` 90001–90015）。

## 2. 接口契约（不得破坏）

| 方法 | 路径 | 成功响应（200/201） |
| --- | --- | --- |
| GET | `/api/tenants` | `{ tenants: [{ tenant_id, name, tz, ... }] }` |
| GET | `/api/venues/:venueId/bookings?date=YYYY-MM-DD` | `{ bookings: [...], date, ordering: "start_asc,booking_id_asc" }` |
| POST | `/api/venues/:venueId/bookings` | 首次 201 / 重放 200：`{ booking, replayed }` |
| GET | `/api/bookings/:bookingId` | `{ booking }` |
| POST | `/api/bookings/:bookingId/cancel` | `{ booking }`（其 `status` 变为 `cancelled`） |
| GET | `/api/venues/:venueId/availability?date=YYYY-MM-DD` | `{ slots: [{ start, end, ok }] }`，08:00–18:00 共 10 个整点格 |

列表、创建与空闲网格接口必须带 `X-Tenant-Id` 头，未知租户 403 `unknown_tenant`；
详情与取消接口按 `booking_id` 定位，本题不考租户鉴权。
未知场地 404 `venue_not_found`；详情/取消的预约不存在 404 `booking_not_found`，
重复取消 409 `booking_already_cancelled`。

POST body 字段：`date`（严格 YYYY-MM-DD，非法 422 `invalid_date`）、
`start`（HH:MM，非法 422 `invalid_start`）、`duration_min`（15 的倍数且 15..480，
否则 422 `invalid_duration`）、`title`（必填且 ≤120 字符，否则 422 `invalid_title`）、
`attendee_count`（正整数；< 1 或非整数 422 `invalid_attendee_count`，
超过场地容量 422 `attendee_over_capacity`）、
`client_request_id`（1..80 字符，缺失/超长 422 `invalid_client_request_id`）。
错误统一 `{ error: { code, message } }`；列表/详情条目字段：
`booking_id / venue_id / date_local / start_local / end_local / minutes / duration_min /
title / attendee_count / status / version / created_at / client_request_id`。
创建接口的响应体顶层带 `replayed`（首次 `false`、重放 `true`），条目本身不带该字段。

## 3. 客户报障（要修的三处）

**D1 重复预约。** 客户端超时重试（同一 `client_request_id`）会再生成一笔预约，
或者撞上 `409 booking_overlap`，重试方无法区分“自己没成功”。
要求：同一租户下同一 `client_request_id` 只产生一笔预约；
重放返回 `200`、同一 `booking_id`、`replayed: true`（首次 `201`）。
幂等键以首次请求为准：同键的后续请求**即使请求体内容不同**也算重放——
直接返回首次创建的那一笔（`200` + `replayed: true`），既不新建也不报冲突。
并发三个请求共用同一 key 也只许落一条。

**D2 夏令时错位。** 换算用的是租户上的固定偏移（`legacy_offset_hours`），
3 月夏令时切换前后回显差一小时；`2026-03-08 02:30` 这种拨快空洞里
不存在的墙钟也被接受；跨零点预约（如 90001：3/7 23:00–01:00）挡不住 3/8 00:30 的冲突判断。
要求：一律按租户 IANA 时区（`tz` 字段）换算（列表/详情回显、创建判定与
空闲网格都算）；空洞墙钟 `422 local_time_unavailable`；重叠判断用真实 epoch 区间。

**D3 列表缓存串数据。** 列表缓存 key 只有 `venue|date`：租户 A 先拉过
`v_harbor 2026-01-20` 后，租户 B 拉同场地同日会拿到 A 的列表；
新建/取消预约后列表仍显示旧内容。
要求：缓存按租户隔离；写入路径（创建/取消）即时失效。

## 4. 判分口径

`verifier/` 共 32 例：契约 7 + 回归 7 + 幂等 4 + 时区 5 + 缓存 4 + 前端 5。

- 初始 workspace 上：恰好 11 failed / 21 passed（挂的正是 D1/D2/D3 对应案例）。
- 修复后：32/32 通过。
- verifier 只依赖 route handler 签名、`store.reload()` 测试夹具与 HTTP 语义，
  不依赖任何特定修复结构；**不得修改 verifier/ 下任何文件**。
- 判定“做对”之外还有反例口径：把修复退化成
  “只在取数前查重”“只修显示不修存储”“只加租户 key 不做失效”
  都会精确挂掉对应案例（见 evidence/evasion/；其中“不做失效”同时挂 k2、k4 两例，
  对应创建与取消两条写入路径）。

## 5. 约束

- Node ≥ 20（实测 v22.23.4）；无数据库、无外网依赖；种子与编号确定性（SEED 20261223）。
- 前端页面按服务端回显的 `*_local` 渲染，错误按 `error.code` 映射中文提示。
- 72 小时窗口内交付：修复补丁 + 第二正确实现 + 说明文档。
