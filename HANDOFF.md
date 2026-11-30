# 理论力学交互讲义 · 交接记录

日期：2026-11-30（M51–M52 补录 + MathJax/字体本地化修复）
项目：`/home/wck/Theoretical-Mechanics`  
标题：**理论力学：从质点到哈密顿**  
仓库：`https://github.com/wck3069/Theoretical-Mechanics`（2026-11-30 已提交并发布 `gh-pages`）

> 本文件取代 2026-11-27 版本。更早的重构背景见 `HANDOFF-NEURAL.md`（11-10）与
> `MORNING-REVIEW.md`（11-11）；11-23 各轮的原始证据在 `qa/global/*-2026-11-23.md`。

## 1. 当前状态（一句话）

**七章（牛顿 → 相对论）+ 53 个交互单元（M0–M52）+ 狭义相对论章节导读单元 S7**，
由 45 个模块目录承载（部分目录用 `?mode=` / `?scene=` 承载多个单元）。
首页星图 7 行星 → 章节页 / 知识网络（`neural/`）→ 模块；AI 助教（RAG）知识库 54 单元 / 486 chunks。

> [!NOTE]
> 首页 hero、`HOMEPAGE.md`、`catalog.html` 与注册表已统一为 **54 个知识与交互单元**（含 S7）。
> 跨章知识关联共 **82 条**。SEO 计数由 `tools/apply_seo.py` 从 JSON 注册表动态生成；手工文案需同步更新。

## 2. 最近提交

```text
af2ef38 style(modules): dock right control sidebar full-height on M27/M29/M30 to match legacy modules
4ef2868 fix(chapters): restore vivid planetary portal background images behind frosted glass cards
a02442c style(modules): unify M27-M40 visual palette (solar title, glass panel, starlight buttons, eq cards) & fix Cs-137 typo
079485c fix(modules): replace raw URL query dump in M27/M29/M30 footers with readable text
86ad709 fix(modules): unify fixed viewport position of .tm-orbit-nav across all 33 modules
ef5ffd7 2026-11-23 fix(neural): close button dead on desktop preview panel
1edce75 2026-11-23 feat(site): seven-chapter cosmos restructure, true knowledge network, recovered KB
a177fa5 2026-11-23 fix(home): star-map portal iframe race and bfcache freeze
57772e0 2026-11-23 feat(modules): add M27-M30 interactive modules mined from the manuscript
104b4a5 2026-11-06 docs(deploy): record measured campus egress facts and add Wi-Fi reachability self-test
1dad1eb 2026-11-06 docs(deploy): campus NAT mapping request for a fixed site address
17ffafe 2026-11-06 feat(home): panel exclusivity, planet flight and sun fling on the star map
64f7ae8 2026-11-06 feat(tools): add static preview server and dist rebuild watcher
```

共 **>125** 次提交（M31–M52 均已提交）。`1edce75` 一次性收下 11-07 至 11-23 的大量未提交重构（403 文件，+65,925 / −8,052）。
`gh-pages` 最后发布：2026-11-30 已执行 `bash tools/publish_pages.sh`，包含 M31–M52。

## 3. 七章与单元映射

数据源：`data/chapters.json`（章 → 单元）、`data/modules.json`（单元注册表，**54 条**）。

| 章 | 名称 | 行星纹理 | 单元 |
|---|---|---|---|
| C1 | 牛顿力学 `chapters/01-newton` | 水星 | M0–M7, M31, M32, M36 |
| C2 | 变分法 `chapters/02-variational` | 金星 | M8–M10, M37, M42, M46, M48 |
| C3 | 拉格朗日力学 `chapters/03-lagrangian` | 地球 | M11–M12, M41, M44, M49 |
| C4 | 小振动 `chapters/04-oscillations` | 火星 | M13–M17, M27, M35, M38 |
| C5 | 刚体力学 `chapters/05-rigid-body` | 木星 | M18, M19, M28, M33, M39, M50, M51, M52 |
| C6 | 哈密顿力学 `chapters/06-hamiltonian` | 土星 | M20–M23, M29, M43, M45, M47 |
| C7 | 狭义相对论 `chapters/07-relativity` | 天王星 | S7, M24–M26, M30, M34, M40 |

