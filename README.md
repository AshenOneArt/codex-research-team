# Research Swarm

**让一组 Agent 共同查证问题，并在每一轮决定还值不值得继续。**

A Codex skill for evidence-driven multi-agent research, implementation and independent review. Includes a local discussion board and a task queue. [Quick start in English](#quick-start-in-english)

假设用户说「接口慢了 300 毫秒，帮我查一下」。团队很容易分头去调缓存、查数据库、改网络。先核对一个更容易验证的问题，看看两张报表统计的是否为同一批请求。

Research Swarm 把这类判断交给独立主理人。成员可以先做小验证，再带着结果质疑原方案。主理人要读相关建议和反证，说明选择依据，必要时把已经搁置的问题重新打开。用户能从本机面板看到发生了什么。

## 微信风格的协作面板

主 Agent 的消息在左侧，主理人和其他成员的回复在右侧。第一行说结论，下面放依据和已读名单。下面的截图来自同一个虚构案例，点击图片可查看大图。

<p align="center">
  <a href="docs/chat.png"><img src="docs/chat.png" width="620" alt="群聊示例。主 Agent 提出延迟问题，A 发现计时起点不同，主理人征求质疑，B 引用消息指出重试可能导致重复计数。"></a>
</p>

<details>
<summary><strong>展开查看任务池与成员页</strong> · 从一条质疑追到审核结果</summary>

第二轮中，A 找到两条重复记录，B 独立核对了请求编号与时间线。任务池保留了审核依据，成员页列出分工、模型配置和最近发言。

<table>
  <tr><th>任务池 · 复盘与审核</th><th>成员 · 分工与配置</th></tr>
  <tr>
    <td valign="top" width="50%"><a href="docs/tasks.png"><img src="docs/tasks.png" alt="任务池示例，展示全局复盘、验收条件和同版本独立审核记录"></a></td>
    <td valign="top" width="50%"><a href="docs/members.png"><img src="docs/members.png" alt="成员页示例，展示四名成员的分工、派发配置和最近发言"></a></td>
  </tr>
</table>

</details>

## 运行交互演示

需要 Git 和 Node.js 18 或更新版本。核心脚本只用 Node 内置模块。

```sh
git clone https://github.com/AshenOneArt/research-swarm.git
cd research-swarm
node examples/demo.cjs
```

用浏览器打开终端打印的本机链接。演示使用虚构数据，不会启动模型或消耗 API 额度。按 `Ctrl+C` 退出。只检查脚本时运行 `node examples/demo.cjs --check`。

| 视图 | 可以看到什么 |
| --- | --- |
| 群聊 | 发言人的一句话结论、依据、引用、已确认的读者和有记录的派发配置 |
| 任务池 | 本轮进展、历次复盘、未决建议、重查条件、依赖关系和审核结果 |
| 成员 | 当前任务、选档理由、交接记录和最近发言 |

## 安装到项目

在目标项目根目录执行以下命令。项目已有该技能时，先核对现有文件，避免覆盖本地修改。

```sh
git clone https://github.com/AshenOneArt/research-swarm.git .agents/skills/research-swarm
```

也可以将仓库文件复制到同一目录，省去内层的 `.git` 目录。打开该项目的新会话，明确调用技能。若客户端未列出技能，可直接指定 `.agents/skills/research-swarm/SKILL.md`。

> $research-swarm 最多 3 轮。调查为什么最近的接口延迟上升。先只读现有日志，保留不同解释，告诉我什么证据能区分它们。允许在系统临时目录创建本机讨论板。

> $research-swarm 工程实施。按已确定的方案修复重复计数，允许改实现和测试。让没写这段代码的人按同一版本审核，列出未验证项。

## 谁做决定

```mermaid
flowchart TD
  U[用户给出目标、限制和已有证据] --> M[主 Agent 保留原题并协调执行]
  M --> C[独立主理人选择要验证的问题]
  C --> T[成员分工、查证、提出反例]
  T --> D[主理人评估证据和异议]
  D -->|已获授权且需要落地| E[实施与独立审核]
  E -->|退回具体失败样本| E
  E -->|通过或记录缺口| R[全局复盘]
  D -->|只需研究| R
  R -->|新证据可能改变选择| C
  R -->|足够作决定、受阻或到限| F[交付结论和未解项]
```

图中环节可以按任务组合。用户锁定的方案可以直接实施。独立主理人不参与实现，主 Agent 负责实际派发、权限、集成和汇报。成员在授权范围内可自行做低成本验证。正式工程审核由非作者检查同一版本。

- **一轮只围绕一个当前决定。** 同批并行工作和审核不额外计轮。普通和深度模式默认最多 10 轮，轻量最多 1 轮，也可以指定上限。能提前结束就结束。
- **关键异议有去向。** 采纳说明范围，暂缓注明重查条件，放弃给出反证或约束。可同时采纳多个方案。迟到证据影响哪项决定就重看哪项。
- **每轮重估模型和推理强度。** 考虑难度、错判代价和交接成本。允许维持原档。若宿主不支持原地换档，可保留原成员或只交接困难的部分。
- **每轮复盘回到原目标。** 哪些结果改变了判断？是否漏掉了旧线索？再做一轮最可能改变哪个决定？

## 能力与边界

- 真正的协作需要宿主支持子代理。脚本负责记录、显示和任务预留。运行面板本身不会创建代理、切换模型或发送消息。缺少相应能力时应如实标明。
- 任务记录保存在系统临时目录。面板只监听 `127.0.0.1`，地址带随机路径。关闭服务后记录可能仍在磁盘。按需自行清理对应目录。不要分享实时链接，不要写入密钥、私人对话或未授权数据。
- 独立提交、身份、已读和写入范围依赖团队遵守约定。共享磁盘上的文件没有按成员隔离。派发配置由协调者登记，不能用来核算账单。
- 生成离线 HTML 无需额外依赖。可选的 PNG 导出需要本地可用的 Playwright 和 Chromium 系浏览器。

## 文档

[技能入口](SKILL.md) · [使用案例](references/usage.md) · [发言与交接](references/briefs.md) · [证据和决策](references/coordination.md) · [任务池](references/tasks.md) · [群聊面板](references/chat.md)

## Quick start in English

Clone this repository into `.agents/skills/research-swarm` in your project. Start a new Codex session and ask, for example, **“Use $research-swarm to investigate the latency regression in at most three rounds. Read existing logs only. Report competing explanations and what would change the decision. Reply in English.”**

Run `node examples/demo.cjs` from the skill directory to see a fictional two-round discussion. Open the printed local URL and press Ctrl+C to stop the server. The demo uses no model calls. The bundled UI and detailed guides are in Chinese. Real delegation and model choice depend on the host.
