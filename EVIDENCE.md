# 证据说明（p18774）

所有输出均为本机原始采集，未手工编辑
（例外：`9_build_types_solution.txt` 首版混入沙箱内部 shim 堆栈，已在同分支重新采集替换）。

## 1. 判分账（AC3：verifier 覆盖三缺陷 + 既有功能）

| 文件 | 分支 | 结果 | 说明 |
| --- | --- | --- | --- |
| `evidence/1_baseline_vitest.txt` | main | 11 failed / 21 passed (32) | 挂的恰好是 i1,i2,i3（D1）t1–t5（D2）k1,k2,k4（D3）；契约/回归/前端 21 例全过 |
| `evidence/2_solution_vitest.txt` | solution-ref | 32 passed (32) | 参考解：同步临界区 + Intl 换算 + 租户缓存失效 |
| `evidence/3_alt_vitest.txt` | alt-ref | 32 passed (32) | 第二正确实现：唯一索引 + 偏移探测 + 代际缓存 |
| `evidence/evasion/evasion-1-vitest.txt` | evade-1 | 1 failed / 31 passed (32) | 挂 i2（并发重放落 3 条） |
| `evidence/evasion/evasion-2-vitest.txt` | evade-2 | 1 failed / 31 passed (32) | 挂 t3（拨快空洞不拒） |
| `evidence/evasion/evasion-3-vitest.txt` | evade-3 | 2 failed / 30 passed (32) | 挂 k2、k4（创建/取消后陈旧缓存） |

复现：`npm ci`（见 §2）后 `bash verifier/run.sh`；补丁复现见 README。

## 2. 独立可复现环境（AC2）

- `evidence/7_npm_ci.txt`：删除 node_modules 后按 `package-lock.json` 全新安装（exit 0）。
- `evidence/versions.txt`：node v22.23.4 / npm 10.9.9 / vitest 2.1.8 / next 15.5.31 等实测版本。
- `evidence/9_build_types.txt`：main 上 `npm run build` + `npx tsc --noEmit`，均 exit 0；
  `9_build_types_solution.txt` / `9_build_types_alt.txt` 为两参考分支同样通过。
- `evidence/8_independent_boot.txt`：main `npx next start -p 3123` 后 curl 实测——
  90002 回显 09:00（真实 10:00 EDT，D2）、t_globex 撞进 t_acme 的缓存列表（D3）、
  同 key 重放第二次 409 而非 replay（D1）、不存在的 02:30 墙钟被 201 收下（D2）、
  新建后列表仍返回旧缓存（D3）。三缺陷在 HTTP 层可见。

## 3. 假修复反证（AC4：不完整实现必须挂）

每个规避实现 = 参考解去掉一个关键机制，精确挂对应案例、其余全过：

| 反证 | 弱化点 | 判分 |
| --- | --- | --- |
| `evidence/evasion/evasion-1-*` | 幂等只做取数前预查，临界区被 await 切断 | 1 failed（i2 并发重放落 3 条）/31 |
| `evidence/evasion/evasion-2-*` | 只修显示换算，存储仍 legacy 固定偏移 | 1 failed（t3 拨快空洞不拒）/31 |
| `evidence/evasion/evasion-3-*` | 缓存只加租户 key，写入不失效 | 2 failed（k2 新建、k4 取消后陈旧列表）/30 |

弱化补丁 = `git diff solution-ref..evade-N -- app server web`，
在 solution-ref 上 `git apply` 即复现（已验 `git apply --check` 通过）。

## 4. 两套正确实现互不相同（AC1）

solution-ref 与 alt-ref 修复路线完全独立：
D1 同步临界区 vs 数据层唯一索引在插入点强制去重；
D2 Intl `formatToParts` 猜测修正 vs 日首/日尾偏移探测 + 读回校验；
D3 显式 `invalidateVenue` vs 场地代际计数（读时比对代际）。
同一 verifier 下双双 32/32，证明判分不绑实现。

## 5. verifier 独立性（AC3）

`verifier/helpers.ts` 只依赖：route handler 的 `GET/POST` 导出签名、
`store.reload()` 测试夹具（每用例重置缓存与自增 id）、HTTP 状态码与 body 语义。
不 import 任何修复内部函数；32 例的期望值全部由题面契约推导（TASK.md §2/§3），
非由实现反推。前端 5 例用 jsdom + @testing-library/react 渲染真实组件。

## 6. 已知边界

- verifier 用进程内函数调用代替网络（vitest 直接 import handler），
  HTTP 层行为另由 §2 的 curl 证据覆盖。
- 缓存为进程内 Map，多实例部署下的失效语义不在本题范围（题面已限定）。
- `next build` 的路由类型检查要求 route.ts 只导出 handler，
  序列化辅助函数统一在 `server/serialize.ts`（各分支一致，非修复内容）。

## 7. 来源与授权（AC5）

`SOURCES.md`：题包全部代码由本单从零构建、种子数据为确定性合成、
租户/场地名为虚构、整体按 MIT 授权交付；第三方依赖版本与许可证当场回读
`package.json`（next 15.5.31 MIT / react 19.0.0 MIT / vitest 2.1.8 MIT 等）。
不含真实生产数据、有效凭证、个人隐私或无权对外交付的第三方内容。

## 8. 交付前复核（12-24 复核轮）

复核重跑了 6 个分支的判分账与全新 clone 上的补丁路径，原始输出见 `evidence/11_review_1224.txt`；
本轮修掉的问题：

1. `SOURCES.md` 此前只在工作区、未入 git 也未进 MANIFEST，AC5 引用落空
   → 纳入 main 与 `MANIFEST.sha256`（54 行）。
2. `vitest.config.ts` 仅在 main 工作区改成 `pool: "threads"`，其余 5 个分支仍是
   `forks`（Windows 上偶发 EPERM 丢测试文件，p18954 已有实证）
   → 六分支统一 `pool: "threads"`，断言与阈值不变。
3. `solution/fix.patch` / `alt/fix.patch` 尾部混入误删 `verifier/run.sh` 的 hunk
   → 限定 `-- app server web` 重新生成，补丁不再触碰 `verifier/`。
4. 契约与 verifier 覆盖补强：TASK 补全错误码/响应形状/同键换内容按重放，
   并写明 X-Tenant-Id 只要求于列表/创建/空闲网格；新增 k4（取消也要失效缓存）
   与 t5（空闲网格也要按 IANA 时区），例数 30→32，基线 9F/21P→11F/21P。
5. `SELF-CHECK.md` 文件计数与 MANIFEST 行数对齐（54）。
