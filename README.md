【单号 18774 · Next.js 多租户场地预约题包（幂等 / IANA 时区 / 租户缓存 三缺陷）】delivering / 2026-12-24

一道完整的「Next.js 全栈·困难」题：多租户场地预约三处线上缺陷
（client_request_id 不幂等 / 固定偏移代替 IANA 时区 / 列表缓存缺租户维度且写入不失效），
修复方案与 32 例 verifier 齐全。

## 目录结构

```
TASK.md                     题面：三处缺陷、接口契约、判分口径
server/                     数据层（进程内 store 模拟表）+ legacy/IANA 两套时区换算
app/                        Next 15 App Router：6 个 API route + 页面
web/BookingPage.tsx         前端预约页（fetch + 错误码映射）
data/seed_*.json            15 条确定性种子预约 + 2 租户（含 DST 切换日样本）
verifier/                   判分器：vitest 6 文件 32 例（run.sh 一键跑）
solution/fix.patch          参考解补丁：同步临界区幂等 + Intl 换算 + 租户 key 即时失效
alt/fix.patch               第二正确实现补丁：唯一索引去重 + 偏移探测 + 代际计数缓存
evidence/                   原始输出：三判分账 + npm ci + build/tsc + 独立起服 curl
evidence/evasion/           三类“假修复”反证（evade-1/2 各挂 1 例，evade-3 挂 2 例）+ 弱化补丁
```

## 分支模型

- `main`：初始 workspace（三缺陷都在），verifier 判分 **11 failed / 21 passed**，挂的正是 D1/D2/D3 案例。
- `solution-ref`：参考解，**32 passed**。
- `alt-ref`：第二正确实现，**32 passed**（与参考解完全不同的代码路径）。
- `evade-1/2`：各 **1 failed / 31 passed**（分别挂 i2、t3）；`evade-3`：**2 failed / 30 passed**（挂 k2、k4）。

补丁存放在 `main`：`solution/fix.patch`、`alt/fix.patch`，
在 main 上 `git apply solution/fix.patch` 即可复现参考解判分账。

## 快速跑通（本机，无外网依赖）

```bash
npm ci
bash verifier/run.sh                             # 期望 11 failed / 21 passed
git apply solution/fix.patch && npx vitest run   # 期望 32 passed
git checkout -- . && git clean -fd && git apply alt/fix.patch && npx vitest run   # 期望 32 passed
```

环境版本与实测值见 `evidence/versions.txt`；
独立起服 + curl 演示三缺陷见 `evidence/8_independent_boot.txt`；
证据与 AC 的对应关系见 `EVIDENCE.md`。