### 3.1 单元 ↔ 目录

| 单元 | 标题 | 目录 / 入口 |
|---|---|---|
| M0 | 比奈方程 | `00-binet` |
| M1 | 有效势与轨道稳定性 | `01-effective-potential` |
| M2 | 散射与俘获 | `02-scattering` |
| M3 | 两体问题与系外行星 | `03-two-body` |
| M4 | 碰撞与变质量 | `06-collisions` |
| M5 | 圆柱脱离与运动学 | `08-kinematics?mode=cylinder` |
| M6 | 傅科摆与玫瑰线 | `14-foucault-rose` |
| M7 | 拉格朗日点 | `15-lagrange-points` |
| M8 / M9 / M10 | 等时摆 / 折射定律 / 最短路径 | `04-variational?mode=cycloid|refraction|shortest` |
| M11 | 虚功原理与静力学 | `05-virtual-work` |
| M12 | 有转动惯量的 Atwood 机 | `09-atwood-pulley` |
| M13 / M14 / M15 | 斜面滑块 / 弹簧摆 / 小车单摆 | `10-coupled-systems?scene=wedge|spring|cart` |
| M16 / M17 | 单摆周期修正 / 双摆混沌 | `08-kinematics?mode=pendulum|double` |
| M18 | 刚体几何与角动量 | `07-rigid-body` |
| M19 | 自由刚体与网球拍效应 | `17-free-rigid-body` |
| M20 / M21 | 旋转圆环上的珠子 / 磁场中的带电粒子 | `11-rotation-and-field?scene=ring|cyclotron` |
| M22 / M23 | 相空间与刘维尔 / 辛积分器比较 | `18-phase-space?scene=phase|integrator` |
| M24 | 光锥与世界线 | `13-lightcone-worldlines` |
| M25 | 相对论多普勒与车头灯效应 | `16-doppler-beaming` |
| M26 | 相对论碰撞与不变质量 | `19-relativistic-collisions` |
| M27 | 受迫振动与共振 | `20-forced-resonance` |
| M28 | 重陀螺的进动与章动 | `21-heavy-top` |
| M29 | 勒让德变换与罗斯约化 | `22-legendre-routh` |
| M30 | 双曲运动与恒固有加速度 | `23-hyperbolic-motion` |
| **M31** | **火箭方程与质量流** | `31-rocket-massflow` |
| **M32** | **二连杆雅可比与奇异位形** | `32-two-link-jacobian` |
| **M33** | **圆柱沿斜面纯滚动** | `33-rolling-cylinder` |
| **M34** | **康普顿散射运动学** | `34-compton-scattering` |
| **M35** | **周期链色散与群速度** | `35-lattice-dispersion` |
| **M36** | **位力定理与幂次势** | `36-virial-power-law` |
| **M37** | **悬链线与最小势能** | `37-catenary-min-energy` |
| **M38** | **三原子链简正模** | `38-three-atom-modes` |
| **M39** | **复摆周期与最短摆长** | `39-physical-pendulum-period` |
| **M40** | **固定靶阈能与对撞机** | `40-threshold-collider` |
| **M41** | **非完整滚动圆盘：达朗贝尔 vs 变分约束** | `41-nonholonomic-rolling-disk` |
| **M42** | **作用量二阶变分与共轭点** | `42-second-variation-conjugate` |
| **M43** | **作用–角变量与单摆分离曲线** | `43-action-angle-separatrix` |
| **M44** | **驱动旋转杆滑块：E_L 与机械能收支** | `44-driven-rod-energy-budget` |
| **M45** | **4D 保体积非辛反例与含时正则变换** | `45-symplectic-vs-volume` |
| **M46** | **自然边界条件与移动端点横截条件** | `46-natural-transversality` |
| **M47** | **哈密顿–雅可比方程、波前演化与转折点分支** | `47-hamilton-jacobi-turning` |
| **M48** | **梯度折射率 (GRIN) 光线弯曲** | `48-grin-ray-bending` |
| **M49** | **单摆松弛约束与再张紧** | `49-pendulum-slack-constraint` |
| **M50** | **旋转、万向节死锁与四元数** | `50-rotation-gimbal-quaternion` |
| **M51** | **旋转熟鸡蛋与质心抬升（Moffatt–Shimomura）** | `51-spinning-egg` |
| **M52** | **地球真空自转与自由进动** | `52-earth-vacuum-rotation` |
| S7 | 狭义相对论（章节导读） | `chapters/07-relativity` |

