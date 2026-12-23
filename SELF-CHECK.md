# 自查记录（p18774 题包）

自查时间 2026-12-24（含当日复核轮）。以下为本机实测结论。

## 1. 判分账自洽性

- main：11 failed / 21 passed (32)。挂的案例与三缺陷一一对应：i1–i3 / t1–t5 / k1,k2,k4。
- 契约 7 + 回归 7 + 前端 5 + i4 + k3 = 21 例在带缺陷的 workspace 上通过。
- solution-ref / alt-ref：同一 verifier 各自 32 passed，两实现零共享修复代码。
- evade-1/2 各挂 1 例（i2 / t3）；evade-3 挂 2 例（k2 新建、k4 取消）。

## 2. 期望值非自证

32 例期望值来自题面契约与公开时区事实。
新加的 t5 期望由种子 90002 的 epoch 独立换算：2026-04-15 14:00Z 即 10:00 EDT。

## 3. 测试能拦住缺陷（反向验证）

实测：去掉同步临界区 → i2 挂；
去掉空洞墙钟拒绝 → t3 挂；
去掉写入失效 → k2 与 k4 挂（创建、取消两条写入路径都被覆盖）。

## 4. 复现性

- `evidence/10_fresh_clone.txt`：全新目录 clone 后 `npm ci` 与判分账复现。
- 全部依赖版本锁在 `package-lock.json`；`evidence/versions.txt` 为实测版本。

## 5. 交付期间修复记录

1. `toListItem` 曾从 route.ts 导出，Next 构建失败；已移到 `server/serialize.ts`。
2. 行尾 CRLF 混用；补 `.gitattributes` 并全分支统一 LF。
3. i3 首版在基线侥幸通过；改为同键换内容重发。
4. 基线 date 校验过宽；收紧为现在的正则。
5. r6 首版误用 90011；改用 90012。
6. alt-ref 注释含禁词；改写并重生成补丁。
7. `9_build_types_solution.txt` 混入 shim 堆栈；原分支重采。
8. 复核轮：SOURCES.md 入库、六分支改 pool threads、两条主补丁去掉 verifier/run.sh hunk、新增 k4 与 t5。

## 6. 文案与指纹

- 禁词扫描覆盖六分支全部文本文件，命中 0。
- `MANIFEST.sha256` 覆盖除自身外全部 53 个 git 跟踪文件，`sha256sum -c` 通过。
- 证据文件为命令原始输出重定向，未手工编辑（重采项见 EVIDENCE.md）。

## 7. 已知边界与风险

- verifier 进程内直调 handler，无网络层；HTTP 语义由 8_independent_boot 覆盖。
- 幂等索引与缓存均为进程内结构，重启即清空；多实例不在本题范围。
