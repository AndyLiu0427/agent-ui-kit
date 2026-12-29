# agent-ui-kit

UI components for AI agents: the parts of an interface that let people see what an agent is doing and decide at the steps that matter.

Work in progress. Three of five components are on the demo page.

| Component | What it shows | Status |
| --- | --- | --- |
| StreamingMessage | Text as it streams in, with Stop, without layout shift | Ready to try |
| ToolCallCard | Which tool the agent called, with what input, how long it took, what came back | Ready to try |
| ApprovalCard | An irreversible step paused for a person to approve or reject | Ready to try |
| DiffView | What the agent is about to change, before and after | Next |
| RunTimeline | Every step of a run, replayable, with failures and retries | Next |

## How it works

Every component reads one event format, `AgentEvent` ([src/events.ts](src/events.ts)). A recorded replay and a live model run produce the same events, so the components never know which one they are showing.

The demo replay ([src/replays/coffee-restock.ts](src/replays/coffee-restock.ts)) is a restock agent for a fictional coffee shop. All names, numbers and prices are made up.

```
AgentEvent  ->  reduceRun  ->  RunState  ->  components
(replay or      (pure, in       (what the     (only draw
 live model)     run-state.ts)   screen shows)  what they get)
```

## Choices worth explaining

- **State lives in one pure reducer.** The components have no event code, so every state is tested without a browser. Repeated events are dropped by `seq`, which a reconnecting stream needs.
- **Unfinished words are held back.** If "deliv" is drawn at the end of a line and grows into "delivery", the word jumps to the next line while someone reads it. `stableText` waits for the whole word. Chinese, Japanese and Korean text is not held back, because it can break after any character.
- **Failed tries stay on the tool card.** After a retry works, the first failure still explains the wait.
- **The approval card never takes focus when it appears.** Someone typing could press Enter and approve an order by accident. After a decision, focus moves to the result so keyboard users keep their place.
- **The run is read out by one live region.** Reading every text chunk aloud would be unusable, so `RunAnnouncer` reads each message once, when it is complete.
- **Only the event source can expire a request.** The card shows the countdown and locks its buttons, but it does not decide.
- **Styles are plain CSS with `--aui-*` variables.** People who use the kit do not have to use Tailwind, and the variables can be mapped to a Tailwind theme.

## Run locally

```bash
npm install
npm run dev
npm test
```
