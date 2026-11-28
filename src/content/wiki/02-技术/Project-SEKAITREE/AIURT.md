---
type: 技术
projects: [Project-SEKAITREE]
navbox: Project-SEKAITREE技术
---

# AIURT

**AIURT**（全称 **AI Universal Runtime**，中文常称“**AI 通用运行时**”）是 [Systematic AI](./Systematic%20AI.md) 范式的标准系统级运行时架构。打个直观的比方，它之于各类 AI 应用，就像操作系统之于日常软件——它既不是取代操作系统的底层内核，也不是面向终端用户的聊天机器人或某套应用脚本，而是横亘在传统操作系统与上层 AI 应用之间的公共基础设施层。传统操作系统负责管理进程、内存、文件、网络与硬件设备等**计算资源**，AIURT 则专职管理任务、认知模块、语义状态、长期记忆、规划路由、过程评估与经验沉淀等**认知资源**。

| 项目 | 内容 |
| --- | --- |
| **全称** | AI Universal Runtime（AI 通用运行时） |
| **所属范式** | [Systematic AI](./Systematic%20AI.md) |
| **体系层级** | 通用认知运行时层（传统操作系统与上层应用之间） |
| **微内核五组件** | `Scheduler`、`Event Bus`、`GSM`、`GRM`、`Capability Registry` |
| **内部协议栈** | `COM`（认知对象模型）、`CIR`（认知中间表示）、`CRP`（认知运行时协议） |
| **对外接口层** | `Application API`、`Application Extension API`（基于 AEC 契约）、`Participant Integration SDK`、`Admin API` |
| **硬件依托** | 通用异构计算底座（CPU、GPU、NPU、网络与存储） |

---

## 设计定位与架构原则

> 主条目：[Systematic AI](./Systematic%20AI.md)

在传统的 AI 应用开发方式里，最常见的做法是围绕单个大语言模型套一层循环（即 **Agent Loop**）：用户输入丢给模型，模型决定调用某个工具，工具把结果拼成文本再塞回模型，如此循环往复直到输出答案。这种做法就像让餐厅主厨一边炒菜、一边记账、一边采购、一边洗碗——任务规划、状态维护、工具挑选、调度控制、记忆检索、出错恢复与过程评估全都塞给同一个模型。结果，每个应用团队都不得不在自家代码里重造一套残缺的“半成品运行时”：靠两个模型互发自然语言充当进程间通信，靠反复拼接 JSON 文本充当共享内存，靠在提示词里叮嘱几句充当生命周期管理，甚至靠再调一次模型来充当调度器。

AIURT 要做的，就是把这些反复重造的基础设施从应用里抽出来，做成一层公共的认知运行时。由此，工程视角从 **Model-centric**（以单一模型为中心）转向 **System-centric**（以完整智能系统为中心）：大语言模型与 Transformer 不再被硬塞成整台计算机，而是回归为系统里一类极擅长处理模糊语义的核心计算部件。四项上位范式原则的定义详见 [Systematic AI](./Systematic%20AI.md)，它们在 AIURT 运行时中的具体工程落点如下：

| 设计原则 | AIURT 工程落点 |
| --- | --- |
| **智能作为系统属性** | 衡量与优化对象不再是孤立的 `Model`，而是 `Model + Harness + Runtime + Environment` 构成的完整系统 |
| **能力与实现分离** | 通过 `Capability Registry` 与 `Module Manifest` 统一接入大语言模型、本地小模型、专用神经网络（CNN / GNN / Diffusion / GAN / Hypernetwork）、知识图谱、规则引擎、SAT/SMT 求解器、数值计算引擎、物理模拟器、数据库、文件系统与传统算法 |
| **结构优先于自然语言** | 自然语言留在网关入口与开放域理解层；内部流转统一采用 `COM` 类型化对象、`GSM` 显式状态、`CIR` 结构化中间表示与 `CRP` 控制信令 |
| **信号与数据分离** | 大体积业务与语义数据驻留于 `GRM`，`Event Bus` 仅传递轻量 `CRP` 控制信号与对象句柄，大幅削减重复序列化与上下文膨胀 |

### Agent 的重新定义

在 AIURT 体系里，过去常说的“Agent”不再是运行时底层的核心概念——Agent Loop 本质上只是一种应用写法，而不是操作系统级抽象。AIURT 内部真正的一等公民是 **`Task`**、**`Capability`**、**`Module`**、**`Event`**、**`State`**、**`Object`**、**`Plan`**、**`Evaluation`** 与 **`Policy`**。像编程助手（Coding Agent）、研究助手（Research Agent）、个人助理、IDE 插件或仿真智能体，都重新退回为构建在 AIURT 之上的应用或集成参与者，直接复用统一的调度、状态、记忆、重规划与评估底座，不再各自重复造轮子。