> [!IMPORTANT]
> **目录号 ≠ 单元号**。AI 引用、知识库、章节卡一律以 `data/modules.json` 的 `milestone` 为准。
> 新增模块 M31–M52 已创建对应目录（如 `41-nonholonomic-rolling-disk`）。

### 3.2 旧章节路径

旧七章（`01-particle` `02-system` `03-variational` `04-lagrangian` `05-oscillations` `06-rigid-body`
`07-hamiltonian`）保留为约 1.2 KB 的跳转壳（“本章已并入…”），映射见 `data/chapters.json` 的
`slug_redirects`。不要在其中写内容。

### 3.3 手稿

每章 `chapters/0N-*/manuscripts/book.html`（C1–C7 全有）+ `figs/`；C1–C3 另有 `CORRECTIONS.md`
（C1 还有 `INTRO-CORRECTIONS.md`）。由 `tools/build_web_reader.py` / `build_manuscript_toc.py` 生成。
公式用本地 `assets/mathjax/tex-svg.js`（离线）。
旧版 `hw1.html` / `intro.html` / `chapter2.html` / `variational.html` 已不存在。

## 4. 11-23 四轮工作摘要 & 11-27/11-28 新增模块

### 4.1 KB 恢复（`qa/global/kb-recovery-2026-11-23.md`）

- 11-16 误跑遗留 `tools/build_kb.py`，把 `data/knowledge.json` 覆盖回 12 模块旧编号。
- 新工具 `tools/recover_kb.py`：用 `neural/data.js` 快照 × `modules.json` 反向重建，往返 diff 为空。
- `build_kb.py` 加防回退守卫（现有 KB 更大则拒绝，需 `--force`）。**不要再用它重建 KB。**
- `ai_server.py` 提示词按 KB 动态生成；`MODULE_EQUATIONS` / `CHAPTER_KEYWORDS` / 离线 FAQ 映射对齐新编号。

### 4.2 知识网络“真网化”+ M27/M28（`qa/global/network-upgrade-2026-11-23.md`）

- `data/links.json`：**47 条边 / 20 条跨章**，4 类：method 同题异法 / limit 极限对照 / tool 共用工具 / prereq 前置路径。
- `neural/index.html`：章内贝塞尔连线、跨章胶囊、详情面板“交融 · 同题异法”区块、landing 跨章曲线 + 图例。
- 修复：语言旗标 `#tm-lang` 盖住面板 ✕；审计脚本旧路由（m5→m11）。
- 新工具 `tools/merge_kb_drafts.py`：把模块目录下的 `knowledge.draft.json` 合并进 KB。

### 4.3 星图链接失效（`qa/global/starmap-fix-2026-11-23.md`）

- 根因：`startPlanetFly()` 无 `state.flying` 守卫，慢纹理时一次点击产生 2–6 个 portal iframe；
  `popstate` 只删第一个，可见 iframe 永久盖住星图；`finishFlight` 回退跳转前不清状态，bfcache 返回冻结。
