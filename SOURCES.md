# 来源与授权（18774）

## 1. 题目与全部代码的出处

- 题包（题面、初始 workspace、参考解、第二实现、verifier、证据）由本单中标者
  从零构建，不取自任何真实生产系统，不含真实业务数据、凭证或个人信息。
- 种子数据为确定性合成（见 `data/seed_*.json`）：2 个租户、3 个场地、15 条预约
  （`booking_id` 90001–90015），起始时间与 `created_at` 为固定 epoch 毫秒值，
  日期专门覆盖冬令时 / 夏令时 / 拨快切换日，无任何真实客户或订单含义。
- 租户名（Acme Freight / Globex Foods）与场地名（Harbor Room / Loft Studio /
  Atelier Hall）均为本题虚构；时区标识（`America/New_York`、`Europe/Berlin`）
  是 IANA 时区数据库的公开标准名称。
- 授权：交付物整体按 MIT 授权交付给平台与客户，允许改写加工，
  覆盖 AI 模型训练与评测用途。

## 2. 第三方依赖（node_modules，许可证当场回读 package.json）

| 包 | 版本 | 许可证 |
| --- | --- | --- |
| next | 15.5.31 | MIT |
| react / react-dom | 19.0.0 | MIT |
| vitest | 2.1.8 | MIT |
| typescript | 5.7.2 | Apache-2.0 |
| jsdom | 26.0.0 | MIT |
| @testing-library/react | 16.1.0 | MIT |
| @testing-library/dom | 10.4.0 | MIT |
| @vitejs/plugin-react | 4.3.4 | MIT |
| @types/react | 19.0.2 | MIT |
| @types/react-dom | 19.0.2 | MIT |
| @types/node | 22.10.2 | MIT |

全部为 OSI 许可的公开 npm 包，版本由 `package.json` 精确钉死，
`npm ci` 依 `package-lock.json` 复现（见 evidence/7_npm_ci.txt）。

## 3. 参考协议

`client_request_id` 幂等重放（返回首次结果 + `replayed: true`）、
IANA 时区墙钟换算（含夏令时拨快空洞判定）、按租户隔离的列表缓存
均为公开工程文档中反复出现的通用惯例，本题按其**概念**自行实现，
未复制任何第三方代码。时区换算直接使用 ECMAScript 标准 `Intl.DateTimeFormat`
（Node.js 内置 ICU 时区数据）。

## 4. 不含的内容

无图片/字体/语料素材；无真实用户数据；无第三方私有代码；无有效凭证。
接口与页面文案均为本单自撰中文。