---

## 总体五层架构

AIURT 采用自上而下的五层分层结构：向上为应用屏蔽异构模块的调度细节，向下依托传统操作系统与通用硬件（CPU、GPU、NPU、网络与存储）提供的算力与存储能力。

```text
┌──────────────────────────────────────────┐
│            Application Layer             │
│  Chatbox / IDE / Coding Agent / App      │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│            AIURT API Gateway             │
│  Session / Interaction / Task / AEC      │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│         Protocol & State Layer           │
│     COM / CIR / CRP / GSM / GRM          │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│              Runtime Core                │
│     Scheduler / Event Bus / Registry     │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│            Capability Modules            │
│  Planner / Executor / Memory / Evaluator │
│  Solver / World Simulator / Sleeper      │
└────────────────────┬─────────────────────┘
                     │
┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─▼─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┐
┆     宿主环境（非 AIURT 层）              ┆
┆     Host OS / CPU / GPU / NPU / Network  ┆
└ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┘
```

图中五个实线框依次构成 AIURT 的完整五层结构；底部虚线框是承托整个运行时的宿主操作系统与通用异构硬件环境，不属于 AIURT 层级。`Capability Modules` 在逻辑上运行于最小核心之外，图示将其放在 `Runtime Core` 下方，以体现由核心统一调度驱动的下游能力实现关系。

### 认知资源与计算资源的分工

AIURT 并不替代宿主操作系统，而是像“搭积木”一样站在传统操作系统之上，双方各管一摊：