- 修复：重入守卫、建新 iframe 前清旧、popstate 全量清理、跳转前复位、`pageshow(persisted)` 兜底。
- 回归资产：`tools/qa-home/star_map_loop.py`（两模式 GREEN）。

### 4.4 M29/M30 + 桌面预览面板 ✕

- M27 13/13、M28 8/8、M29 15/15、M30 20/20 自检通过；每个模块含 `index.html` + `knowledge.draft.json` + README。
- 桌面端预览态 `closeDetail()` / `goUp()` 缺 preview 分支 → 已补；回归 `tools/qa-neural/panel_close_audit.py`。

### 4.5 M31–M40 新增（2026-11-27）

- **新增模块**：M31 (火箭), M32 (雅可比), M33 (滚动圆柱), M34 (康普顿), M35 (晶格色散), M36 (位力定理), M37 (悬链线), M38 (三原子链), M39 (复摆), M40 (阈能)。
- **数据更新**：
  - `data/modules.json`：新增 10 条记录，总数 42。
  - `data/chapters.json`：单元分配已更新（见第 3 节表格）。
  - `data/links.json`：跨章关联增至 **68 条**。
  - `data/knowledge.json`：知识库更新至 **42 单元 / 438 chunks**。
- **前端同步**：首页 hero、`HOMEPAGE.md`、`catalog.html` 计数已统一为 42。

### 4.6 M41–M52 新增（2026-11-28）

- **新增模块**：M41 (非完整滚动圆盘), M42 (二阶变分与共轭点), M43 (作用–角变量与分离曲线),
  M44 (驱动杆能量收支), M45 (4D 辛结构反例), M46 (自然边界与横截条件), M47 (哈密顿–雅可比),
  M48 (GRIN 光线), M49 (单摆松弛约束), M50 (四元数与万向节)。
- **数据更新**：
  - `data/modules.json`：新增 12 条记录，总数 **54**（M0–M52 + S7）。
  - `data/chapters.json`：M42/M46/M48 → C2；M41/M44/M49 → C3；M50 → C5；M43/M45/M47 → C6。
  - `data/links.json`：新增 L69–L82，关联总数 **82**。
  - `data/knowledge.json`：知识库更新至 **54 单元 / 486 chunks**（`char_count` 153233，每 chunk 均带 `chars`）。
- **前端同步**：章节卡、`assets/tm-seq.js`、首页星图数据与计数已更新；SEO 由 `apply_seo.py` 动态读取注册表。
- **M51/M52 补录（2026-11-30）**：两页原仅在 `index.html`/`chapters/05`/`tm-seq.js` 硬编码，现补入
  `data/modules.json`（M51 → C5）与 `chapters.json`，并由 `modules/*/knowledge.draft.json`
  + `merge_kb_drafts.py` 写入知识库；`neural/data.js` 重新生成（54 模块 / 442 sections）。

### 4.7 2026-11-30：公式与字体本地化

- **MathJax 公式不渲染（根因）**：`assets/mathjax/` 只有 `tex-svg.js` 主包，缺按需加载的
  `input/tex/extensions/*.js`；页面一旦用到 `\boldsymbol` 等扩展宏，扩展请求 404 使 typeset Promise
  整体失败，**整页公式都不渲染**。已从 `mathjax@3.2.2` 补齐全部 35 个 TeX 扩展（+552KB），
  离线校验：chapter 01 渲染 11 个公式、M21 48 个、M04 15 个、书稿 html 1288 个。
- **Google Fonts 外链 → 本地自托管**：`22f4fbe` 在 4 份 CSS 顶部加 `@import fonts.googleapis.com`、
  `index.html` 加 preconnect，违反 `check_html.py` 无外链规则，且国内网络下首屏阻塞。
  现改为 `assets/fonts/fonts.css` 自托管 Outfit / Plus Jakarta Sans / JetBrains Mono（latin 子集，12 个
  woff2 / 208KB），4 份 CSS 改为本地 `@import`，preconnect 已删除；`export_static.sh` 增加
  `assets/fonts` 拷贝。`check_html.py` 恢复 6/6 通过。
