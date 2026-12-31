# Research Team for Codex

**一支能和你长期跟进一个研究方向的 Codex 团队。**

你决定要解决什么问题。**研发总控** 和你质疑假设、比较路线，**专业对话** 持续积累实验和实现细节。需要多人交叉验证时，你可以启动 **Swarm**。你想看结果时，总控会核对证据、梳理分歧，和你讨论下一步选择。

比如，用户多等了 300 毫秒，你想加缓存。第一次调查发现计时口径有问题。两周后，新的日志终于能分清排队和查询各用了多久。**团队怎么接着上次的发现往下做？什么时候该放弃加缓存？**

[安装与试用](#安装与试用) · [谁负责什么](#谁负责什么) · [跨轮次接续](#一次调查结束后) · [Swarm 如何工作](#swarm-如何工作) · [分工示例](#一次排查如何改变方向) · [群聊与任务池](#群聊与任务池)

## 谁负责什么

![你决定目标和权限，总控按上下文选择独立对话。你也可以直接启动 Swarm。](docs/architecture.svg)

仓库包含两个相互配合、也能单独使用的技能。

- **[Research Director · 研发总控](research-director/SKILL.md)** 跟进整个方向。它保留目标、约束、关键反证和待决事项。命令、重试、调试细节留在执行端。
- **[Research Swarm · 多人协作](SKILL.md)** 集中解决一个具体问题。已有方案就按授权分工实现，尚有疑问就先找证据。也可以跳过总控，直接启动 Swarm。

| 你提出的事 | 谁接手 | 带回什么 |
| --- | --- | --- |
| “要不要继续修现有方案？” | 你和总控 | 比较替代路线，明确什么证据会改变选择 |
| “把这版规则发布到两个仓库” | 熟悉这两个仓库的发布对话 | 分别核对发布范围、版本号和遗漏项 |
| “持续跟进求解器开发” | 长期专业对话 | 保留实验和实现上下文，汇报关键进展与阻碍 |
| “这几个解释互相矛盾，开 Swarm 查” | 当前或获授权的专业对话 | 并行查证、保留异议，按原目标验证结果 |

总控可以自己做短小核查。专业对话也能在你明确要求后启动 Swarm。**你决定是否改目标、扩大投入或改变已定路线。**

总控默认把任务交给独立对话。比如第二次发布时，优先找上次核对过仓库和公开范围的窗口，只补充这次的变化。每次派工都会根据难度、风险和交接成本重新选择模型和推理强度。

### 派给独立会话后，总控会等吗？

**默认不等。** 总控确认任务送达后就给你对话入口，执行者在原对话完成检查并交付。你可以直接聊别的，想了解进展时说一句“查一下刚才的任务”，总控会查一次。如果希望总控一直跟进，派发时可以说“等到完成再回复”。

<details>
<summary>展开查看可复制到项目 AGENTS.md 的总控规则</summary>

```markdown
### 研发总控的任务移交

- 仅在用户明确指定当前对话担任研发总控时应用以下规则。
- 除非用户指定总控亲自做，深入实现、编写诊断代码、编译或运行专项实验前须先移交。优先查找本项目已有专业对话，核对版本和在途任务，在授权内接续，避免重复派发。
- 整理、提交和发布也默认用独立对话。按工程、版本和证据复用上下文，只传增量。无合适窗口时按授权新建并登记。仅在用户指定时派临时子代理。
- 每次派发或接续都根据任务难度、风险和上下文复用成本选择模型与推理强度，遵守用户指定和客户端限制。
- 执行者在授权内完成任务、检查、修正并在原窗口交付。总控确认送达后简报分工和入口，继续其他工作或结束回复。默认不等待、不轮询、不主动跟踪或安排回调。
- 用户询问进度或结果时，按需查看一次。只有用户明确要求持续监督或等到完成时，才按指定范围跟踪。 Swarm 内部协作照常。
```

[查看完整调度规则](research-director/references/delegation.md)

</details>

### 总控什么时候会质疑方向

拿到了过去看不到的数据、局部指标反复改善但整体效果没变，或者你再次追问根因时，总控会回到原目标，问一句 **“如果手里没有这套旧实现，今天我们会怎么做？”** 它会把不同路线的成本、证据和取舍告诉你。

<details>
<summary>选了 B，为什么还要追问？展开看 60 分规则</summary>

总控只在准备投入一个方向时检查你对这次选择的理解。它先看你已经说过的话，每次只追问一个会影响决定的问题。日常执行和普通咨询不用考试。

> **你**　接口变慢了。帮我选条路线，然后开 Swarm，只读，最多三轮。

> **总控**　A 先查缓存命中率。B 先对齐客户端与服务端的计时记录。你想先查哪条？

> **你**　B。

> **总控**　两边的起点如果不同，直接相减会让我们误判什么？

> **你**　服务端可能从出队才开始计时。把差值都算成网络延迟，就会漏掉排队。先核对同一批请求。

> **总控**　60/100，通过。

这时总控直接按原要求启动只读调查。

选字母只确定方向。总控根据你对目标、机制、证据、成本和转向条件的理解计分，每项 20 分。不足 60 分就讨论缺口，达到 60 分立即停考，继续已授权的任务。已要求 Swarm 时不用再发一次命令。分数衡量你对取舍的理解，方案效果仍要验证。

[评分细则](research-director/references/cognition.md) · [路线复查](research-director/references/decisions.md) · [如何选择执行者](research-director/references/delegation.md)

</details>

## 一次调查结束后

一次 Swarm 可以结束，研究方向仍能继续。总控把关键决定、依据和**什么情况下需要重查**记进项目的[研发档案](research-director/references/memory.md)。例如，第一次只查清了请求数为什么对不上，团队就把“拿到逐条耗时后再判断是否加缓存”留下来。

换个会话，你可以这样接续。

> $research-director 接任研发总控。现在能看到每条请求的排队和查询耗时了，帮我重新判断加缓存还值不值得做。

总控读取之前的决定，用新证据复查。若额外等待主要来自排队，它会把排查排队原因与继续优化查询的代价放在一起比较，由你决定要不要转向。接续档案不会自动重启旧任务或沿用旧授权。

## Swarm 如何工作

**总控看整个项目，独立主理人负责本次 Swarm 的取舍。** 发起 Swarm 的对话担任主代理，把你的原题和硬约束交给主理人。即使你给了一张任务表，团队也能先讨论哪一项最能改变结论，再分配工作。

![主代理传达原题并落实派发，独立主理人裁定方向。成员查证、实施和互审，证据回到主理人手里，每轮复盘后决定继续或停止。](docs/swarm.svg)

1. **先决定查什么。** 主理人独立判断，不抢实现任务，也不审核自己的工作。成员可以质疑任何人，包括主理人。能在授权内做的小验证，直接带结果回来。
2. **能并行就分头做。** 主代理按依赖、可用席位和写入冲突派工。查证、实施、审核是职责，人数和分组随任务变。已批准的工程改动由非作者核对同一版本，再按验收目标检查整体效果。
3. **让反证影响决定。** 主理人亲自读完相关建议和反证。采纳要说明理由，暂缓要写明何时重查，放弃要指出依据。互补建议可以一起做，竞争解释用相同标准比较。
4. **每轮回到原目标。** 主理人决定继续、换人、重查旧问题或收束，也重新评估模型与推理强度。主代理汇报已证实的结果、仍未知的部分和停止原因。

| 你怎么说 | 团队如何处理 |
| --- | --- |
| `轻量 Swarm` | 最多 1 轮 |
| `Swarm` 或 `深度 Swarm` | 默认最多 10 轮，证据够了提前结束 |
| `Swarm 3 轮` | 最多 3 轮，同一批并行工作和审核不重复计轮 |
| `暂停 Swarm` | 停止新派发，交接在途任务，恢复时沿用剩余预算 |

模型和推理强度按工作选。核对日志可以用轻量配置，多项证据冲突时可以提高强度。每轮都可以维持原配置。实际选择受客户端和你的指定限制。

## 一次排查如何改变方向

下面是仓库自带的虚构演示。你只授权查日志，最多 3 轮。

![接口延迟排查。成员分别核对计时和重试，主理人根据新证据重开问题。](docs/workflow.svg)

| 时点 | 团队发现了什么 | 决定如何变化 |
| --- | --- | --- |
| 第 1 轮 | A 发现两边计时起点不同。B 怀疑重试被重复统计。 | 先对齐时间窗口。若请求数仍不一致，再查重试。 |
| 第 2 轮 | 同一批 100 个请求有 102 条服务记录。 | 重新打开 B 的建议，核对编号和时间，证实多出的两条是重试。 |
| 提前结束 | 请求数对上了，仍缺逐条客户端耗时。 | 解释了报表差异，还不能断定 300 毫秒花在哪里。到此停下，不改缓存。 |

## 群聊与任务池

每条发言先用一句话说明发现和影响。消息下方的已读只表示看过。想知道建议有没有改变决策，去任务池看处理理由和重查条件。

<p align="center">
  <a href="docs/chat.png"><img src="docs/chat.png" width="560" alt="群聊中的主理人和成员讨论如何核对请求时间和重试记录"></a>
</p>

<details>
<summary>查看任务池、审核记录和成员配置</summary>

| 任务池 | 成员分工 |
| --- | --- |
| [![复盘、验收条件和审核记录](docs/tasks.png)](docs/tasks.png) | [![成员配置和最近发言](docs/members.png)](docs/members.png) |

</details>

面板展示本机记录。调度由 Codex 完成，关闭网页不等于暂停任务。[群聊与隐私](references/chat.md) · [任务与审核](references/tasks.md) · [共享记录](references/coordination.md)

## 安装与试用

在项目根目录运行下列命令。多人协作需要 Codex 支持子代理。没有独立席位时，主代理会说明限制。演示和本地面板需要 Node.js 18+。

```sh
git clone https://github.com/AshenOneArt/codex-research-team.git .agents/skills/research-swarm
```

**使用完整团队**　将仓库里的 [research-director](research-director/SKILL.md) 文件夹复制到项目的 `.agents/skills/research-director/`，与 `research-swarm` 并列。在新会话里指定总控。

> $research-director 担任研发总控。接口变慢了，我想加缓存。先帮我判断方向，再用 Swarm 只读查日志，最多 3 轮。

**只用 Swarm**　跳过复制步骤，在新的 Codex 会话里直接发任务。

> $research-swarm 接口最近慢了 300 毫秒，帮我查查原因。只读日志，最多 3 轮。

<details>
<summary>已安装旧版 research-swarm？</summary>

仓库已更名。两个技能的命令和目录名都保留不变。如果你按旧版说明克隆过仓库，在项目根目录更新远端地址即可。

```sh
git -C .agents/skills/research-swarm remote set-url origin https://github.com/AshenOneArt/codex-research-team.git
```

</details>

**只看演示**　运行下面的命令，打开终端里的本机链接。演示使用虚构数据，不调用模型。按 `Ctrl+C` 退出。

```sh
node .agents/skills/research-swarm/examples/demo.cjs
```

[更多用法](references/usage.md) · [Swarm 完整规则](SKILL.md) · [总控完整规则](research-director/SKILL.md)

<details>
<summary>Quick start in English</summary>

Research Team for Codex combines two skills. Research Director tracks a research direction across sessions, revisits assumptions and coordinates specialist work. Research Swarm brings agents together to investigate or implement a specific task.

Clone the repository as shown above and start a new Codex session with subagent support.

> $research-swarm Investigate why requests take 300 ms longer. Read existing logs only. Stop after three rounds at most. Reply in English.

An independent lead reviews the evidence and decides what to investigate next. The coordinating agent dispatches work and checks the results. For project-level direction, optionally copy `research-director/` next to `research-swarm/` under `.agents/skills/` and invoke `$research-director`.

The Node.js demo starts a local board with fictional data and makes no model calls. Open the printed URL and press `Ctrl+C` to stop.

</details>