| 管理维度 | 传统操作系统（管计算资源） | AIURT（管认知资源） |
| --- | --- | --- |
| **执行主体** | 进程、线程与协程 | AI 任务、任务[有向无环图](https://zh.wikipedia.org/wiki/%E6%9C%89%E5%90%91%E6%97%A0%E7%8E%AF%E5%9B%BE)（TaskDAG）与认知能力模块 |
| **状态与内存** | 虚拟地址空间、页表与共享内存段 | 显式任务/会话状态机（`GSM`）与全局运行时对象内存（`GRM`） |
| **持久化存储** | 文件系统与块设备 | 结构化多层长期记忆（语义、图谱、情节与过程记忆） |
| **通信机制** | 信号、管道、套接字与硬件中断 | 异步事件总线（`Event Bus`）与三层结构化认知协议（`COM`/`CIR`/`CRP`） |
| **调度与演进** | CPU 时间片调度与设备驱动管理 | 异构能力路由、声明式实例生命周期对齐、过程评估与离线经验沉淀 |

### 微内核原则

AIURT 严格遵循[微内核](https://zh.wikipedia.org/wiki/%E5%BE%AE%E5%85%A7%E6%A0%B8)（microkernel）式设计纪律：把核心做得极小、极稳。它的最小核心（Kernel-like Core）横跨 **Runtime Core**（`Scheduler`、`Event Bus`、`Capability Registry`）与 **Protocol & State Layer**（`GSM`、`GRM`）两层，总共只包含这五项正交组件。凡是带有具体智能或业务逻辑的组件（如规划、执行、记忆、评估、仿真、求解与离线整理），一律作为可热插拔的能力模块放在核心之外。这样做是为了防止核心越写越臃肿，最终退化成又一个难以替换零件的巨型 Agent 框架。

---

## 微内核五组件

为了直观理解这五个核心组件如何配合，不妨把整个 AIURT 想象成一座高效运转的协作中心：**`Scheduler`** 是统筹节奏与资源分配的自动调节中枢，**`Event Bus`** 是只报编号不搬货物的内部传呼系统，**`GSM`** 是挂在墙上实时标明进度的总控白板，**`GRM`** 是大家凭取件号直接取阅的公共资料柜，而 **`Capability Registry`** 则是写明每位专家特长、收费与空忙状态的“能力黄页”。

### 声明式调度器（Scheduler）

**Scheduler** 是 AIURT 的中枢执行调度器。它不介入“思考任务内容”，只裁决一个清晰的问题：“**谁在什么时候，用什么资源和权限，执行哪项能力**”。其核心职责包括：

- 依据 `CRP` 控制信号激活或唤醒对应认知模块；
- 结合能力契约、优先级与实时性能指标，挑选最合适的 `Capability Provider`；
- 管理模块实例池，决定何时拉起、复用、挂起或销毁实例；
- 调度并发任务与依赖分支，管控算力、内存与外部调用额度；
- 处理优先级抢占、超时中断、主动取消、故障隔离恢复以及按负载弹性伸缩。

在控制机制上，Scheduler 采用期望状态调谐（Declarative Desired State → Reconciliation）控制回路——类似于自动恒温器，不是开机喊一次“启动”就撒手不管，而是持续比对当前实际运行的模块拓扑与生效策略描述的理想状态，只要出现偏差就不断拉回对齐。

### 异步事件总线（Event Bus）

**Event Bus** 是模块间异步通信的内部传呼网，基于[发布/订阅](https://zh.wikipedia.org/wiki/%E5%8F%91%E5%B8%83/%E8%AE%A2%E9%98%85)机制构建，支持事件发布、主题订阅、定向投递、广播、多播、条件过滤、优先级排序、事件生命周期管理与全链路追踪。

为兑现“信号与数据分离”并实现平日静默、有事即醒的稀疏激活，总线绝不搬运笨重的原始文档，而只传递轻量的 **CRP 控制信号**与 **GRM 对象句柄**：

```text
Event:
    type = IntentReceived
    taskHandle = 0x1001
```

目标模块听到传呼后被唤醒，再凭 `0x1001` 这个“取件号”按权限去公共资料柜读取真正的结构化对象。

### 全局状态管理器（GSM）

**GSM**（Global State Manager）相当于挂在总控室墙上的权威进度白板，是运行时的显式[有限状态机](https://zh.wikipedia.org/wiki/%E6%9C%89%E9%99%90%E7%8A%B6%E6%80%81%E6%9C%BA)基础设施。它不负责堆放繁杂的业务正文，而是专门记录并校验“系统此刻处于什么状态，以及下一步允许发生哪些合法迁移”，托管范围涵盖：

- 当前会话（Session）与任务（Task）的运行状态；
- `TaskDAG` 节点依赖与执行阶段状态；
- 当前生效的计划版本号与任务分支拓扑；
- 各能力模块的健康状态、权限边界与生命周期状态；
- 错误状态、任务取消标记与当前世界状态引用。

### 全局运行时内存（GRM）

**GRM**（Global Runtime Memory）是所有模块共享的“公共资料柜”，在工程定位上类似于共享内存、对象存储与运行时对象注册表。它集中存放 `COM` 对象、任务与计划对象、中间推理结果、工具输出、评估报告以及记忆访问句柄：

```text
GRM Object Table:
    0x1001 → IntentObject
    0x1002 → TaskDAG
    0x1003 → EvaluationResult
    0x1004 → MemoryQuery
```

模块之间只需互相递交编号句柄，而不必把整份数据反复复制粘贴。在同节点内，这种设计能够实现零拷贝共享；在整体系统层面，则大幅削减了高频序列化、反序列化、大段 JSON 拷贝以及重复拼接上下文所带来的算力与延迟损耗。

### 能力注册表（Capability Registry）

**Capability Registry** 是整个运行时的“能力黄页”，负责将抽象的“需要做什么（Capability）”与具体的“由谁来做（Provider）”解耦。例如，同样一项 `PlanTask`（任务规划）能力，黄页里可以同时登记 `FrontierPlanner`、`LocalPlanner`、`RulePlanner` 与 `MCTSPlanner` 四位提供者，调度器看任务难易与预算随时点将。注册表持久化记录以下元数据：

- 能力标识符、输入/输出 Schema、支持的 `CIR` 与 `CRP` 子集；
- Provider 优先级、实时吞吐/延迟/准确率指标、资源需求与权限声明；
- 上下游依赖关系与当前实例运行状态；
- 拓扑属性：是否支持弹性启动、多实例并发、本地执行或远程分布式调用。

---

## 三层内部协议栈

模块之间如果光靠自然语言对话来配合，就像一场多轮“传话游戏”，传得越远信息越走样。AIURT 用三层严密的结构化协议取代模糊传话；借用现代物流仓库来类比：**`COM`** 是标准快递箱的尺寸与面单格式，**`CIR`** 是箱内按行业标准写明的货物清单与蓝图，而 **`CRP`** 则是调度员下达的简短搬运工单。

```text
COM（对象表示层：对象是什么）
  ↓
CIR（认知语义层：对象表达什么）
  ↓
CRP（运行控制层：系统应该做什么）
```

### 认知对象模型（COM）

**COM**（Cognitive Object Model）定义运行时内部所有结构化数据的统一包装规格，定位类似于 Protobuf、MessagePack 或 IPC 对象模型。每个 `COMObject` 都带有标准头部（Header）、业务载荷（Payload）、全局对象标识（`objectId`）、类型描述符（Type Descriptor）、模式版本号（`schemaVersion`）、所有权声明（Ownership）、生存周期（Lifetime）、溯源元数据（Metadata）与 Schema 引用，确保任意一份数据跨模块传递时都格式清晰、来历可查。

### 认知中间表示（CIR）

**CIR**（Cognitive Intermediate Representation）是 AIURT 的语义[中间表示](https://en.wikipedia.org/wiki/Intermediate_representation)（Intermediate Representation）层。它不是一套强行套用全世界的死板模板，而是按认知领域细分的一组 Schema 家族，典型成员包括 `IntentCIR`、`TaskCIR`、`PlanCIR`、`CodeCIR`、`MemoryCIR`、`WorldStateCIR` 与 `EvaluationCIR`。例如，一句自然语言重构需求进入系统后，会被转译为清晰的 `IntentCIR`：

```text
IntentCIR:
    intentType = "ModifyProject"
    target = "CoreService"
    operation = "Refactor"
    constraints = ["PreservePublicAPI", "ZeroRegression"]
    expectedOutput = "VerifiedPatchSet"
```

用显式结构表达意图与约束后，系统显著抑制了多轮自然语言转述造成的信息衰减与指令漂移。

### 认知运行时协议（CRP）

**CRP**（Cognitive Runtime Protocol）是运行时的控制平面指令，角色相当于操作系统的[系统调用](https://zh.wikipedia.org/wiki/%E7%B3%BB%E7%BB%9F%E8%B0%83%E7%94%A8)（syscall）与调度命令。它只发简短工单、不承载大块业务数据，通过操作码（`opcode`）与句柄精确驱动系统动作——如激活某项能力、读写 `GRM` 对象、发布事件、请求状态变更、增减实例、触发重规划、请求评估或写入记忆：

```text
CRP:
    opcode = ExecuteCapability
    capability = "EvaluateCode"
    inputHandle = 0x1001
    outputHandle = 0x1002
```

---

## 模块系统与生命周期管理

### 能力提供者与模块清单（Module Manifest）

在 AIURT 里，模块不是焊死在主板上的零件，而是按统一契约注册进来的能力提供者。一个模块可以身兼数职（例如同时提供 `ReadMemory`、`WriteMemory` 与 `ConsolidateMemory`），同一项能力也可以由多个技术路线迥异的模块共同承接。模块之间不得直接绑定彼此的内部实现，只能面向 Capability、Schema、Event、State、Permission 与 Dependency Contract 协作。

每个模块入场注册时，都必须递交一份标准化的“履历表”——**Module Manifest**，向微内核写明自己能干什么、吃什么格式、要多大资源与权限：

```text
Module Manifest
├── Identity                   （模块唯一标识与版本）
├── Capabilities               （对外提供的能力清单）
├── Input / Output Schemas     （强类型输入与输出模式）
├── Consumed / Published Events（订阅与发布的事件类型）
├── GRM Read / Write Types     （允许读写的运行时对象类型）
├── State / Module Dependencies（状态依赖与上游能力依赖）
├── Required Permissions       （最小权限申请集）
├── Resource Requirements      （算力、显存与内存配额）
├── Performance Metrics        （延迟、吞吐与质量基准）
├── Priority                   （调度优先级）
└── Lifecycle Policy           （支持的生命周期策略集合）
```

### 五维正交生命周期策略

传统脚本框架管理模块，往往只有简陋的 `start()`（开机）和 `stop()`（关机）两个开关。AIURT 把模块生命周期拆成了五个互不干扰的控制维度——就像精细管理一家医院或门店的排班表：什么时候到岗、下班后桌上的记录留不留、同时配几个人手、忙起来能不能临时加人，以及这份档案谁有权限翻看。

| 策略维度 | 可选策略值 | 工程语义 |
| --- | --- | --- |
| **Startup（启动时机）** | `on-startup` / `on-demand` / `prewarm` / `never-auto-start` | 控制模块随运行时开机拉起、有人调用再启动、提前预热待命，或仅限人工显式启动 |
| **Persistence（持久化等级）** | `ephemeral` / `session-persistent` / `task-persistent` / `runtime-persistent` / `system-persistent` | 界定模块状态随单次调用清空、随会话或任务留存、随当前运行时进程存活（`runtime-persistent`），还是跨运行时重启长期持久保存（`system-persistent`） |
| **Cardinality（实例基数）** | `singleton` / `one-per-session` / `one-per-task` / `pooled` / `unrestricted` | 约束全系统单实例、每个会话或任务独占一份、池化复用，或按需不设上限 |
| **Scaling（扩缩策略）** | `fixed` / `elastic` / `burstable` / `manually managed` | 定义实例数量固定、随负载自动弹性伸缩、允许突发扩容，或纯人工治理 |
| **Scope（作用域）** | `system` / `user` / `session` / `task` / `module-local` | 划定模块状态与数据的隔离可见边界 |

模块在 Manifest 中声明自己**支持**哪些策略，系统配置与管理员则可在此基础上覆盖或收紧，合成最终的生效策略（Effective Policy），交由 Scheduler 持续调谐。

---

## API 网关与语义编译机制

外部应用不需要操心 AIURT 内部复杂的微内核与协议栈，统一通过 **AIURT API Gateway** 打交道。就像一座大型建筑会区分访客前台、员工通道与机房门一样，网关按调用方身份与信任级别划分了四类接口，并在入口处内置了“语义编译器”。

### 四类外部访问与治理接口

| 接口层级 | 适用对象 | 核心能力与边界约束 |
| --- | --- | --- |
| **Application API** | 普通应用开发者 | 相当于标准化“访客前台”，细分为三组接口：<br>1. **Session API**：会话创建、读写、关闭与用户上下文维护；<br>2. **Interaction API**：单次独立交互（问答、翻译、多模态生成、结构化转换）；<br>3. **Task API**：长程多轮可管理任务（创建、查询、暂停、恢复、取消、获取进度/计划版本/评估报告与请求重规划） |
| **Participant Integration SDK** | 深度集成应用（如 IDE）与第三方模块 | 相当于带权限胸牌的“内部通道”，受控开放 Capability、State、Runtime Memory 与 Event API；须严格声明读写与发布白名单（例如 IDE 仅可读取 `CurrentTask`/`ProjectState`/`EvaluationResult`、写入 `ProjectMetadata`/`UserApprovedMemory`、发布 `FileChanged`/`TestFailed`），禁止越权修改全局内核状态 |
| **Admin API** | 系统运维面板与管理工具 | 相当于“机房运维入口”，负责模块安装卸载、全局策略与权限调控、模型提供者配置、资源监控、事件与审计日志管理、生命周期干预 |
| **Application Extension API**（基于 AEC 契约） | 需直接调用特定内部能力的上层应用 | 通过 **AEC**（Application Extension Contract）注册强类型扩展端点（如 `ai.dynapi.memory.inspect`、`ai.dynapi.memory.repair`、`ai.dynapi.task.getPlan`、`ai.dynapi.evaluator.getReport`），供客户端 SDK 自动生成强类型调用代码 |

**AEC** 就像发给合作方的“**指定楼层与房间的专用门禁卡**”，绝不是“万能总钥匙”。每份 AEC 必须写清外部端点名、输入输出 Schema、对应 `CIR`/`CRP`、权限、状态/GRM 访问范围以及 **Invocation Policy**（规定复用已有实例还是新建、无活跃实例时是否自动拉起、排队并发与跨会话规则；客户端不允许自行捏造超出合约的调用策略）。同时，网关强制把 Extension API 与 Interaction/Task API 做语义隔离：通过签名校验、`CIR`/`CRP` 约束、权限与数据流审计，防止外部应用借 `memory.inspect` 私自抽出一大段文本偷偷塞进提示词，避免扩展接口沦为不受监管的“隐形 RAG 注入后门”。

### 三路径语义编译前端

传统做法常把一切用户输入通通打包成自然语言提示词扔给大语言模型，既慢又贵。AIURT 的 API Gateway 更像一座智能工单分流台（编译器前端），按输入的规范程度分走三条路径：

1. **路径一 · 原生语义匹配**：输入本身已经按标准表单填好（符合 AIURT 原生 Schema），经 `Schema Validation` 直接转为 `CIR` 与 `CRP` 下发调度，全程无需惊动语言模型。
2. **路径二 · 已知语义映射**：输入虽是外部格式（例如 IDE 任务结构），但双方早有固定对照表，经 `Deterministic Adapter` 确定性翻译成内部 `CIR` 与 `CRP`。若数据格式非法，网关直接退回报错，**绝不静默丢给语言模型靠猜测兜底**。
3. **路径三 · 未知或歧义语义**：只有遇到自由口语、开放域自然语言或陌生结构，靠规则实在映射不动时，才请出 `Semantic Parser` 做语义解析，生成 `CIR` 与 `CRP`。

### Semantic JIT（语义即时编译）

如果同样的口语指令每天重复出现上万次，次次都让通用语义模型从头理解，就像熟练工每天上班还得翻新手手册一样浪费。AIURT 引入了类比[即时编译](https://zh.wikipedia.org/wiki/%E5%8D%B3%E6%99%82%E7%B7%A8%E8%AD%AF)（JIT）中分层编译（Tiered JIT）思想的 **Semantic JIT**——随着系统不断运行，`Semantic Parser` 会记下高频样本、意图分布、参数模式、置信度与用户纠偏，由后台 `Sleeper` 自动将其从“翻词典慢读”逐级编译成“肌肉记忆快路径”：

| 路径特征 | 编译目标（执行器） | 典型延迟与确定性 |
| --- | --- | --- |
| **高频、稳定、边界明确** | 正则表达式 / `Pattern Rule` | 微秒级、完全确定 |
| **结构稳定、分支有限** | 决策树（`Decision Tree`）或轻量分类器 | 亚毫秒级、高度可解释 |
| **领域受限、表达多变** | 专用微型语言模型（`Tiny Specialized LLM`） | 毫秒级、本地低算力可控 |
| **开放域、陌生、高度歧义** | 通用语义解析器（`General Semantic Parser`） | 秒级、作为解释慢路径兜底 |

经由 Semantic JIT，系统越用越顺手，不断把重复的认知计算开销固化为廉价、稳定的确定性路径。

---

## 标准能力模块群

依托微内核契约，AIURT 向外挂载七类标准能力模块，以[异构计算](https://zh.wikipedia.org/wiki/%E5%BC%82%E6%9E%84%E8%AE%A1%E7%AE%97)与[神经符号 AI](https://en.wikipedia.org/wiki/Neuro-symbolic_AI)思路把不同性质的工作交给最擅长的模块来做：

### Planner 与分层规划路由（Planner Router）

**Planner** 负责拆解任务、生成执行计划、构建 `TaskDAG`、分析依赖与风险，并在局势变化时发起重规划与计划版本管理。它只管“**应该做什么、为什么这么做**”，不亲自下场操作工具。

现实中的任务轻重不一，好比医院看病需要分级诊疗——普通擦伤按标准处方处理即可，不必事事惊动顶级专家会诊。AIURT 通过 **Planner Router** 实现五级异构路由：

| 任务复杂度与特征 | 路由目标 | 架构收益 |
| --- | --- | --- |
| **简单、稳定、可验证** | 决策规则 / 专家系统 | 零随机性、近零算力消耗 |
| **中等复杂度、状态空间清晰** | [蒙特卡洛树搜索](https://zh.wikipedia.org/wiki/%E8%92%99%E7%89%B9%E5%8D%A1%E6%B4%9B%E6%A0%91%E6%90%9C%E7%B4%A2)（MCTS）/ 经典搜索与规划算法 | 可证明搜索边界、高可测试性 |
| **结构化垂直领域任务** | 本地轻量小模型 | 低延迟、本地隐私隔离 |
| **复杂但领域边界明确** | 中型本地语言模型 | 兼顾语义灵活性与推理成本 |
| **开放域、高风险、长程跨领域规划** | 前沿大语言模型（Frontier LLM） | 把最昂贵的算力留给真正需要高阶泛化智能的顶层决策 |

### Executor（执行器）

**Executor** 好比戴着隔离手套在操作台干活的一线技师，专责调用工具、读写文件、运行命令与代码、访问外部服务、在受控沙箱中试跑并回报结构化结果。它的权限被严格收敛：无权擅自篡改总控白板（全局状态）、长期记忆或系统策略，也不能绕开 `Evaluator` 自行宣布成功。一旦操作失败或发现前提假设已经失效，它只需立刻发出 `ExecutionFailed`、`PlanInvalidated` 或 `NeedReplan` 信号交由调度器与规划器接手，避免陷入“越错越试、越试越乱”的死循环。

### Memory（多层结构化记忆）

**Memory** 模块将系统记忆划分为七类层次：负责长期或会话域知识沉淀的 **Semantic Memory**（语义记忆）、**Graph Memory**（图谱记忆）、**Episodic Memory**（情节记忆）、**Procedural Memory**（过程记忆）与 **User State**，以及面向执行期的 **Runtime Memory**（作为记忆模块对接内核 `GRM` 活跃对象的工作集视图）与 **Task State**（任务维度的持久化记忆快照；运行期权威任务状态仍以内核 `GSM` 为准）。

不少人容易把记忆模块误当成普通的[检索增强生成](https://zh.wikipedia.org/wiki/%E6%AA%A2%E7%B4%A2%E5%A2%9E%E5%BC%B7%E7%94%9F%E6%88%90)（RAG），其实两者差别很大：传统 RAG 就像考试前临时冲进图书馆按关键词复印几页纸塞进桌洞翻看，只管“把相关文本找出来”；而 AIURT 的 Memory 是一座受全生命周期治理的“**长期个人档案室**”，每条记录都标明结构、类型、来源、置信度、时间戳、关系网与版本号，错了可以订正，过时可以清理，查阅过程有据可循。检索只是这座档案室的对外窗口之一，它真正配合 `Evaluator` 验证与 `Sleeper` 整理回答的问题是：“系统长期知道什么、经历过什么、相信什么、如何纠错，以及这些经验如何约束后续行为”。

### Evaluator（双重价值评估器）

**Evaluator** 构成整个运行时的价值标尺，它既当“验收员”，又当“审计员”，绝不只是给最终答案打个草率分数：

- **意图完成评估（Intent Completion Evaluation）**：充当“结果验收员”，检验最终产出是否真正满足用户意图与显式约束、结果是否正确、有没有遗漏关键目标。
- **过程评估（Process Evaluation）**：充当“过程审计员”，复盘一路走来的轨迹是否绕了远路、是否白烧了算力与 Token、有没有反复调用无效工具、发现错误与验证是否及时、能力路由选型是否得当，以及最终方案是否易于维护。

### World Simulator（世界模拟器）

**World Simulator** 相当于行动前的“沙盘推演室”，融合世界模型（World Model）、扩散模型、物理引擎、数值模拟、环境仿真、领域规则与反事实推演。它不是为了生成炫目的画面，而是帮 `Planner` 与 `Sleeper` 提前推演：“如果走出这一步，外部环境与系统状态大概率会怎么变？”

### Logic and Numerical Solver（逻辑与数值求解器）

强迫概率语言模型靠语感硬算复杂方程或严密逻辑证明，既慢又容易出错。AIURT 将这类严格确定性负载交给专用模块——包括 SAT/SMT 求解器、符号代数系统、高性能科学数值引擎、约束求解器与[形式化验证](https://zh.wikipedia.org/wiki/%E5%BD%A2%E5%BC%8F%E9%AA%8C%E8%AF%81)引擎。语言模型在这里退居“翻译官与调度助手”：把自然语言转写成形式化约束、选好求解器，再把严谨结果翻译回人类易懂的解释。

### Sleeper（离线学习与经验整合模块）

**Sleeper** 模块好比人类夜间的“睡眠整理”。白天系统忙着执行任务、记下运行轨迹与评估反馈；待到空闲或离线周期，Sleeper 开始静静复盘，找出高频套路与失败教训，甚至借助 `World Simulator` 开展“梦境式”反事实推演。

更重要的是，它打破了“学新东西就必须重训整个大模型”的思维定式，能够按经验性质精准产出多样化的升级成果：更新图谱与长期记忆、写入确定性规则、编译 `Semantic JIT` 路由、优化 Planner 策略、微调轻量小模型、生成 LoRA 适配器或 Hypernetwork 权重生成器、调整模块配置，以及校准 Evaluator 评判标准。

---

## 任务执行模型与持续学习

### 闭环任务执行与计划版本化

一项复杂多轮任务进入 AIURT 后，不再是一团不可控的黑盒对话，而是沿着清晰、可审计的闭环流水线稳步推进：

```text
用户请求
  ↓
API Gateway（语义前端编译）
  ↓
IntentCIR → GRM 创建 IntentObject
  ↓
CRP: CreateTask → Planner 规划生成 TaskDAG（Plan v1）
  ↓
Scheduler 依据依赖与能力注册表调度
  ↓
Executor / Memory / Solver / World Simulator 协同执行
  ↓
Evaluator 执行意图完成度与过程双重评估
  ├── 满足 Intent → 归档结果并完成任务（轨迹移交 Sleeper）
  └── 未满足 Intent → 触发 Replan → 生成新计划版本（Plan v2 / v3）→ Scheduler 继续执行
```

就像代码提交有版本历史一样，AIURT 要求所有计划变更实行版本化管理（`Plan v1 → Plan v2 → Plan v3`）。重规划绝不是把旧记录抹掉重来，而是一次完整留痕的状态演进：由 `GSM` 登记版本号切换与状态跃迁，同时将修改原因、触发信号、提议模块、新旧计划的结构差异以及更新后的收益验证对象存入 `GRM` 或审计日志，并在状态记录中以句柄引用。

### 分层持续学习机制

让单个巨型神经网络一边在线干活、一边实时改写自身权重而不遗忘旧知识，是极其棘手的难题。AIURT 的应对之道是“分层解耦、各干各的”：

- **模型层**：专注于底层机器学习算法本身的进步，包括 Continual Learning、Online Learning、强化学习（RL）、自博弈（Self-play）、合成数据、奖励建模、Verifier、Hypernetwork、LoRA、参数隔离与经验回放。
- **系统层**：由 AIURT 负责在运行期收集经验、保存完整状态快照、执行结果与过程双重评估、筛出值得保留的教训，并裁决这条经验该沉淀到记忆库、写进规则、改模块配置还是交给模型微调；同时统筹离线整合、验证新改动是否真有提升，一旦发现退化立即安全回滚。

通过这种分工，系统既能随时吸收模型层的新算法，又不至于把一切进化压力都压死在单一模型参数上。

---

## 架构验证与分阶段演进

### 参考原型原则与系统对照评测

从零构建整套分布式运行时工程量巨大，因此在早期验证阶段，AIURT 遵循一条务实原则：“**原型可以暂时省去复杂的分布式模块体系，但绝不能省略模块系统的核心语义**”。换言之，单进程最小内核参考原型可以先在同一个进程内写死 `Planner`、`Executor`、`Evaluator`、`Memory` 与 `Sleeper` 等基础模块，用内存对象表实现 `GRM`、轻量状态存储实现 `GSM` 并配以基础异步调度器；但在接口边界上，必须从第一天就完整体现 `Capability`、`Provider`、`Task`、`Event`、`State`、`Object Handle`、`Lifecycle` 与 `Permission` 契约，为日后平滑拆出铺路。

为了客观检验这套架构是不是真的比传统写法更强，AIURT 确立了严格的对照评测范式（A/B Test）：把**同一基础模型、同一套工具、同一代码或业务环境、同一组任务与同等权限**全部锁死不变，只把外围框架换成“传统 Agent Loop（对照组）”与“AIURT Runtime（实验组）”同台竞技，量化对比以下指标：

- 任务最终成功率与产出质量；
- 总 Token 消耗、语言模型调用次数、工具调用次数与上下文峰值长度；
- 端到端执行耗时、重复无效推理次数、错误恢复次数与计划修正次数；
- 过程评估得分与长期记忆污染率。

只要在模型与工具完全相同的条件下测出显著收益，便可作为系统架构本身带来独立增益的直接证据。

### 五阶段演进路线

AIURT 的工程落地被规划为五个循序渐进的演进阶段，从单机小原型一步步长成跨节点分布式异构运行时：

| 演进阶段 | 阶段名称 | 核心里程碑与能力特征 |
| --- | --- | --- |
| **Phase 1** | **Monolithic Runtime**（单进程运行时） | 单进程内核原型，内置基础认知模块，以内存对象表实现 `GRM`、状态存储实现 `GSM`，完成核心抽象与对照实验验证 |
| **Phase 2** | **Stable Contracts**（契约固化） | 冻结并稳定 `COM`/`CIR`/`CRP` 三层内部协议栈，以及 `Capability API`、`Task API`、`Evaluator`、`Memory` 与五维生命周期策略规范 |
| **Phase 3** | **Extract Module System**（模块系统解耦） | 将认知组件抽离微内核，全面上线动态模块注册、多 Provider 发现、最小权限隔离、依赖解析、多实例池化与弹性调谐调度 |
| **Phase 4** | **Third-party Modules**（第三方模块生态） | 开放外部标准接入规范，允许第三方独立开发并热插拔 `Planner`、`Memory`、`Solver`、`World Simulator`、`Evaluator` 与异构模型提供者 |
| **Phase 5** | **Distributed / Heterogeneous Runtime**（分布式异构运行时） | 跨越单机边界，实现本地与云端模块协同、通用 CPU/GPU/NPU 异构资源感知调度、分布式 `GRM` 对象共享与跨节点远程 `Capability` 透明调用 |

---

## 参见

- [Systematic AI](./Systematic%20AI.md)
- [魔导动力学](./魔导动力学.md)
- [魔导软件栈](./魔导软件栈.md)
- [世界网关](./世界网关.md)
- [STNet](./STNet.md)

---

### Navbox · Project-SEKAITREE 技术底座

- **认知系统与运行时**：[Systematic AI](./Systematic%20AI.md) · **AIURT**
- **神秘学与魔导工程**：[神秘学四公理](./神秘学四公理.md) · [魔导动力学](./魔导动力学.md) · [魔导软件栈](./魔导软件栈.md) · [魔导硬件体系](./魔导硬件体系.md)
- **超空间与跨界网络**：[世界网关](./世界网关.md) · [STNet](./STNet.md) · [DivineNet](./DivineNet.md) · [GitHub.st](./GitHub.st.md)
