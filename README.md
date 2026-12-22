# agent-ui-kit

UI components for AI agents: the parts of an interface that let people see what an agent is doing and decide at the steps that matter.

Work in progress. Planned components:

| Component | What it shows |
| --- | --- |
| StreamingMessage | Text as it streams in, with Stop, without layout shift |
| ToolCallCard | Which tool the agent called, with what input, how long it took, what came back |
| ApprovalCard | An irreversible step paused for a person to approve or reject |
| DiffView | What the agent is about to change, before and after |
| RunTimeline | Every step of a run, replayable, with failures and retries |

## How it works

Every component reads one event format, `AgentEvent` ([src/events.ts](src/events.ts)). A recorded replay and a live model run produce the same events, so the components never know which one they are showing.

The demo replay ([src/replays/coffee-restock.ts](src/replays/coffee-restock.ts)) is a restock agent for a fictional coffee shop. All names, numbers and prices are made up.

## Run locally

```bash
npm install
npm run dev
```