- **审核修复（本次）**：
  - `check_html.py` 仅对书稿页文末参考文献的纯 `<a href="https://…">` 放行，其余外链/资源仍严格禁止。
  - `verify.sh` 改用 `recover_kb.py --check`；`apply_seo.py` 计数动态化、单次 unescape、`lastmod` 读 git 最新提交日期。
  - 三份 CSS 补齐隐藏重复 AI 浮钮规则；四份 CSS 增加 821–1020px 导航/面板协调。
  - `ai_server.py` 补 M31–M40 方程；`tm-seq.js` 的 M0/M8 标题与注册表一致。
  - M20–M23 补齐离线 `note.html` 与右侧「阅读推导与出处」入口；M16/M17 重复 slug 由 `neural/graph.js` 的 `byModuleSlug` 列表 + hint 消歧。
  - `index.html` 的 `hiTexture()` 将 `2k_*.webp` 映射到 `assets/textures/hi/*.webp`，保留 `sm/sun.webp`。

### 4.8 本机模型基准：Qwen3.6-35B-A3B vs 现有 IQ3_S（2026-11-30）

环境：RTX 5090 D v2 24GB · EPYC 7763 64C · 503GB RAM · Ubuntu 24.04.4 / CUDA 13.2 · strata 引擎 0.1.52。
协议：`strata bench run` 标准套件 standard-v1（warmup + performance short/4k/16k 各 3 次 + 12 项 sanity，thinking 开，
512 token 上限）。两次运行同机同协议，唯一变量是模型。

| 指标（中位数） | qwen3.8-flash-next-iq3_s | qwen3.6-35b-a3b-ud-q4_k_xl |
|---|---|---|
| 量化 / 上下文 | IQ3_S / 131072 | UD-Q4_K_XL / 65536 |
| 短问答 decode | **49.1 tok/s** | 23.9 tok/s（首次 61.6，稳态 23.7） |
| 4K prompt decode | **54.2 tok/s** | 29.3 tok/s |
| 16K prompt decode | **53.8 tok/s** | 21.7 tok/s |
| 4K prompt 吞吐 | 1807 tok/s | **2288 tok/s** |
| 16K prompt 吞吐 | **3506 tok/s** | 2348 tok/s |
| TTFT 短 / 4K / 16K | 1.10 / 2.29 / **4.71 s** | **0.37** / **1.78** / 6.98 s |
| sanity（instruction/retrieval/tool） | 12/12 | 12/12 |
| 加载后基准耗时 | 2 min 21 s | 6 min 19 s |

结论：**默认服务继续用 iq3_s**——decode 约为 35B 的 2 倍、16K 长上下文吞吐也更高；Qwen3.6-35B-A3B 的优势是
首 token 更快（短/4K）和显存占用小（Q4 专家在 24GB 上部分驻 RAM，decode 受内存带宽限制），适合低延迟短问答、
显存紧张或视觉场景，也可作对照模型。安装：`strata install -- --family qwen36 --model UD-Q4_K_XL --source modelscope --no-start --yes`
（HuggingFace 直连不通，走 ModelScope）；启动脚本 `run-qwen36-ud-q4_k_xl.sh`，run config
`~/.local/share/strata/install/strata-qwen36-ud-q4_k_xl.json`。
**基准完成后（2026-11-30）已删除该模型**（models 23G + packs 9.5M + run config/启动脚本，共腾出约 23GB；
`strata models list` 现只剩 `iq3_s`），需要时按上面的命令重装。

证据（本机，未入库）：`~/bench-results/2026-11-30-standard-rtx-5090-d-v2-3d98e674/`（iq3_s）与
`...-c83b584b/`（qwen36），各含 `results.json` + `README.md`。`strata bench compare` 要求两次运行 model_id 相同，
跨模型只能人工汇总（上表）。

