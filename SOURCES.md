# 来源、合成数据与授权（18774 数据库版）

## 1. 题目与代码来源

- 本单数据库版题包由中标者在原单内从零重建，题面、初始工程、参考解、第二实现、
  verifier 与证据均为本单自写，不取自任何真实生产系统。
- 场地、租户、用户、预约标题与备注全部为合成数据；租户名
  `Acme Freight` / `Globex Foods`、场地名 `Harbor Room` / `Loft Studio` /
  `Atelier Hall` 与六个 `u_*` 用户都是虚构值，不含真实姓名、手机号、
  邮箱、客户名或生产数据。
- 种子固定 `SEED=20261223`：2 租户、6 用户、3 场地、80 条预约；
  每租户 40 条，`booking_id` 90001..90040 在同号租户间成对出现，
  其中 12 条为 Asia/Shanghai 09:00 锚点，日期覆盖 2026-01-15 至 2028-02-29（闰日）。
  生成逻辑与断言目标见 `scripts/seed.mjs`、`trajectory.md`。
- 样式与页面图标为手写 CSS / 文本，不含第三方图片、字体、语料或设计资产。
- 授权：交付物整体按 MIT 授权交付给平台与客户，允许改写、再分发、AI 模型训练与评测；
  第三方开源依赖按其原许可证随包交付。

## 2. 第三方依赖与许可证

版本以仓库根 `package.json` / `package-lock.json` 为准；许可证在安装后的
`node_modules/<pkg>/package.json` 回读。

| 包 | 版本 | 许可证 | 用途 |
| --- | --- | --- | --- |
| next | 15.5.31 | MIT | App Router、route handlers、unstable_cache |
| react / react-dom | 19.0.0 | MIT | 预约页 |
| pg | 8.13.1 | MIT | PostgreSQL 17.6 直连、事务与连接池 |
| msw | 2.7.0 | MIT | 前端冲突用例拦截 409 |
| vitest | 2.1.8 | MIT | 五文件 30 例判分 |
| @vitejs/plugin-react | 4.3.4 | MIT | JSX/React 测试转换 |
| jsdom | 26.0.0 | MIT | 前端测试 DOM 环境 |
| @testing-library/react | 16.1.0 | MIT | 组件渲染与交互 |
| @testing-library/dom | 10.4.0 | MIT | DOM 查询 |
| typescript | 5.7.2 | Apache-2.0 | 类型检查 |
| @types/node | 22.10.2 | MIT | Node 类型 |
| @types/pg | 8.11.10 | MIT | pg 类型 |
| @types/react | 19.0.2 | MIT | React 类型 |
| @types/react-dom | 19.0.2 | MIT | React DOM 类型 |

运行平台：Node.js（MIT）、PostgreSQL 17.6（PostgreSQL License）。
所有第三方包均为公开 npm 包，OSI 认可许可证；仓库不包含其私有代码或未授权素材。

## 3. 本地测试连接信息

- 默认 DSN `postgresql://postgres:clawhunt123@127.0.0.1:5433/booking_fix`
  仅指向本机隔离开发/评测库，口令为本地合成测试口令，不是线上凭证。
- 代码与文档不包含 ClawHunt API key、GitHub token、SSO 密码或生产数据库口令。
- `booking/lib/notify.ts` 只提供 `ConsoleSmsClient`；不含真实短信服务、支付或部署配置。
- `booking/middleware.ts` 的 `resolveUser()` 是测试用户注入点；生产化时应替换为真实会话校验。

## 4. 明确排除

真实短信发送、支付、生产部署、真实客户数据、生产凭证、线上性能压测、
移动端原生壳与第三方地图/日历服务不在本次范围。
