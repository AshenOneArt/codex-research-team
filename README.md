# Research Swarm

让多个 Codex Agent 分头查证、互相质疑。你可以在群聊里看到谁发现了什么，以及团队为什么改变方向。

![示例流程。两名成员分别检查计时和重试，主理人每轮核对证据，决定继续查还是汇报结论。](docs/workflow.svg)

如果你已经定好方案，团队可以直接分工实现，再由没参与编写的人审核。

<p align="center">
  <a href="docs/chat.png"><img src="docs/chat.png" width="560" alt="群聊示例。A 发现计时起点不同，主理人征求意见，B 指出重试可能导致重复计数。"></a>
</p>

<details>
<summary>查看任务池和成员分工</summary>

| 任务池 | 成员分工 |
| --- | --- |
| [![复盘、验收条件和审核记录](docs/tasks.png)](docs/tasks.png) | [![成员配置和最近发言](docs/members.png)](docs/members.png) |

</details>

## 怎么用

在项目根目录安装，然后打开新的 Codex 会话。

```sh
git clone https://github.com/AshenOneArt/research-swarm.git .agents/skills/research-swarm
```

试着这样说，团队最多查三轮，查清楚就提前结束。

> $research-swarm 接口最近慢了 300 毫秒，帮我查查原因。只读日志，最多 3 轮。

多人协作需要 Codex 支持子代理。想先体验群聊，用 Node.js 18+ 运行下面的命令，打开终端里的链接。演示使用虚构数据，不调用模型。

```sh
node .agents/skills/research-swarm/examples/demo.cjs
```

[更多例子](references/usage.md) · [协作规则](SKILL.md) · [任务分配](references/tasks.md) · [群聊与隐私](references/chat.md)

## 可选的研发总控

想先判断方向值不值得投入，可以把仓库里的 [research-director](research-director/SKILL.md) 文件夹复制到项目的 `.agents/skills/research-director/`，与 `research-swarm` 并列。在新会话中试试这个例子。

> $research-director 担任研发总控。接口变慢了，我想加缓存。帮我判断这个方向，再用 Swarm 只读查日志，最多 3 轮。

总控可以列出方案。选定后，它会结合你已经说过的话，追问最影响决定的问题。只选字母不加分。理解达到 60/100 就停止追问，直接执行你已授权的任务。

<details>
<summary>Quick start in English</summary>

Run the clone command above in your project. Start a new Codex session and try this prompt.

> $research-swarm Investigate why requests take 300 ms longer. Read existing logs only. Stop after three rounds at most. Reply in English.

The demo command starts a local board with fictional data. It requires Node.js 18+ and makes no model calls. Open the printed URL. Press `Ctrl+C` to stop.

</details>