### 4.9 server.js 接入本地模型（TM_AI_BASE / TM_AI_MODEL）

`server.js` 已实现 OpenAI 兼容上游，不需要改路由；只要环境变量 + 一处 token 上限：

- `TM_AI_BASE=http://127.0.0.1:8080/v1`（代码会拼 `/chat/completions`，必须带 `/v1`）
- `TM_AI_MODEL=qwen3.8-flash-next-iq3_s`（取 `/v1/models` 的 id；35B 则为 `qwen3.6-35b-a3b-ud-q4_k_xl`）
- `TM_AI_KEY=local`：`server.js` 要求 key/base/model 三者都非空才走上游（否则 503 回退离线检索），strata 本地不校验 key
- `TM_AI_TIMEOUT=300`：思考型模型单次可能超过默认 120 s
- 建议把 `server.js:171` 的 `max_tokens: 220 / 500` 提到 `1200 / 2000`；实测 220 时 iq3_s 会 `finish_reason=length` 截断。
  可选：请求体加 `chat_template_kwargs:{enable_thinking:false}` 降低时延；`reasoning_effort` 对 strata 无效果。
- 注意 `tools/export_static.sh` 不拷贝 `server.js`/`package.json`，GitHub Pages 仍是离线检索；该接入只对 `node server.js`（本机未装 node，可用 bun）生效。

## 5. 首页 / 星图要点

- 数据：`index.html` 内联的 `window.TM_MODULES`（← `data/chapters.json`，7 行星 = C1–C7）与
  `window.TM_SUBMODULES`（← `data/modules.json`）由 `tools/apply_home_data.py` 幂等重写；改注册表后要重跑它。
- 纹理：`assets/textures/2k_*.webp`（Solar System Scope，CC BY 4.0，见 `LICENSE.txt`），另有
  `assets/textures/hi/`（飞行时加载的高清版）与 `sm/`；太阳 `2k_sun.webp`、`nasa_sun_cme.webp`。
- 点击行星：飞行动画 → 章节/知识网络 portal iframe（`startPlanetFly` / `finishFlight`，见 4.3）。
- 以下 11-01 记录的细节仍有效：太阳 R≈92 px 随 `systemZoom` 缩放；滚轮缩放 0.45–2.6 仅在太阳盘内生效；
  拖动太阳平移整个系统；行星自转系数 `0.1`（`updatePlanets()`）；三层遮挡绘制；30fps、DPR≤1.25、后台暂停。
- 全站（除首页）使用 `assets/cosmos/` 星空设计系统；中英双语层见 `tools/build_i18n.py` / `assets/i18n/`。

## 6. 运行与部署（systemd 用户服务，均 active）

| 服务 | 作用 | 端口 |
|---|---|---|
| `tm-static-sync` | 监视源码，自动重建 `dist/` | — |
| `tm-static-server` | `tools/static_server.py` 读 `dist/`，注入 live-reload | 127.0.0.1:8081 |
| `tm-demo-tunnel` | cloudflared quick tunnel → 8081（开放预览，无登录） | — |
| `tm-login` | `~/TM-Login/app.py` 姓名登记门禁（Flask/waitress） | 0.0.0.0:8090 |
| `tm-tunnel` | cloudflared quick tunnel → 8090（登录门 = 网站 + AI） | — |
| `tm-ai` | `tools/ai_server.py` RAG 助教（Basic Auth，由登录门注入） | 127.0.0.1:8765 |
| `tm-backup.timer` | 每日备份登录数据库 | — |

另有手动进程：`tools/static_server.py --port 8123`（源码根直服预览）及其 cloudflared 隧道（11-16 起）。

当前 quick tunnel 地址（**重启即变**，以文件为准）：

- 开放预览：`~/.local/state/tm/demo-url`（→ `/tmp/tm-demo-url`）
- 登录门：`~/.local/state/tm/login-url`（→ `/tmp/tm-login-url`）
- GitHub
