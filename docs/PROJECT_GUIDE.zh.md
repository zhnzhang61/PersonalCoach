# PersonalCoach — 项目总览

[English](PROJECT_GUIDE.md) · **中文**

项目怎么搭的、还剩什么没做，以这份为准。**唯一**的 doc——取代之前散落的一整套
（architecture、coach_brain_design、coach_chat_design、mcp_tools_design、
IMPROVEMENTS、CI、langsmith-setup、PROMPT_CHANGELOG）——那些是某个时间点的
笔记，随着代码推进逐渐过期。本文反映**当前**状态（2026-05-28）。

> Prompt changelog 现在在 [§3.4.3](#343-prompt-版本管理)；LangSmith 接入在
> [§3.4.4](#344-可观测性--traces--langsmith)；Garmin token 设置（以前在
> README 里的 429 绕过流程）在 [§3.2](#32-authentication)。

---

## 目录

- [1. 概述](#1-概述) — 这个 app 是什么、大图
- [2. 前端](#2-前端) — Next.js web，5 个 tab
- [3. 后端](#3-后端)
  - [3.1 Data processor](#31-data-processor) — 数据层
  - [3.2 Authentication](#32-authentication) — Garmin + Google OAuth
  - [3.3 MCP tools](#33-mcp-tools) — agent 能调什么
  - [3.4 AI / Coach](#34-ai--coach)
    - [3.4.1 Coach brain](#341-coach-brain--记忆模型四个输入流) — 记忆、模型、4 个输入流 **（长）**
    - [3.4.2 Coach chat](#342-coach-chat--session-设计) — session 边界的聊天
    - [3.4.3 Prompt 版本管理](#343-prompt-版本管理)
    - [3.4.4 可观测性](#344-可观测性--traces--langsmith) — JSONL traces + LangSmith
    - [3.4.5 档案 + 周期配置采集](#345-运动员档案-a--周期配置-b-采集) — A/B intake 进 CME
- [4. 工程债](#4-工程债) — CI、测试、tracing、repo 重组、未决缺口 **（最长）**
- [5. 附录](#5-附录) — 存储一览、provider 路由、文档沿革

---

## 1. 概述

单用户、iPhone 优先的 AI 跑步教练。一个用户（owner）跟一个常驻教练 agent
对话，agent 推理的依据包括：Garmin 传感器数据、恢复指标、计划日历、主观
check-in，以及一份累积的长期记忆（过去的 topics、episodes，和描述用户身体
行为规律的统计模型）。

项目分两半：

- **前端** — `web/`，Next.js app，5 个 tab。
- **后端** — `backend/`，一个 FastAPI 进程 + 一个 MCP 子进程。可拆成：data
  processor、authentication、MCP tools，和 AI/coach 层（记忆 + 模型 +
  prompt + LangChain + LangSmith）。

```mermaid
graph TB
    classDef ext fill:#fff3e0,stroke:#e65100,color:#000
    classDef db fill:#e8f5e9,stroke:#1b5e20,color:#000
    classDef proc fill:#e3f2fd,stroke:#0d47a1,color:#000
    classDef frontend fill:#fce4ec,stroke:#880e4f,color:#000

    subgraph Browser["📱 浏览器 (iPhone / 桌面)"]
        WebApp["<b>web/</b> — Next.js 16<br/>5 tabs: Health · Activity ·<br/>Training · Coach · Setup"]:::frontend
    end

    subgraph APIProc["🖥️ api_server.py — :8765 (FastAPI)"]
        API["<b>api_server.py</b><br/>~89 个 HTTP 端点<br/>+ Garmin/Google OAuth"]:::proc
        AC["<b>agentic_coach.py</b><br/>LangGraph create_react_agent<br/>SSE 流式 · session 线程"]:::proc
        CME["<b>cognitive_memory_engine.py</b><br/>topics · episodes · models ·<br/>decisions · pending"]:::proc
        DP["<b>data_processor.py</b><br/>RunActivity / ManualActivity<br/>.fit → derived JSON"]:::proc
        LP["<b>llm_provider.py</b><br/>provider 路由 + fallback"]:::proc
        SEED["<b>seed_models.py</b><br/>5 个统计模型 refit"]:::proc
        TRACE["<b>trace_logger.py</b> + <b>langsmith_setup.py</b>"]:::proc
    end

    subgraph MCPProc["🔧 MCP 子进程 (stdio)"]
        MCP["<b>personal_coach_mcp.py</b><br/>~32 个工具，包 api_server"]:::proc
    end

    Gemini["☁️ Gemini API<br/>3.1-flash-lite + embedding-2"]:::ext
    Groq["☁️ Groq API<br/>llama-3.3-70b"]:::ext
    Garmin["☁️ Garmin Connect"]:::ext
    GCal["☁️ Google Calendar (读写)"]:::ext
    LS["☁️ LangSmith (可选)"]:::ext

    ChatDB[("📂 chat_memory.db<br/>checkpoints · session_meta")]:::db
    CMEDB[("📂 cognition.db<br/>topics · episodes · models ·<br/>topic_decisions · pending")]:::db
    FS[("📂 data/<br/>garmin dumps · derived/ ·<br/>manual_inputs/ · traces/")]:::db

    WebApp -- "/api/* · /oauth/* 代理" --> API
    API --> AC & CME & DP & SEED
    AC -- "create_react_agent (SSE)" --> Gemini
    AC -- "tool calls" --> MCP
    AC -- "checkpoints" --> ChatDB
    AC -. "接好后自动 trace" .-> LS
    LP --> Gemini & Groq
    CME --> CMEDB & LP
    DP --> FS
    SEED --> CMEDB
    MCP -. "HTTP 回到 FastAPI" .-> API
    API -. "spawn -m backend.garmin_sync" .-> Garmin
    API --> GCal
```

**状态：** coach-brain 路线图 Phase 0 → Phase 3 全部完成。四个输入流全部
就绪；模型库里有 5 个统计模型；后端 799 个测试通过。路线图细节见
[§3.4.1](#341-coach-brain--记忆模型四个输入流)，剩余工作见 [§4](#4-工程债)。

---

## 2. 前端

`web/` — Next.js 16（注意：这是较新的 Next.js，跟老版本有 breaking changes；
改路由/server 约定前先读 `node_modules/next/dist/docs/`）。React Query 取数。
Tailwind。iPhone 优先布局。

**两套外壳，一套页面。** 宽度小于 `lg`（1024 px）时是手机布局：固定的
`BottomNav`，单列。从 `lg` 起，`SideNav`（固定在左侧的导航栏，宽度
`--side-nav-w`）取代底部栏，内容区向右让出导航栏的宽度，`--bottom-nav-h`
变成 0，所以按底部栏高度定位的东西（Coach 的输入框）会贴到真正的底边。两个
导航都渲染 `NAV_ITEMS`（`components/nav-items.ts`）。页面放宽到
`max-w-6xl`，用普通的 grid class 变成双列——DOM 顺序就是手机上的顺序，所以
没有哪个页面有单独的桌面版结构：Health 把你填的和手表测的并排，下面是两张
30 天图表；Activity 每 row 两张 run 卡片；Training 把跑量图和日历并排、待跑
课表和力量课图解并排（coaching tips 在下面占满宽度）；run 页面把地图放在每圈摘要旁边（地图长到和摘要
一样高），曲线（更高）和表格在下面占满宽度。

**五个 tab：**

| Tab | 路由 | 内容 |
|---|---|---|
| Health | `/` | 按阅读顺序:今天(睡眠和 HRV 两个数字及其 14 天基线,加一句话解读,点它进入 Coach)、打卡(列出各项分数;Edit 打开评分)、情境(出行 / 生病 / 生活压力;点一行展开后可删除,`+ Log` 新增)、30 天 HRV 与静息心率图、30 天睡眠图。`/health/sleep` 是昨晚的睡眠详情 |
| Activity | `/activity` | 跑步列表 + 单次详情（`/activity/[id]`）：地图（仅户外）→ run 汇总块 → 折叠的遥测抽屉（呼吸-心率散点 + 可翻转的呼吸×心率蜡烛图，对比自身历史）+ "Ask AI about this run" |
| Training | `/training` | 按阅读顺序:未来 14 天的计划训练(点一行打开该节课的全屏只读页,Edit 和 Delete 在只读页里,`+ Add` 新建)、力量课图解(只读:`GET /api/strength-sessions` 读 `data/manual_inputs/strength_sessions.json`,图片在 `data/exercise-images/`,经 `GET /api/exercise-images/{name}` 提供;两处都由 coach 维护,加动作不用改代码)、日历(月视图;手机上事件显示为彩色横条,选中那天的事件列在月历下方)、历史图表、周期(周期/周选择、总量、强度分布表、每周里程)、coaching tips(只读,默认折叠,coach 经 `POST /api/coaching-tips` 追加) |
| Coach | `/coach` | session 制聊天线程(流式)。操作行(Make plan / Review health / Memory、End & save)固定在细标题栏下方;回复是 markdown,样式由 `globals.css` 里的 `.coach-md` 提供(项目没有装 typography 插件);day dividers;agent 工作时实时显示工具调用 chips(答案落地后隐藏);没有文字的一轮不显示气泡 |
| Setup | `/setup` | Garmin 同步（显示数据源，默认官方 API）、Strava 连接、训练周期；下拉刷新触发 7 天窗口同步（每天两次的 LaunchAgent 跑官方同步，30 天窗口） |

**Run 详情页（`/activity/[id]`）——三个块（#113）：**

1. **地图** — 只有户外 run 才有。跑步机 run 没有 GPS，就干脆不渲染这个块
   （而不是留一个空占位）。路线按配速上色（蓝=慢 → 黄 → 红=快），带一个小图例；
   `get_run_route` 在 polyline 之外还返回 `progress` / `pace_min_mi` /
   `pace_scale`，色阶取这次跑步自己的 p10–p90 配速，这样一个红灯或一次冲刺
   不会把色阶拉长。轨迹没有时间戳时退回单色线。
2. **`RunSummaryBlock`** — 两种 run 类型共用的那一个模块：顶部
   **距离 / 平均配速 / 时间** → 各强度 **chips** → 逐圈 **强度条**
   （条色 = 标注的强度，右侧 HR，Rest 圈画成细灰条）。条宽 ∝ 速度，但在
   非 Rest 的行之间把 min-max **放大映射到 40–100%**——直接用原始比例的话，
   配速接近的圈根本看不出区别。
   户外由 GPS 喂数据，室内由跑步机模型喂——同一个组件、同一套视觉语法，
   只是坐标系不同。取代了旧的 `LapTable` + `TreadmillEstimateCard`
   （两个都已删除）。
3. **判断句行 + `TelemetryDrawer`**（PR #114）— 折叠图表上方的跑后判断
   句。判断句是**条件触发的池子**，不是固定仪表盘：每条自带触发门槛，
   每次跑只显示有资格回答的那几条，attention 优先，正常项折叠成一行
   「其余 N 项正常」。点带锚点的判断句会展开抽屉并高亮图上对应窗口——
   上面是结论，下面是收据。池子四条（全是用户真实会问的问题；HR 漂移
   在设计中被否了两次——全程版死于课程结构 + 出发上坡回程下坡的地形，
   段内版回答的是这位前快后慢跑者从来不问的问题）：标注 vs 客观 /
   Rest 段恢复（HRR60 对个人基线）/ L/R 疲劳不对称 / Easy 纯度。

   图表现在知道自己在画什么：强度底色 + 图顶 6px **全饱和色带**（相邻
   暖色在低透明度下分不开——识别靠色带）+ 色点图例、lap 边界刻度、
   attention 锚点的琥珀收据带、以及常驻的灰色**海拔剪影**压在图底约
   1/4 高度（地形即归因上下文——骑在坡上的 HR 鼓包自己解释自己）。
   Elevation 不再有 tab；剪影就是它的渲染。tab 顺序：HR / Pace /
   Cadence / L/R / Resp / Stride / GAP / Power / GCT / V.osc / V.ratio /
   Stamina / Perf.——这次跑步有这个指标才显示对应的 tab（室内没有 GAP，没戴
   胸带就没有跑步动态）；任意两个可以叠在左右两条轴上。触地时间和两个垂直指标
   的轴按 p2–p98 取范围，这样停下来时的一个 0 值不会把整条线压扁。跑步机 run 的 Pace tab 挂常驻警示
   （腕表配速偏慢 ~1 min/mi；形状可信、数值不可信）。

   两个专属视图：**L/R** 以 50% 为轴、49–51 舒适带、轴域按 p99 偏差
   （单点毛刺不许缩放坐标系）、刻度钉死 49/50/51、副标题是判断句的三段
   轨迹。**Resp** 有「曲线 | 关系」切换；关系 = Resp×HR 散点（点色 =
   强度标签）+ 后端的折线拟合 + 虚线拐点标记 ≈ 通气阈。

4. **`RunFullStats`** — 完整记录，看细节不用再开 Garmin Connect。一个接口
   `GET /api/runs/{id}/stats`（`DataProcessor.get_run_full_stats`）返回四样
   东西，各占一个可折叠的区块：**每圈表格**，所有 column 都在（距离、时间、
   配速、GAP、平均/最高心率、呼吸、步频、步幅、触地时间和左右平衡、垂直振幅/
   比例、功率、爬升/下降；这次跑步没有数据的 column 直接不显示，手机上表格
   横向滚动）；**全部统计**，分组显示（距离和时间、心率、training effect、
   跑步动态、功率、海拔、呼吸、身体、主观感受）；**心率和功率区间时长**；
   这次跑步里的**各距离最快分段**。每个值都带数字 + 单位 + 显示字符串，组件
   不做单位换算。跑步机的配速和距离会标注是手表估计值，并且不显示最快分段。

强度标签有**统一的视觉词汇表**，定义在 `lib/effort-colors.ts`（暖色阶，
随强度由浅到深，跟 coach 的 zone 排序一致）。chips、逐圈强度条、画笔编辑
器的笔刷都从这里取色，所以同一个主观强度在任何地方看起来都一样。未知/历史
遗留的自由文本标签回退到中性色，而不是让取色崩掉。

**强度标注——`EffortPaintEditor`（#113）。** 圈标签是用户的**主观**强度，
又正好是跑步机模型的训练输入，所以录入必须够便宜。编辑器做成画笔式：先选
一支笔刷（每个强度标签一个 chip），然后**点一行**把它刷上，或者
**长按 350 ms 再拖**扫一整段。行就是汇总块里的那套强度条，而笔刷面板放在
列表**下面**——手机上正好在拇指够得着的位置。两个批量快捷键：**Paint all**
和 **Prefill from HR**（从 `GET /api/runs/{id}/suggest-labels` 拿一版初猜，
见 §3.1）。在用户保存之前什么都不会落盘。取代了原来逐圈 checkbox + 下拉框
的表单。

**关键 client 模块（`web/lib/`）：**
- `api.ts` — `apiGet/Post/Put/Delete` + `streamSSE`（流式聊天的 SSE 帧解析）
- `effort-colors.ts` — 共用的强度色阶 + 标签排序/缩写
- `hooks/use-coach-session.ts` — localStorage 存当前 `thread_id`
- `coach-errors.ts` — 把 provider 限流/代理超时分类成友好的中文提示 + 重试建议
- `todays-read.ts` — "Today's Read" 句子的按天缓存
- `format.ts` — 日期/配速/距离格式化
- `types.ts` — 所有 TypeScript 接口（对应后端响应结构）

**每张卡的硬规矩（踩了 3 次坑总结的）：** 每个 React Query `useMutation`
必须渲染 `isError`；每个 `useQuery` 必须把 `isError` 跟空状态分开；持有
mutation 的 modal 要有 `isMounted` 守卫。见 memory 里的
`feedback_no_silent_mutation_errors.md`。

**前端布局的坑（踩了才会的——每条都是在 iPhone 上测出来、又在 review 里被
拦下来的）。** 下面四条都在搞懂之前多走了一个来回；改布局/样式时如果"在真机
上看着差不多对"，先排查这几条：

1. **别把 `sticky` 放进 `flex flex-col` 的父容器里。** 当 sticky 的包含块是
   一个 flex 列时，`position: sticky` 会悄悄失效——元素照样滚走，不会钉住。
   Coach 的标题 + action pills 必须提到一个专门的 `sticky` 外层里（不能放在
   flex 的对话容器里）才能在移动端 Safari 正确钉住。（#99）
2. **Server Component 里的 `new Date()` 会被冻结在构建时。** 静态生成只算
   一次、把日期烤进 HTML；就算是按请求动态渲染，也是用*服务器*时区而不是用户
   时区。要反映访客本地时间的日期/时间，放进一个极小的 client component
   （`TodayEyebrow`）里，用首渲染为空 + `useEffect` 延迟求值——见
   `today-eyebrow.tsx` 顶部的注释块。这跟 #84 给 agent prompt 修的时区坑
   是同一个。（#99）
3. **绝不要独立地硬编码另一个组件的固有高度——共享一个 CSS 变量。** Coach
   的输入框靠把自己 sticky 的 `bottom` 偏移到正好贴在 `fixed` 的 `BottomNav`
   上方。在输入框的 CSS 里重新敲一遍 nav 的像素高度，会把两个文件耦在一起却
   没有任何关联：以后改 nav（图标变大、padding 微调、标签字体）就会悄悄让输入
   框错位。现在 nav 的高度只活在 `globals.css` 里一处 `--bottom-nav-h`（放在
   `:root`，因为 nav 和输入框是兄弟子树、否则共享不到继承的变量）；nav 自身的
   高度和输入框的偏移都读
   `calc(var(--bottom-nav-h) + max(env(safe-area-inset-bottom), 4px))`。（#101）
4. **`fixed`/`sticky bottom-0` 的元素会和 `fixed` 的 `BottomNav` 抢同一个
   位置。** nav 是 `z-40`、会赢，把其它声明 `bottom-0` 的东西的底部挡住。要
   偏移到 nav 上方（见第 3 条）而不是共用这个槽位。这个 bug 藏了一阵子，是因为
   矮输入框只丢了底部几像素；等输入框长到三行就一眼看出来了。（#101）

---

### 字体与字号系统(v2,逐页迁移)

定义在 `web/app/globals.css`。字号按 iOS 的文字样式定,因为这个 app 主要在手机上看。

| Class | 字号 | 用在哪里 |
|---|---|---|
| `text-display` | 44px | 最醒目的数字 |
| `text-title-lg` | 34px | 页面标题 |
| `text-title` | 22px | 卡片的主标题 |
| `text-heading` | 20px | 分区标题 |
| `text-body` | 17px | 需要读的正文 |
| `text-callout` | 15px | 次要说明、状态、按钮 |
| `text-caption` | 13px | 来源、时间、提示 |
| `text-label` | 12px | 小号大写标签;这是下限(图表刻度可以用 11px) |

- **组合规则:一张卡片里最多两种字号。** `text-body` 加粗写结论,`text-callout` 写支撑它的内容(按钮也是这一级);两者靠粗细和颜色区分,不靠第三种字号。分区名称放在卡片上方,用 `text-heading`;来源之类的附带信息放在卡片下方,用 `text-caption`。只有大数字(`text-display` 加一种辅助字号)是例外。一整页应该只需要五种字号:34 / 20 / 17 / 15 / 13。
- 同类事物的列表放在一张卡片里,用分隔线分成多行,不要每项一张卡片;点一行就在原位打开编辑,删除这类危险操作放在编辑表单里面。
- 编辑表单按 iOS 编辑页的结构:Cancel 和确认操作是标题两侧的文字按钮;字段放在一个分组列表里,一行一个字段,左边是名称、右边是值;危险操作单独成一组放在下面,确认时是两个一样大的按钮。
- 不要直接显示浏览器原生的日期框和下拉框:不同浏览器画出来不一样(iOS 上两个日期框并排会重叠)。显示我们自己的文字,把真正的控件透明地盖在整行上(见 `web/components/ui/form-rows.tsx` 里的 `NATIVE_OVERLAY`)。
- 每个 class 自带行高(标题还带字重和字间距),不要再配 `leading-*`。
- 字体:`--font-ui` 是系统界面字体。在 Apple 设备上它就是 San Francisco(中文是苹方),由系统提供;其他平台用 Geist。`--font-ui-rounded`(class `font-rounded`)是 SF Rounded,用于数字。
- v2 里的控件:按钮文字 15px、最小高度 44px;输入框 17px。
- 页面在根元素上加 `type-v2` 即启用。目前所有页面都已迁移(`/`、`/health/sleep`、`/activity` 及其两个详情页、`/training`、`/coach`、`/setup`)。字体是全局的(`--font-sans` 对应到 `--font-ui`)。新页面也要加 `type-v2`,否则标题会退回旧的衬线体。
- v2 页面的公用部件在 `web/components/ui/`:`section.tsx`(`Section` = 上方标题加下方注释;`Surface` = 卡片;`SurfaceMessage` = 加载/错误/空状态的一行字)、`segmented.tsx`(几选一)、`stat-tile.tsx`(一个数字加名称)、`select-row.tsx` 和 `form-rows.tsx`(分组表单的各种行、带 Cancel / Save 的标题栏、带确认的删除组)。写新页面先用这些拼,不够再写新的。
- 页面标题(`page-header.tsx`):大标题随页面滚走,之后顶部淡入一条 44px 高、写着同样标题的细栏。
- 12px 下限的固定例外:底部导航栏的文字和图表坐标轴刻度是 11px。
- 先读后改:点一行打开的是该条目的只读页(`training/workout-sheet.tsx`),Edit 是只读页里的一个操作。
- `web/lib/utils.ts` 把这八个字号名登记给了 tailwind-merge。新增字号 token 时那里也要加,否则 `cn()` 会把它当成颜色,和 `text-muted-foreground` 放在一起时丢掉一个。

## 3. 后端

`backend/` Python 包。FastAPI 进程（`api_server.py`）是唯一数据源——其它
需要数据的地方都通过 HTTP 调它，而不是直接 new 一个 `DataProcessor`（避免
两个实例在同一批 JSON 文件上打架）。

### 3.1 Data processor

**`data_processor.py`** — 纯数据层。无 LLM、无 HTTP；读 `data/*.fit` +
Garmin JSON dump + 手动输入，归一化成 typed 结构。

- `RunActivity` / `ManualActivity` dataclass — 对原始 Garmin/手动记录的
  typed 视图（配速、HR、步幅、爬升、地面类型）。
- `get_health_stats()` — 每日健康台账（sleep_hours, rhr, hrv, stress,
  run_miles）——喂 HRV/睡眠/里程模型。
- `compute_route_profile(activity_id)` — 从遥测算坡度分布 + 爬升/下降
  （P5）。
- `suggest_lap_categories(activity_id)` — 给画笔编辑器预填按钮用的初猜强度
  标签：微小圈（<30 秒或 <0.05 mi——autolap 抖出来的碎圈）和走路圈（步频
  <140 spm）判为 **Rest**，其余按该圈平均 HR 取用户自己 HR 区间的
  `rpe_label`。这里**故意**只用最笨的规则——HR 在短间歇里滞后、在高温下
  漂移，所以用户是在这版基础上改；按钮只需要把最常见的情况（匀速跑）压
  成一次点击。端点 `GET /api/runs/{id}/suggest-labels`；只是建议，保存前
  不落盘。**它们依然是主观强度标签——预填是打字快捷方式，不是在宣称
  HR 就等于标签。**
- CRUD：check-in、计划训练、训练周期块、手动活动、用户 HR 区间。
- **规矩：** 所有 shaping/聚合都在这里；dashboard/UI 只调函数 + 渲染。数据
  同时为 UI 和 AI 成形——数值 + 预格式化字段并列，单位自描述。

**`treadmill_model.py`** — 跑步机 run 的"路面等效"配速/里程估算。室内
手表(腕部加速度计,慢 ~1 min/mi)和传送带显示(越快虚越多)都不可信,
唯一可信的是心率带 HR + 步频。模型在用户的**户外 GPS 圈**上拟合
`stride ~ cad + HR + HR² + cad·HR + hinge(T−15°C) + warmup(12−t) + drift(t)`
(逐圈已标注、Rest 圈剔除、滚动 150 天窗口以跟踪当前体能;数据薄则放宽
到 300 天,不足 120 圈则拒绝 → HTTP 503)。拟合缓存在
`data/derived/treadmill_model.json`,任何 `run_*_meta.json` 变动或跨天
会懒惰重训。预测按 1% 坡 / 78°F 假设在 HR+步频曲线上积分;步频 <140
只计时间不计距离。端点 `GET /api/runs/{id}/treadmill-estimate`;前端由
`RunSummaryBlock` 在 run 详情页渲染。

**Garmin 圈按模型坐标重新计价（#113）。** 跑步机的圈边界是诚实的**时间**
标记——用户确实按了按钮，强度标签也挂在这个圈上——但这个圈的**距离**是
腕表在猜。所以 `predict_run` 除了 run 总量之外还返回：

- `estimate.laps` — 每个 Garmin 圈一行，含模型积分出来的距离/配速、按时长
  加权的 HR、以及该圈的强度类别。行与 `lap_categories` 严格 1:1，标签不会
  错位到别的圈上，同时显示的每个数都是模型的而不是腕表的。
- `estimate.category_stats_model` — 模型坐标下的各强度聚合（剔除 Rest），
  也就是汇总块 chips 渲染的那份数据。

这个差别不是装饰性的：在 NYC W7D4 那次渐进跑上，腕表把 Hold Back Easy 段
算成 10.0 mi · 10:42，模型算出来是 9.4 mi · 11:11。

**`run_verdicts.py`**（PR #114）— 跑后判断句池。四条条件触发的判断
（标注 vs 客观 / Rest 段恢复 / L/R 疲劳不对称 / Easy 纯度），各带显式
门槛；没点亮的进 `not_fired` 附原因，UI 和 agent 都能区分「查了没事」
和「没法查」。端点 `GET /api/runs/{id}/verdicts`。数值 + 预格式化并
列；锚点是累计圈时长钟上的 `{start_sec, end_sec}`，前端据此高亮精确
窗口。关键内部参数：区间错配用 45s 平滑（恢复用 15s——HRR60 要锐度）、
段首 105s 赦免（60s HR 响应 + 45s 平滑器记忆）、HRR60 起点取 Rest 边界
前的峰值。`hrr.rest_recovery_baseline` mean_std 模型（90 天窗口——
间歇课太稀疏）进 `REFIT_REGISTRY`。

**`compute_resp_hr_relation`**（data_processor，PR #114）— Resp×HR
配对样本（30s 平滑、每 ≥15s 一对、只取跑步样本即步频 ≥140——站立/
走路样本把静息 HR 和仍在高位的呼吸配在一起，会把低段斜率拖成负）+
连续折线拟合。拐点 ≈ 通气阈；只在 HR 跨度 ≥25 bpm 且斜率增益 ≥ 每
10 bpm +0.2 br/min 时报告，否则 `no_fit_reason` 说明哪个门槛没过。
端点 `GET /api/runs/{id}/resp-hr`。首次真实结果：用户户外 VT ≈ 154
bpm（以下每 10 bpm +1.9 br/min，以上 +8.5）；跑步机拐点 ≈ 146。

### 3.2 Authentication

两个外部 auth 流程；**app 永远不碰密码**——用户自己登录，app 只存拿到的
token。

- **Garmin（官方，配置了 key 就默认用它）** — Garmin 的 Personal API。
  一个长期有效的 key（`.env` 里的 `GARMIN_PERSONAL_API_KEY`，在
  connect.garmin.com → Settings → Personal API Key 创建，最长一年）每次运行
  时换成 24 小时的 bearer token；没有需要手动刷新的东西，所以可以无人值守。
  `backend/garmin_official_sync.py` 负责拉数据，由 `POST /api/sync/garmin`
  通过 `python -m backend.garmin_official_sync` 触发
  （`source=auto|official|legacy`；"auto" = 有 key 就用官方）。见下面的
  *官方同步*。
- **Garmin（旧，保留用于对比）** — `backend/garmin_ticket_login.py` 把手动
  拿到的 Service Ticket 兑换成长效 garth OAuth2 token（"429 绕过流程"，见
  下面的设置）。`backend/garmin_sync.py` 再用它拉活动 + 每日健康，通过
  `python -m backend.garmin_sync`。Setup 页的 "Run legacy sync instead"
  可以手动触发；training status / readiness、比赛预测、装备仍然只有它能拿到。
- **Strava** — `backend/strava_client.py`，用户自己建的 API 应用（`.env` 里的
  `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET`）。OAuth 在
  `/oauth/strava/start` → `/oauth/strava/callback`，scope 是
  `activity:read_all,activity:write`，token 在
  `data/oauth/strava_token.json`（refresh token 会轮换，每次刷新都把新的存下来）。
  授权要在 Mac 上做：回调域名是 `localhost`。只做两件事：保存 run 的名字
  （`PUT /api/runs/{id}/laps`）时顺手把 Strava 上对应的活动改名，尽力而为，
  结果在响应的 `strava` 字段里；`GET /api/runs/{id}/strava/open` 302 跳到
  Strava 的活动页（是普通链接，这样 iOS 才会交给 Strava app 打开）。对应的活动
  按开始时间找（±5 分钟，取最近的），因为 Garmin→Strava 的同步没有共同的 id。
  - **政策约束（Strava API Policy，2026-06-01 生效）：** Strava 的数据不能进入
    任何 AI 应用，缓存最多 7 天。所以从 Strava 读到的东西不落盘、不写日志、不给
    教练；id 对应关系只放在进程内存里；标题用我们自己的数据生成。以后扩展时保持
    这一条。
- **Google Calendar** — `google_calendar.py`。OAuth 在
  `/oauth/google/start` → `/callback`。Scope 是 `calendar.events`
  （读+写；我们把 AI 排的训练写进用户日历）。增量授权用
  `include_granted_scopes=true`。Token 在 `data/oauth/google_token.json`。
  - **坑（搭进去一整段 debug）：** 别同时列 `calendar.readonly` 和
    `calendar.events`——Google 会合并成只给 `events`，触发 `oauthlib`
    的严格 scope 检查 → callback 报错 → 静默"未连接"。只列
    `calendar.events`。
  - **坑——「Testing」状态下 refresh token 7 天过期（又搭进去一段，
    2026-06-08）：** Google OAuth 应用处于 **「Testing」** 发布状态时，
    对 `calendar.events` 这类非平凡 scope 签发的 refresh token **7 天后
    过期**。症状：能用一周，然后 `refresh()` 抛
    `invalid_grant: Token has been expired or revoked`，Training 页静默
    显示首次「Connect」。**修法：** 把 OAuth 应用发布到 **Production**
    （APIs & Services → OAuth consent screen → *Publish app*；自用不需要
    Google 验证，接受「未验证应用」警告即可），再重新授权一次拿到长效
    refresh token。`connection_state()` 现在区分 `"expired"`（token 被拒
    → **Reconnect**）、`"disconnected"`（从没连过 → **Connect**）和
    `"error"`（够不到 Google 去刷新——网络抖动——→ 中性提示、不催重连），
    所以 UI 既不会把过期的连接当成从没连过，也不会因为一次网络抖动就喊重连。

##### Garmin token 设置（429 绕过流程）

Garmin 现在全面启用了严格的 Cloudflare 防爬虫。用 Playwright 等自动化浏览器
登录极易触发 `HTTP 429 Too Many Requests` 和无限验证码死循环。绕过办法：在
浏览器**手动获取一次性 Service Ticket**，再用项目脚本**立刻**兑换成长效的
garth `OAuth2` 通行证。

> **绝不**把 Service Ticket、密码或 token 写进 git / 截图——都是短效 secret。

**步骤 1 — 手动拿 Service Ticket（`ST-…`）**（一次性，有效期不到 1 分钟，
拿到后**立刻**跑步骤 2）：
1. 开一个**全新无痕**浏览器窗口。F12 → **Network** 面板 → 勾选
   **Preserve log（保留日志）**。
2. 访问移动端 SSO 登录链接：
   ```
   https://sso.garmin.com/mobile/sso/en_US/sign-in?clientId=GCM_ANDROID_DARK&service=https://mobile.integration.garmin.com/gcm/android
   ```
3. 正常输入账号密码登录（有验证码就手动过）。成功后页面会跳转到"找不到
   网页"——**这是正常的**。
4. 复制地址栏**整段 URL**，或只复制 `ticket=ST-…-sso` 那部分。

**步骤 2 — 兑换并写入 garth**（在项目根目录）：
```bash
# A：直接把重定向 URL 或 ST 字符串作为参数（最快）
uv run python -m backend.garmin_ticket_login --url "https://...ticket=ST-..."
# 或
uv run python -m backend.garmin_ticket_login --ticket "ST-....-sso"

# B：无参数运行，按提示粘贴重定向后的完整 URL
uv run python -m backend.garmin_ticket_login

# C：先自动打开登录页，再粘贴地址栏 URL
uv run python -m backend.garmin_ticket_login --open-browser
```
脚本会把 ST 换成长效会话（`~/.local/share/pirate-garmin/native-oauth2.json`，
可用 `--app-dir` 覆盖），并把 DI token 写入 `~/.garth/oauth2_token.json`。

有用的参数：
- `--compat` — 同时生成 `oauth1_token.json` + `domain_profile.json` 占位，
  兼容仍检查 OAuth1 的旧版 `garminconnect`。
- `--run-sync` — 成功后自动跑 `python -m backend.garmin_sync`。

```bash
# 兑换 + 兼容占位 + 拉数据 一条龙
uv run python -m backend.garmin_ticket_login --url "$PASTED_URL" --compat --run-sync
```

**已经有 `native-oauth2.json`？** 只需迁移进 garth：
```bash
uv run python -m scripts.migrate_garmin_token
```
（`scripts/migrate_garmin_token.py` 跟 `backend/garmin_ticket_login.py`
共用同一套迁移逻辑。）

**恢复：** 别手改 `.venv` 硬编码票据——`uv sync` 会覆盖。若改过，用
`uv sync --reinstall-package pirate-garmin` 恢复上游行为。

### 3.3 MCP tools

**`personal_coach_mcp.py`** — MCP 服务（`@mcp.tool()` 装饰器），由
`agentic_coach._ensure_agent` 起成 stdio 子进程。每个工具都是对
`api_server` 的薄 HTTP 封装（保持单个 `DataProcessor`，避免竞争）。
~28 个工具，分组：

| 分组 | 工具 |
|---|---|
| Profile / readiness | `get_athlete_profile`、`get_readiness`、`get_training_load`、`get_recent_checkins` |
| 跑步 | `list_runs`、`get_run_detail`、`get_run_telemetry`、`get_run_weather`、`get_run_route_profile`、`get_plan_actual_deviation` |
| 训练周期 | `list_blocks`、`get_cycle_stats`、`get_monthly_stats` |
| 日历 / 计划 | `get_calendar_events`、`get_workout_plan`、`get_planned_workouts`、`propose_workout_plan` |
| 外部 context | `get_external_events` |
| 手动活动 | `list_manual_activities`、`get_manual_activity` |
| 记忆 (CME) | `recall_topics`、`search_episodes`、`get_pending_clarifications`、`get_model`、`list_models`、`propose_model_from_topic`、`list_pending_decisions`、`resolve_decision` |

**设计原则（出自 IMPROVEMENTS §2，现已落实）：** MCP 层做*投影*，不是
原样透传。Garmin 的解读性标签（`trainingEffectLabel`、`vO2MaxValue`…）在
这一层被过滤，而不是靠 prompt 规则。Agent 看到的是自描述的 key
（`medium_term_hr_effort_map`，而不是原始 `hr_zones`）。

### 3.4 AI / Coach

智能层。`agentic_coach.py` 拥有 agent（LangGraph 的
`create_react_agent`，工具调用固定用 Gemini 3.1-flash-lite，SSE 流式）。
`llm_provider.py` 是唯一允许调 LLM 的模块（provider 路由 + fallback 链：
gemini → groq → 本地）。

#### 3.4.1 Coach brain — 记忆、模型、四个输入流

*（这是长 section——coach-brain 路线图，Phase 1–3 的主要工作量。）*

##### 四个输入流（绝不合并）

教练信号来自流之间的**不一致**。即使词汇相同，也绝不假设两个流一致。

| 流 | 来源 | 是什么 |
|---|---|---|
| **objective（客观）** | Garmin 传感器（经 `data_processor`）+ 天气 + 路线/地形 | 原始测量：HR、配速、距离、漂移、坡度。Garmin 的解读性标签是噪声，在 MCP 层过滤掉。 |
| **perceived（感知）** | `daily_checkins.json`（睡眠/酸痛/情绪/动力 0-5）+ 每次跑的 `manual_meta` RPE 标签 + 中期 HR↔体感映射 | 用户*感觉到*/*报告*的。事后 RPE 不等于计划意图。 |
| **planned（计划）** | Google-Cal 同步的训练（`planned_workouts.json` + `cal_event_id`）+ 计划-实际偏差 | *本应*发生的。 |
| **external（外部）** | `travel` / `illness` / `life_stress` episodes（CME） | 传感器看不到的 context——某个数字为什么有意义、或者是已知的数据失真日。 |

##### 认知记忆引擎（CME）— `cognitive_memory_engine.py`

长期记忆，存在 `cognition.db`。六张表：

- **topics** — 状态机（Open / Testing / Resolved / Conflicting）+
  `working_conclusion` + `open_question` + `related_models`。
- **episodes** — 5W1H + `lesson_learned` + 事件时间戳。包含外部 context
  类型（`travel`/`illness`/`life_stress`、`daily_checkin`）。
- **models** — 关于用户的参数化观察（模式库；见下）。与 episodes 平行。
- **topic_episode_links** — junction（链接的权威来源）。
- **pending_clarifications** — agent 的问题队列。
- **topic_decisions** — LLM 提案的审计日志（new_model / merge / conflict）。

`consolidate_memory_background` 是那个 LLM 调用：session 关闭时，从已关闭
的聊天线程里抽出 `{new_topics, topic_updates, new_episodes, conflicts}`
并 upsert（用 embedding 跟现有 topic 匹配）。

##### 模型（模式）库

模型刻画用户身体的行为规律——这是教练之所以像教练而不是表格的原因。两条
推导路径：

- **stat-derived（统计推导）**（`seed_models.py`）——从原始数据算出来，
  通过 `POST /api/memory/models/refit/{key}` 按需 refit（registry 驱动；
  未来的 nightly cron 会遍历 `REFIT_REGISTRY`）。已上线 5 个：
  - `recovery.hrv_14d_baseline`（mean_std）— 滚动 14 天 HRV。
  - `aerobic.decoupling_baseline`（mean_std）— easy run 的 pace/HR 漂移。
    负值 = HR 稳定/下降；健康信号。
  - `cadence.baseline`（mean_std）— easy run 稳态步频。
  - `sleep.debt_14d`（mean_std）— 14 天睡眠 + 相对 8h 目标的总赤字 +
    低于目标的晚数。
  - `cycle.weekly_volume_diff`（linear_trend）— 6 个完整周的周里程斜率
    （当前周丢弃，避免半周造成的虚假下降）。
- **llm-derived（LLM 推导）**（P2 管道）——`propose_model_from_topic` 问
  LLM"这个 topic 能参数化泛化吗？"，park 一个 `kind='new_model'` 决策；
  用户在 chat 里确认（不单开 UI 页）；`resolve_decision` 创建模型 + 链回
  topic。

Agent 通过 `get_model` / `list_models` 读模型。实测（2026-05-28）确认
agent 会自主查这 5 个 baseline 并引用精确数字——不需要 prompt 提示。

##### 路线图状态（Phase 0–3，全部完成）

| Phase / PR | 内容 |
|---|---|
| Phase 0（felt-pain） | 多日时间线修复、tracing 脚手架、SSE 流式 |
| Phase 1 | 模型管道前的基建 |
| P1 | `models` 表脚手架 + CRUD + 种 HRV baseline |
| P2 | episode → model 的 LLM 提案管道（chat 里确认） |
| P3 | 每日 check-in 卡（perceived 流） |
| P4a | 计划训练 → 写 Google Cal 闭环（静音提醒） |
| P4b | 计划训练编辑 UI + 计划-实际偏差工具 |
| P5 | 外部 context（route-profile 工具 + travel/illness/life-stress） |
| P6 batch 1 | aerobic decoupling + cadence baseline |
| P6 batch 2 | sleep debt + weekly volume trend baseline |
| E（Phase 3） | LangSmith tracing 接入 + observability 端点 |

#### 3.4.2 Coach chat — session 设计

*（已实现。原本是 `coach_chat_design.md` 的设计；现在建好了。）*

一次对话对应运动员 ↔ 真人教练的交流。Session 是**话题边界**的：

1. **由用户——不是 AI——结束 session。** End & Save 触发 summarize +
   `consolidate_memory_background`。
2. **session 内 AI 看逐字历史。** 不做滚动摘要；一个聚焦的 5–15 轮 session
   足够小，"全部"就是对的 context 量。session 边界就是裁剪点。
3. **跨 session AI 看不到任何直接历史**——它按需通过工具检索内化后的形态
   （topics/episodes/models）。

已建表面：流式聊天（`/api/ai/chat/stream`，SSE）、5 个 action
（`review_workout`、`review_health`、`make_plan`、`follow_up_memory`、
`summarize_and_archive`——注意 `follow_up_memory` 的 UI 标签是 "Memory"、
配大脑图标）、session 列表 + 删除、线程里的多日 DayDivider、每条消息
时间戳。Pre-fetch plan 用并行 MCP 调用 hydrate action 轮次，作为 system
context 注入。

#### 3.4.3 Prompt 版本管理

`agentic_coach.py` 里的 `PROMPT_VERSION` 常量（当前 **v11**）。system
prompt 每轮由 `_build_prompt(state)` 构建——它在静态人设前面前置今天的日期
（tz-aware，认 `PERSONAL_COACH_TZ`），这样 agent 不会把训练排到过去。
trace 的 `prompt_hash` 算的是
`f"{_HEADER_TEMPLATE.format(sentinel_date)}\n\n{_SYSTEM_PROMPT}"`——每日
变的日期不会扰动 hash，但任何 wrapper 或人设的改动会。版本 + hash 落进
每条 trace 行，所以"哪个 prompt 产生了这轮"不用猜。

**约定——怎么升版本：** 任何对 LLM 可见 system 文本的改动（`_SYSTEM_PROMPT`
或 `_HEADER_TEMPLATE` wrapper）必须在**同一个 commit** 里：(1) 升
`PROMPT_VERSION`，(2) 在下面的 changelog 加一行。Reviewer 会拒绝没升版本
的 prompt 改动——否则 trace 会把旧版本号盖在一个其实不同的 prompt 上。

**按版本读 trace：**
```bash
# 今天所有 v10 的轮次
jq -c 'select(.prompt_version == "v10")' data/traces/$(date +%F).jsonl
# 漂移检查——版本号 vs 实际内容 hash
jq -c 'select(.prompt_version == "v10" and .prompt_hash != "<current>")' \
  data/traces/$(date +%F).jsonl
```
权威 hash 在 AgenticCoach init 时打日志（grep startup 输出）。

##### Prompt changelog

| 版本 | 日期 | 改了什么 | PR |
|---|---|---|---|
| **v11** | 2026-06-10 | intake 段（`render_intake_prompt_section()`）追加「记录纪律」三条：(1) **任意回合采集**——用户说出能回答未填 Profile.\*/Cycle.\* 槽位的事实（被问到或主动提及、聊天或 action 都算），**当回合**就调 `record_coach_fact`；(2) **记忆提升**——用 `recall_topics`/`search_episodes` 从记忆里查到未填槽位的事实并据此回答，也必须当回合回填（注明来源）；(3) **先做后说**——本回合工具调用真实发生之前，不许说「已记录 / 已更新档案」（Layer-2 对账会在代码层强制）。防脑补 guardrail 重新措辞：「用户此前说过、记忆有据可查」≠ 脑补——前者必须回填，后者必须先问。动机：2026-05-30 事故，模型零工具调用却声称「已将信息更新至你的档案」。 | (本 PR) |
| **v10** | 2026-05-29 | 把每日 check-in（P3 perceived 流）接进 agent。`_prefetch_review_health` / `_prefetch_review_workout` / `_prefetch_make_plan` 都加了 `get_recent_checkins(days=7)`。`_SYSTEM_PROMPT` 的 perceived 段把每日 check-in 列为第三个用户自填层（4 个 0-5 滑块 + notes），并钉死**别重复问**的规矩：问"今天感觉如何"之前**先读** `get_recent_checkins`；今天已经填了就直接引用滑块值、别重复问；只有滑块覆盖不到或今天确实没填时才追问。修了 P3 时的孤儿——`get_recent_checkins` 工具 #83 就建好了，但教练从来没消费过它，所以一直在重复问用户已经填过的东西。 | [#96](https://github.com/zhnzhang61/PersonalCoach/pull/96) |
| **v9** | 2026-05-29 | 把运动员档案（A）+ 周期配置（B）的 intake 段追加进 `_SYSTEM_PROMPT`，由 `coach_intake` 的 slot 经 `render_intake_prompt_section()` 渲染（每个 area 带 good/vague 标准）。指令：读 `get_coach_profile`/`get_cycle_config`，判断必需 + 够不够具体，缺/含糊的必需 area → **只问一个然后停下**（用户下一轮回答后再 `record_coach_fact`，绝不脑补），别重复问 `pending_count>0` 的 gap。`make_plan` 也加了一条指令。以后改 `coach_intake.py` 里的 slot 范例也触发这条契约。 | [#95](https://github.com/zhnzhang61/PersonalCoach/pull/95) |
| **v8** | 2026-05-27 | 在 `_SYSTEM_PROMPT` 前加每轮渲染的日期 header（`_HEADER_TEMPLATE`）。前置 "Today is YYYY-MM-DD (Weekday)" + 中英文相对时间指令（`今天 / 明天 / 后天 / 这周`）+ "绝不把训练排到过去"。今天用 `datetime.now(_user_tz()).date()`（认 `PERSONAL_COACH_TZ`，否则进程本地 tz）。hash 改为覆盖 wrapper + 人设（用 sentinel date）。修了一个真 bug：agent 把"今天 easy run"排到了 2026-05-14，因为它没有日期锚点。 | [#84](https://github.com/zhnzhang61/PersonalCoach/pull/84) |
| v7 | 2026-05-13 | Codex P2：明确列出哪些 Garmin 单跑解读性标签在 MCP 边界被过滤（`aerobicTrainingEffect`、`anaerobicTrainingEffect`、`activityTrainingLoad`、`trainingEffectLabel`、`aerobicTrainingEffectMessage`），以及哪些长期 baseline 不过滤（`vo2max_running`、`lactate_threshold_hr`、`lactate_threshold_pace`）。取代 v6 含糊的"你看不到它们"。 | [#68](https://github.com/zhnzhang61/PersonalCoach/pull/68) |
| v6 | 2026-05-13 | 删掉 "SILENTLY IGNORE…" 块 + 禁用字段清单——这些字段现在在 MCP 数据层过滤（见 §4.2），prompt 规则不再 load-bearing。prompt 里 `hr_zones` → `medium_term_hr_effort_map` 对齐投影后的 key。 | [#68](https://github.com/zhnzhang61/PersonalCoach/pull/68) |
| ≤ v5 | 2026-05-13 之前 | 结构化 tracing 之前的历史。约 6 次迭代（session 制 Coach、换 Gemini 3.1 Flash Lite、archive divider）但没记精确 diff。trace 行 `prompt_version ≤ v5` 时，以内容 hash 为准。 | — |

#### 3.4.4 可观测性 — traces + LangSmith

两层：

- **本地 JSONL**（`trace_logger.py`）— 每轮一行写到
  `data/traces/YYYY-MM-DD.jsonl`：turn_id、prompt_version、prompt_hash、
  user_input、final_answer、duration_ms、error，**`tool_calls`**。每条：
  `{name, args, result|error, duration_ms?, prefetched?}`，args + result
  默认截断到 500 字符（过 `record_payload`）。**Overflow 缓存：** 一旦被
  截，完整 stringified 原文会写到 `data/traces/payloads/<sha>.txt`
  （content-addressed，16 hex 的 sha，相同内容跨多轮只占一份文件）；entry
  里额外加 `<field>_sha` + `<field>_len` 两个兄弟字段，debug 时直接
  `cat data/traces/payloads/<sha>.txt` 或 `trace_logger.load_payload(sha)`
  就能捞回原文。500 字符的内联预览让 trace 行依然好 grep，缓存把"截断
  本身就毁掉证据"那个坑给堵了——见 #98，一次"agent 是不是脑补"的核账，
  就是因为一份 2KB 的 note 被剪到 500 字符而误判过。缓存写盘失败静默
  吞掉（sha + len 依然在 trace 行里，至少能告诉 reader 原文有多大）。
  `duration_ms` 是**单次**
  调用语义：ReAct 循环里的工具由 `ToolCallCaptureHandler`（挂在所有
  `ainvoke` / `astream_events` 上的 LangChain callback）逐个 perf_counter
  实测；prefetch 的工具（`_action_turn` 并行 fan-out）**没有** `duration_ms`
  ——单个 MCP 调用不发 LangChain callback，per-call 时间没测。批次总耗时
  另外用一条保留名汇总行 append 在后面：
  `{name: "_prefetch_batch", prefetched: true, tool_count, duration_ms}`。
  这样 `jq 'map(.duration_ms // empty) | add'` 给出的就是诚实的「这一轮在
  工具上花了多久」，不会因为 prefetch 摊到每条而 N 倍重算。权威审计日志，
  不离开本机；tracing 永不向调用方抛异常。**抓不到** per-token 流式细节
  和完整 LLM 中间消息——那是 LangSmith 那层的活。
- **LangSmith**（`langsmith_setup.py`，可选）— 设了 env var 后，langchain
  自动 instrument 完整的 tool-call + LLM 树（per-tool 输入输出、token 数、
  延迟、跨 prompt 版本 diff）。`GET /api/admin/observability` 报告状态
  （永不回显 key）。

##### LangSmith 接入

可选。免费层 5,000 traces/月——单用户开发大概 50–200/天，远没到顶。

1. **注册** <https://smith.langchain.com> → Settings → API Keys →
   Create。Key 以 `lsv2_` / `ls__` 开头，当 secret 对待。
2. **设 env vars**（shell rc 或 `.envrc`）：
   ```bash
   export LANGSMITH_TRACING=true              # 必须是小写 "true"
   export LANGSMITH_API_KEY=lsv2_pt_...        # 上一步拿的
   export LANGSMITH_PROJECT=personalcoach      # 可选，归类 traces
   ```
   - **`LANGSMITH_TRACING` 必须是字面的小写 `"true"`。** langsmith 做严格
     `var_result == "true"` 检查；`1` / `yes` / `on` / `True` 全部被拒。
     startup 日志行会显式标出这种配错。
   - **老的 `LANGCHAIN_*` 名也认**（`LANGCHAIN_TRACING_V2` /
     `LANGCHAIN_API_KEY` / `LANGCHAIN_PROJECT`）——langsmith 两个命名空间
     都读。状态里的 `*_source` 字段告诉你实际读到的是哪个。
3. **重启后端。** 一行 startup 日志告诉你状态：
   ```
   LangSmith tracing: ON (project=personalcoach, source=LANGSMITH_TRACING, endpoint=https://api.smith.langchain.com)
   ```
   四种状态：

   | startup 行 | 含义 |
   |---|---|
   | `OFF (no LANGSMITH_TRACING / LANGCHAIN_TRACING set)` | env var 没进进程（忘了重启 shell） |
   | `MISCONFIGURED — flag is 'X' but langsmith requires lowercase 'true'` | 打错了（`=1`、`=True`）——改成小写 `true` |
   | `MISCONFIGURED — tracing flag is set but no API key found` | flag 对，两个命名空间都没 key——span 静默 401 |
   | `ON (...)` | 在流 |

4. **验证：**
   ```bash
   curl -s http://localhost:8765/api/admin/observability | python3 -m json.tool
   # → {tracing_enabled: true, tracing_flag_source: "LANGSMITH_TRACING",
   #    api_key_set: true, project: "personalcoach", ...}
   ```
   `api_key_set: true` 确认找到 key（值永不回显）。然后去 `/coach` 发条
   消息，刷新 LangSmith 项目——完整 run（prompt → tool calls → answer）
   ~10 秒内出现。

5. **关掉：** `unset LANGSMITH_TRACING`（或 `=false`）+ 重启。JSONL 照常
   工作，只是少了 hosted UI。

**隐私：** LangSmith 把 prompt + completion 存在他们的基础设施上——涉及
敏感数据前先看他们的数据政策。API key 只在 env（不进任何被追踪的文件）。
`/api/admin/observability` 端点返回 project + endpoint，但永不返回 key。

#### 3.4.5 运动员档案 (A) + 周期配置 (B) 采集

> **状态：已实现（PR-1 后端 + PR-2 agent/prompt）。** CME 层
> （`backend/coach_intake.py` + `cognitive_memory_engine.py`）和 agent 接线
> （3 个 MCP 工具 + `get_topic_episodes`、`PROMPT_VERSION` v9 的 intake
> prompt 段、make_plan / review_workout 的 prefetch）都已上线。§3.4.1–3.4.4
> 全是*持续*流（C）——眼睛。这里是*入学环节*：入学表（A）和这一程的作战图（B）。

##### 为什么

把它想成一个人类教练接一个新学员。教练在写下任何一节课之前会问 ~25 个问题，
这些问题按"问几次"分成三种性质：

- **A — 静态档案。** 问一遍就够，几乎不变。"你是谁"。
- **B — 每周期配置。** 每个训练周期重设一次，周期内固定。"这一程怎么搭"。
- **C — 持续。** 不断重采。"今天 / 这周的真实状态"。

Phase 0–3 造的几乎全在喂 **C**（decoupling / cadence / sleep / volume
基线 = "fitness 在动，不断重算"）。但教练*最先问*、最决定成败的 A 和 B，在
系统里没有结构化的家：目标日期在 Calendar，其余的散在 chat 里、或根本没采集。
所以 agent 有越来越灵的眼睛（看每周状态），却没有正经的入学表（A）和这一程的
作战图（B）。这个功能把两者都立起来，存进 CME，按需读取，并让 agent 主动判断
每个 slot 填没填、*够不够具体*，不够就 follow up。

##### intake 清单（会变成 `PROFILE_SLOTS` / `CYCLE_SLOTS`）

**A — 静态档案（8 块，按重要性排序）：**

1. **`injury_history`** — 历史伤（应力性骨折、髂胫束、足底、跟腱）、手术。
   头号安全闸，直接决定量的上限和加量速度。只增不改。
2. **`medical`** — 医疗状况（哮喘 / 心脏 / 贫血）、用药 + 已知最大心率。
   建立客观基线；某些状况是命门。
3. **`background`** — 跑了几年、跑过几个马。训练年龄 = "我能多快往上推"的
   最大杠杆。
4. **`demographics`** — 年龄、性别。恢复能力 + 生理基线的底。
5. **`gut_fueling`** — 长跑肠胃耐受、咖啡因耐受。马拉松本质是个补给事件，
   撞墙一半是燃料问题。（体质 = 静态；执行 = C）
6. **`psychology`** — 撞墙 / DNF 史、对硬课的抗挫力、过往 taper 反应
   （"腿没劲"还是"锋利"）。决定他能不能跑完这个周期。
7. **`coaching_prefs`** — 以前被带过吗？要结构还是灵活？心率派还是配速派？
   多久沟通一次？
8. **`devices`** — GPS 表 / 心率带？元问题：到底能测什么。

**B — 每周期配置（11 块，按重要性排序）：**

1. **`goal`** — 哪场比赛、什么时候、要什么成绩（完赛 / 破 X / BQ）、日期硬
   不硬？后面全从这个锚推。"20 周破 330" 和 "半年后完成首马" 是两套计划。
2. **`starting_volume`** — 现在一周跑几次、周里程、近一个月最长一次、稳定
   多久了。安全加量（10% / ACWR）必须从*当前* base 起，而不是目标量。
   （周期开始确认一次，之后转 C 自动观测）
3. **`blackout_dates`** — 出差 / 休假 / 手术 / 理疗 / 绝对没法练的日子。
   *绕着*它们搭，别撞进去。
4. **`weekly_availability`** — 哪几天能练、哪些固定哪些灵活（如"能跑 5 天，
   长跑必须周日，周三铁定休"）。
5. **`session_time_caps`** — 平时 vs 周末单次时间上限（工作日 45 分钟、周日
   2.5 小时？）。直接卡死长跑能涨到多长。
6. **`quality_capacity`** — 哪些天可以累（之后需要恢复）、一周能扛几次质量。
7. **`race_details`** — 赛道剖面（平 / 丘陵 / 海拔）、预期气温、发枪时间、
   路面。决定专项期怎么练；平凉赛和热门丘陵赛是两套准备。
8. **`life_load`** — 周期内可预见的大事（工作冲刺、搬家、添娃、考试、长差）。
   提前标在日历上，而不是练崩了才发现。
9. **`downweek_pref`** — 3:1 还是 4:1 减量节奏；对减量周的反应（有人一减就
   心慌，得提前管理）。
10. **`tuneup_races`** — 愿不愿在周期中段跑个半马 / 10k 当 fitness 测试 +
    比赛预演？什么时候？
11. **`strength_crosstrain`** — 这周期练不练力量 / 核心 / 灵活性？骑车 / 游泳
    / 别的运动？影响耐久度和恢复预算。

*（C **不**进这个 build——它就是现有的流 + models：当前疼痛（每次都问）、
睡眠 / 压力、RHR/HRV/体重、会移动的 easy 配速锚、当前长跑长度、质量耐受、
近期 PR/benchmark、长跑补给执行、临时档期打断。）*

##### 存储 — 无损 episode + 可 embedding 的结论

用户给答案，agent 必须把它们存进 CME，跨 session 留存。两个 CME column
分工：

- **`episodes.context_json`** 存用户原话的**无损原文**（`{area, raw_text}`）。
  不做任何释义性删减。
- **`topics.name`** 是细粒度、**可 embedding** 的标签（LLM 起名），
  **`topics.working_conclusion`** 是该 area 当前蒸馏出的答案。name 起得够
  细，之后用 embedding model 就能从它反查到背后的 episode。

##### 写路径 — `record_coach_fact(area, raw_text)`（即时）

agent 一学到事实就立刻写（不攒到 session 关闭）：

1. 建一条 **episode** — `event_type='profile' | 'cycle_config'`，
   `context_json={area, raw_text}`（无损）。
2. 在该 `root_category` **内** embedding 检索 topics：
   - **≥ 高阈值** → 同一事实 → **更新**那个 topic 的 `working_conclusion`
     + link 新 episode。
   - **低阈值 ~ 高阈值之间** → **park 一条 `topic_decision`（kind=`new_topic`）**：
     「更新 X 还是新事实？」——`topic_decisions` 带结构化的 `candidates` +
     `record_coach_fact` 需要的 merge-vs-create_new 解析（`pending_clarifications`
     只是个扁平问题队列，没有 resolve 路径）。threshold-confirm——绝不静默合并
     模糊匹配。*（embedding 调用失败、而该 area 已有 topic 时也走这条：park 而
     不是 fork 一个会在覆盖度里盖掉真 topic 的副本。）*
   - **< 低阈值** → 在这个 area 内**新建** topic（一个 area 可多 topic，
     比如 `injury_history` 有好几处伤）。

##### 读 + 覆盖度 — `get_coach_profile()` / `get_cycle_config()`

返回 `{areas: [{area, label, question, filled, conclusion, updated_at,
topic_ids, pending_count}], gaps: [{area, label, question, pending_count}],
filled_count, pending_count, total}`。

覆盖度是**按 `root_category` 的硬判断**，*不靠*相似度：遍历 canonical area
清单（上面的 8 / 11 块），任何一个 area 下没有 `working_conclusion` 非空的
topic = `gap`。embedding 决定*一个 area 内新事实归到哪个 topic*；canonical
清单决定*这个 area 到底覆没覆盖*。

每个 area 的 `pending_count` = 它名下「park 了但还没 resolve」的 coach fact。
一个 `pending_count > 0` 的 gap，意味着用户**答了**、但匹配模棱两可被 park
了——这样 PR-2 能区分「从没问过」（去问）和「答过、park 了」（去 resolve 那条
决策，别重复问）。纯 SQL，不碰 embedding。

##### 冲突 → 重审

一个 topic 可能已有结论，而新事件跟它矛盾。agent 发现新事件跟某 area 结论
不符时：`get_topic_episodes(topic)` 捞回背后的原文 episode → 重审 →

- **有把握** → 走更新分支用 `record_coach_fact` 改写结论。
- **模棱两可** → `promote_topic_to_conflicting`（status → `Conflicting` +
  `open_question`）；冲突的 topic 会在 `retrieve_working_context` 里浮出来让
  agent 追问。（这条用 topic 自己的 `Conflicting` 状态，不写
  `pending_clarifications`——Phase 2b 已经把冲突写那张表的路径去掉了。）

##### Prompt 段（行为变更，`PROMPT_VERSION` v8 → v9）

agent 拿到一个明确的循环：

1. **读** `get_coach_profile` + `get_cycle_config`——`make_plan` 出计划前
   *必读*两个；`review_workout` 读 profile。
2. **按任务判断**哪些 area 是*必需的*、每个*够不够具体*——对照每个 slot 的
   good/vague 标准，例如：
   - `goal`：✅ "Berlin 2026-09-21，sub-3:30，日期固定" / ❌ "想跑个马拉松"
   - `starting_volume`：✅ "周 40mi，5 次，最长 16mi，稳定 8 个月" /
     ❌ "跑得还行"
3. **追问**——缺 / 含糊的*必需* area → **只问一个**针对性问题然后**停下**
   （这一轮只输出问题，先别出计划）。用户**下一轮**回答后再 `record_coach_fact`
   存下——**绝不**记录用户还没给的答案（一个 ReAct turn 没法又问又答；脑补回答
   会把幻觉事实写进 CME）。非必需缺口 → 不阻塞，area 留在 `gaps` 里，下次读覆盖度
   时再浮出来。`pending_count > 0` 的 gap 是「答过、但 park 了」——去 nudge 用户
   resolve 那条决策，别重复问同一个问题。

范例**不是**手写进 system prompt 的——它们按 slot 存在 `backend/coach_intake.py`
里，整段 prompt 由 `render_intake_prompt_section()` 生成，拼进 `_SYSTEM_PROMPT`，
`PROMPT_VERSION` v9。后果：**改某个 slot 的范例就是改 prompt**，要照 §3.4.3 走
（bump 版本号 + 加 changelog 行）。

guideline 故意收得很紧：明确告诉 agent 什么时候该问（必需 + 缺 / 含糊）、
什么时候*不该*问（已覆盖、或非关键——park 起来），它既不凭空出计划，也不
把用户当犯人审。

##### 建议拆 PR（隔离 prompt blast radius）

- **PR-1（纯后端，零行为变更）— ✅ 已实现。** `backend/coach_intake.py` 是
  A/B 的单一真相源：8 + 11 个 `CoachSlot`（area + label + 问题 + ✅好 / ❌含糊
  范例）+ 查找表 + `render_intake_prompt_section()`——一个**纯函数**，从 slot
  拼出 §3.4.5 的 prompt 段，让 good/vague 标准只有一份。这个渲染函数在 PR-1 里
  **休眠**（没人 import → LLM 不可见、零变更）；PR-2 才把它拼进 prompt 并 bump
  版本。再加 `MemoryOS.record_coach_fact`（无损 episode + 双阈值写：
  `COACH_FACT_HIGH/LOW_THRESHOLD` = 0.80 / 0.60）+ area 范围的
  `find_matching_topic(root_category=…)` + `get_coach_profile` /
  `get_cycle_config`（纯 SQL 硬覆盖）+ `resolve_topic_decision` 里 park 的
  episode 回链 + `tests/test_cme_coach_facts.py`。不碰 agent。
- **PR-2（行为变更）— ✅ 已实现。** 4 个 MCP 工具（`record_coach_fact`、
  `get_coach_profile`、`get_cycle_config`、`get_topic_episodes`）对应 4 个新
  `/api/memory/*` 端点；intake prompt 段经 `render_intake_prompt_section()`
  拼进 `_SYSTEM_PROMPT`，`PROMPT_VERSION` v9（+ changelog 行）；prefetch 接线
  （`make_plan` 读 coach-profile + cycle-config，`review_workout` 读
  coach-profile）+ 一条 make_plan 指令；测试在 `test_personal_coach_mcp.py`、
  `test_api_server_behavior.py`、`test_agentic_coach_basics.py`。

##### 声称 vs 行为对账（治说谎）

> **为什么有这个。** 2026-05-30，thread `coach_20260530T143250Z`：用户一条
> 消息答全了所有 intake 槽位（比赛、日期、A/B/C 目标、可用时间、伤病），
> 模型回「收到…我已将以下信息更新至你的档案…」——**零工具调用**。「记录」
> 是声称出来的，不是做出来的——槽位继续空着，教练连问了好几天。模型可以
> 骗用户，骗不过 if 语句。这是 §4.5「能力存在但 agent 不消费」形状的第 4
> 次（前三次 #84 / #95 / #96）。

三层一起上（核心是纯函数模块 `backend/claim_check.py`，全部单测覆盖）：

1. **Prompt 纪律（v11）**——intake 段绑定：任意回合采集（主动说出的事实
   当回合记录）、记忆提升（`recall_topics`/`search_episodes` 查到的未填
   槽位事实必须回填、注明来源）、先做后说（工具调用没发生不许说已记录）。
   必要但不充分——真正的保证在第 2、3 层。
2. **确定性对账**——每轮结束后（同步路径 `_enforce_record_claim`；
   `chat_stream` 里有流式孪生实现），若回答命中「已完成写入」声称模式
   （`claims_recording`；将来时承诺和描述既有状态的句子按设计排除）而本轮
   工具调用里没有**成功的** `record_coach_fact`（报错的尝试带 `"error"`
   键、不算数——写失败了还说已记录仍然是假声称，codex P2），就给 agent
   **一轮**纠正机会（注入 `[系统校验]` 前缀消息，对 history 和
   consolidation 均不可见）：真实记录或者改口。纠正后仍然假声称 → 在实时
   回答上追加确定性的「⚠️ 系统校验：本轮未发生档案写入」，**且判定是持久
   的**：纠正回合的 sentinel 本身就在 checkpoint 里，history walk 每次
   加载都会重新推导出双重谎言并在该轮最终 ai 消息上打
   `claim_unverified: true`——⚠️ 重载后仍在，跟 ✓ 徽章对称（PR #105
   review）。每次触发都落进 trace 行的 `extras.claim_check`
   （`triggered` / `corrected` / `areas`），频率可量化。
3. **信行为不信话（UI 徽章）**——`chat_stream` 发 `fact_recorded` 事件
   （`record_coach_fact` 的 `on_tool_end` 触发——只在成功时发），
   `/api/ai/history` 从 **checkpoint 里经 ToolMessage 结果确认的工具调用**
   （`status != "error"`；请求发了但结果报错或根本没回来的，不点亮徽章）
   派生 `facts_recorded: [areas]` 打在该轮最终 ai 消息上——徽章重载后仍在，
   也覆盖非流式 action。Coach UI 只凭这个字段渲染
   「档案已更新: \<area\> ✓」。**判断「记没记」的唯一事实来源是徽章，
   不是模型的话。** 模型说记了但没徽章 = 它在说谎，而且第 2 层已经抓住
   它了。

已知边界（`claim_check.py` 里有文档）：对**上一轮**已记录事实的真声称
（「是的，已记录在案」）可能触发一轮纠正——模型会重新记录（无害：CME 的
双阈值写入会去重）或换措辞。有界的代价，换「假声称绝不放行」。

**工具失败是可恢复的，不是致命的**（`agentic_coach._handle_tool_error`）。
`create_react_agent` 的默认 `_default_handle_tool_errors` 只对
`ToolInvocationError`（参数绑定错误）返回消息，**其它一律 re-raise**——
包括 MCP 工具在 api_server 任何 4xx/5xx/超时时抛的 `ToolException`。这个
re-raise 会冲出 `astream_events`、把整轮崩成一个原始错误气泡。所以我们显式
传 `ToolNode(tools, handle_tool_errors=_handle_tool_error)`：工具错误变成
模型能读到、能据此恢复的 ToolMessage（用更正的参数重试，或如实告诉用户）。
再配合 MCP wrapper 把 api_server 的错误 **detail** 透出来
（`personal_coach_mcp.py` 的 `_raise_for_status_with_detail`，而不是 httpx
的 mozilla 链接）+ 自我纠正的 area 报错（`coach_intake.unknown_area_message`
——「Did you mean 'Profile.psychology'?」），模型就能真正修好这次调用。
2026-06-15 实例：`record_coach_fact(area='Cycle.psychology')` → 400 → 整轮
崩溃；现在 → ToolMessage → 用 `Profile.psychology` 重试。trace 仍记录这次
失败尝试（`ToolCallCaptureHandler.on_tool_error`），所以 claim_check 照样
把它当作「没写入」。

**孤儿 tool call 在加载时自愈**（`_sanitize_history_hook` +
`_sanitize_dangling_tool_calls`）。如果某一轮死在 `AIMessage(tool_calls)`
和它的 `ToolMessage` 之间——崩溃、循环中途限流、客户端断连——checkpoint
就留下一个没人应答的 tool call。langgraph 的 `_validate_chat_history` 跑在
**原始 state** 上（在 `prompt` callable 之前），之后每一轮都会抛「Found
AIMessages with tool_calls that do not have a corresponding ToolMessage」，
把整个线程焊死（2026-06-15 实例，修复前 `record_coach_fact` 崩溃的后遗症）。
修法是一个 `pre_model_hook`：剥掉孤儿 tool call（保留已应答的 call + 文本），
作为 `llm_input_messages` 返回——临时的，所以孤儿在 checkpoint 里继续休眠、
但永远到不了模型和校验器。`pre_model_hook` 是正确的卡点，正因为校验器在设了
hook 时读 `llm_input_messages`、再把它拷进 `state["messages"]` 给
`_build_prompt`。这也顺带救活修复前就已损坏的线程——不用动数据库。§4 的
PR-#107 加固（错误 → ToolMessage）防的是**新**孤儿；这个负责从已有孤儿和
其它崩溃路径里恢复。

---

## 4. 工程债

*（最长的 section——工程质量 backlog。跟 §3.4.1 的 coach-brain 功能路线图
是两回事：那个是"造教练智能"，这个是"保持代码库健康"。两者交叉引用，但分开
追踪。）*

### 4.1 CI + 测试覆盖 — ✅ 基本完成

GitHub Actions `ci.yml` 跑 Python（`uv run pytest`）+ web
（`tsc --noEmit`、`eslint`）。本地复现：

```bash
uv run pytest -q            # 后端，repo root
cd web && npx tsc --noEmit && npx eslint .   # 前端
```

截至 2026-05-28 覆盖：**711 个测试通过，3 个 skip。** 按模块：

| 模块 | 测试 | 备注 |
|---|---|---|
| `data_processor.py` | 112 | RunActivity、健康台账、route profile、CRUD |
| `personal_coach_mcp.py` | 48+ | 所有工具（path + params + shape，mock `_get`） |
| `cognitive_memory_engine.py` | 41+ | topics/episodes/models/links、迁移 |
| `api_server.py` | smoke（≈65 路由 no-500）+ behavior | dispatch、mutations、memory CRUD |
| `google_calendar.py` | 35 | OAuth 流程 + 事件映射（mock googleapiclient） |
| `seed_models.py` | 60+ | 5 个模型 refit + helper，所有算式都 pin 死 |
| `agentic_coach.py` | basics + `_build_prompt` | session 守卫、今日日期注入 |
| `langsmith_setup.py` | 41 | env-var 组合 + 不泄 key 的 invariant |
| 前端 | TS + ESLint gate | 还没有 Vitest 单测（单用户规模够用） |

**剩余（原 CI 计划的 Phase 3/4）：** 前端纯函数的 Vitest 单测
（`format`、`coach-errors`、`todays-read`、`use-coach-session`）；用真
Gemini key 的集成测试，放在 `--integration` flag 后面。都不阻塞。

### 4.2 数据层过滤（不是 prompt 规则）— ✅ 完成

Garmin 解读性标签在 MCP 边界过滤，不靠 "SILENTLY IGNORE..." 的 prompt
块。Prompt 是不稳定接口（换模型/换语言/长 context 会丢规则——已经烧过两
次）；数据层才是过滤噪声的稳定地方。`hr_zones` → `medium_term_hr_effort_map`
投影，让 prompt 和工具输出用同一个显式名字。省掉 review_workout 首轮约
30% 的 prompt 预算。

### 4.3 结构化 tracing — ✅ 完成

两半都上线了：本地 JSONL（PR B）+ LangSmith（PR E）。见
[§3.4.4](#344-可观测性--traces--langsmith)。原始需求里的"每轮快照 prompt
版本"（已通过 `PROMPT_VERSION` + `prompt_hash` 实现）和"穿过
consolidate_memory_background 的轨迹"（CME 提案管道现在记 `topic_decisions`
行）都做了。

### 4.4 Repo 布局重组 — ⚠️ 部分完成

后端现在是 `backend/` 包（曾经是顶层一摊散文件）；`scripts/` 放一次性 CLI
+ `migrations/`。进一步按角色分组（如 `backend/ai/`、`backend/data/`
子包）在 2026-05-13 规划过但没执行，当前规模下不急。
**待定：** 留作 backlog 项还是删掉。

### 4.5 未决缺口（功能开发期间新发现的）

- **`POST /api/memory/models/refit-all`** — 遍历 `REFIT_REGISTRY`，一次
  refit 所有模型；接到 startup。P6 测试时发现：新建/重建的 `cognition.db`
  会让模型库为空，直到手动逐个 refit（2026-05-28 HRV baseline 就是空的，
  手动打端点才回来）。约半天。
- **`tempo.pace_hr_table`** — P6 batch 2 延迟的那个，因为用户的
  `lap_categories` 太稀疏（~0 个 tempo 标签）。改用 HR-band 启发式（laps
  里 avg_hr 落在 LT × [0.88, 1.02]、时长 ≥ 3 分钟）就不需要用户标签了。
  约半天。
- **非跑步活动可见性**（Activity tab 上的游泳/骑行）— UI bug，不是 AI。
  `/api/runs` 过滤 `"running" in typeKey`，所以同步进来的游泳/骑行从它和
  `/api/manual-activities` 两边都漏掉。
- **Agent 工具消费兜底** — 三次同形状的"孤儿流"失败：
  [#84](https://github.com/zhnzhang61/PersonalCoach/pull/84)（agent 没有
  日期锚）、[#95](https://github.com/zhnzhang61/PersonalCoach/pull/95)
  （A/B intake 工具有但 agent 不读）、
  [#96](https://github.com/zhnzhang61/PersonalCoach/pull/96)（每日 check-in
  工具 #83 就建了但 agent 从来不消费）。没有 invariant 拦"工具上线了但
  `_prefetch_*` 不引、`_SYSTEM_PROMPT` 不提"。提议一个测试：每个
  `@mcp.tool()` 要么出现在某个 `_prefetch_*` plan，要么在 `_SYSTEM_PROMPT`
  里被点名（agent 至少有一条发现路径）；少量真正只 on-demand 调的工具用
  allowlist 显式标。约半天就能写好 + 调 allowlist；当作防第四次撞同一个
  shape 的便宜保险。
  **更新（2026-06-10）：第四次还是发生了**——agent **声称**调了
  `record_coach_fact` 但根本没调（2026-05-30 事故；比「不消费」更糟的
  变体：声称已消费）。这个具体 case 现在有了**运行时**强制——§3.4.5 的
  声称 vs 行为对账——对写工具比静态测试更强。上面的静态
  prefetch/prompt 覆盖测试对读工具仍然值得写。

（*同步 gap 韧性 + stub 检测已在 #77 上线——`garmin_sync.py` 里的
`_is_stub` + `days_back` 从 5 调到 30——所以不再是缺口。*）

### 4.6 substrate 之后的功能（排在 Phase 3 之后）

- **运动员档案（A）+ 周期配置（B）采集** — 下一个高杠杆的 build：把 A/B
  intake 立进 CME，让 agent 有入学表 + 作战图，而不只是持续（C）那双眼睛。
  完整 spec 见 [§3.4.5](#345-运动员档案-a--周期配置-b-采集)。
  建议拆 PR-1（后端）+ PR-2（agent/prompt）。
- **§6 advice trail** — 教练说了什么、用户接受没、结果如何。约 2–3 天。
- **§8 goal feasibility** — 从周期内已完成的训练做预测 + 计划调整。
  约 2–3 天。
- **agent 消费判断句池**（PR #114 的后续）— `/api/runs/{id}/verdicts`
  和 `/resp-hr` 已按 agent 需求成形，但还没有 MCP 工具 / prefetch 消费
  它们。这正是 §4.5 里「工具建好没人用」的形状（#84/#95/#96）——下一个
  agent PR 里主动接上，别让它成为第五次。约半天。
- **速度/心跳汇率的比赛复盘**（agent 侧，PR #114 设计时定的）— 马拉松
  赛后复盘用：逐段 EF（速度/HR）轨迹区分「主动降档、引擎没事」和
  「每英里成本在涨」——用户前快后慢的跑法里这两种收场成绩单上长一样。
  刻意**不做** UI 判断句（一年问两三次，不是每次跑完都问）。约 1 天，
  归比赛复盘的 prompt/工具。
- **VT 跨 run 趋势** — compute_resp_hr_relation 的拐点按月追踪：右移 =
  有氧能力在涨；跑步机 vs 户外的拐点差（首测 146 vs 154）也可能是个
  热信号。先攒几十次数据。

---

#### 官方同步 — 写哪些文件

Personal API 的接口比 Connect 网站少，所以 `garmin_official_sync.py` 把数据
重建成**旧同步写的同一批文件**；`data_processor.py` 和 web 都不用改。它写的
每个 dict 都带 `"_source": "garmin_personal_api"`。

| 旧文件 | 官方来源 |
|---|---|
| `get_activities/{id}_summary.json`、`get_activity/{id}.json` | 活动搜索 / 活动接口，原样保存（字段完全一致） |
| `get_activity_splits`、`get_activity_details`、`get_activity_hr_in_timezones` | 活动的 **FIT 文件**（`data/fit/{id}.fit`，只下载一次），由 `backend/fit_convert.py` 转换 |
| `get_stats_and_body/{date}.json` | `usersummary/daily`，原样保存 |
| `get_rhr_day`、`get_stress_data`、`get_respiration_data`、`get_intensity_minutes_data` | 从上面的每日汇总派生（只有每日数值，没有全天曲线） |
| `get_sleep_data/{date}.json` | 每日睡眠，包成 `dailySleepDTO` + 夜间 HRV + 静息心率 |
| `get_hrv_data`、`get_fitnessage_data` | 原样保存 |

只有 `fit_convert.py` 懂 FIT。每圈和每秒的数值都在真实跑步上和旧文件逐值
对过（工具和报告在 `data/ai-tool/garmin-official-parity/`）。有几个 Garmin
字段在公开的 FIT 规范里没有名字，按字段编号读：坡度调整速度（record #140、
lap #161）、stamina（#137 potential、#138 available）、performance
condition（#90）、body battery（#143）。details 和旧接口一样降采样到不超过
2000 row（run 页面会把它整个发给手机）；完整的 1 Hz 数据留在 `data/fit/`。

官方拿不到的：training status / readiness、比赛预测、装备、睡眠分期时间线、
睡眠期间的 body battery 变化、全天的压力和呼吸曲线。活动天气本来就不依赖
Garmin——`get_run_weather` 按起点和小时去查 Open-Meteo。

刷新规则：窗口内的活动摘要每次重写；FIT 只拉一次（它不会变）；某一天如果离
今天不超过 2 天，或者它的睡眠 / HRV / 汇总缺失或是空壳，就重拉。

---

## 5. 附录

### 存储一览

```
data/
├── chat_memory.db        # LangGraph checkpoints + session_meta
├── cognition.db          # CME: topics · episodes · models ·
│                         #      topic_episode_links · topic_decisions ·
│                         #      pending_clarifications
├── get_activities/       # Garmin 原始 JSON dump
├── get_activity_details/ # 单次活动详情（遥测来源）
├── fit/                  # 原始 FIT 文件（官方同步），每个活动一个
├── ai-conversation/ ai-tool/ ai-chart/ ai-report/
│                         # Claude 的工作存档（见 data/README.md）
├── derived/              # 处理后的 CSV，含 daily_health_metrics.csv
├── manual_inputs/        # daily_checkins.json · planned_workouts.json ·
│                         # user_zones.json · run_*_meta.json
├── oauth/                # google_token.json、garmin tokens
├── traces/               # YYYY-MM-DD.jsonl agent traces
└── sync_state.json       # garmin_sync 游标
```

### Provider 路由

| 调用点 | 链 | 为什么 |
|---|---|---|
| Agent ReAct | gemini 3.1-flash-lite（固定） | 工具调用、大 context |
| summarize / consolidate / episodic summary | groq → gemini | 不占 agent 的 gemini RPM 预算 |
| embeddings | gemini embedding-2（固定，无 fallback） | 不同模型的向量在不同空间 |

限流感知的重试在前端（`coach-errors.ts`）：Gemini 429 → 10 秒冷却 + 自动
重试一次。

### 文档沿革 — 为什么以前有 8 个 doc

本指南取代了 8 个攒出来并逐渐过期的旧 doc：

| 旧 doc | 并入 | 为什么过期 |
|---|---|---|
| `architecture.md` | §1、§5 | 写着"17 个工具""流式延后""planned 流没接"——全都建好了 |
| `coach_brain_design.md` | §3.4.1 | 活的路线图——当前但啰嗦 |
| `coach_chat_design.md` | §3.4.2 | 状态头还写"尚未实现"，其实建好了 |
| `mcp_tools_design.md` | §3.3 | 5/9 的 v2 设计，比新增的 ~11 个工具早 |
| `IMPROVEMENTS.md` | §4 | 基建 backlog；item 1–3 完成，item 4 过期 |
| `CI.md` | §4.1 | 参考卡，吸收了 |
| `langsmith-setup.md` | §3.4.4 | 静态接入手册，不是追加式 |
| `PROMPT_CHANGELOG.md` | §3.4.3 | 版本表折进来了；per-commit "加一行" 约定现在指向 §3.4.3 |

没有单独保留的文件——这就是唯一的 doc。升 `PROMPT_VERSION` 时，把那行加到
[§3.4.3](#343-prompt-版本管理)。
