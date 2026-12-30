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

Every component reads one event format, `AgentEvent` ([src/events.ts](src/events.ts)). Today a recorded replay produces the events. A live model run will produce the same ones, so the components never need to know which one they are showing.

The demo replay ([src/replays/coffee-restock.ts](src/replays/coffee-restock.ts)) is a restock agent for a fictional coffee shop. All names, numbers and prices are made up.

```
AgentEvent  ->  reduceRun  ->  RunState  ->  components
(a replay,      (pure, in       (what the     (only draw
 later live)     run-state.ts)   screen shows)  what they get)
```

## Choices worth explaining

- **State lives in one pure reducer.** The components have no event code, so every state is tested without a browser. Repeated events are dropped by `seq`, which a reconnecting stream needs.
- **Unfinished words are held back.** If "deliv" is drawn at the end of a line and grows into "delivery", the word jumps to the next line while someone reads it. `stableText` waits for the whole word. Chinese, Japanese and Korean text is not held back, because it can break after any character.
- **The caret hangs on the last letter.** Text arrives in lumps, but `useTyping` lets the letters out one by one, faster when more is waiting. The rest of the text is already laid out and only hidden, so nothing moves. The caret is part of the last visible letter, so it can never stand anywhere else.
- **Failed tries stay on the tool card.** After a retry works, the first failure still explains the wait.
- **The approval card never takes focus when it appears.** Someone typing could press Enter and approve an order by accident. After a decision, focus moves to the result so keyboard users keep their place.
- **The run is read out by one live region.** Reading every text chunk aloud would be unusable, so `RunAnnouncer` reads each message once, when it is complete.
- **Only the event source can expire a request.** The card shows the countdown and locks its buttons, but it does not decide.
- **A step that can't be undone asks for a press of about a second.** `confirm="hold"` on `ApprovalCard`. A short press does nothing, letting go takes it back in 200 ms, and it works with a finger, a mouse, Space and Enter. Holding is hard with a screen reader, so there a plain click is enough.
- **The run is a video you can drag.** The demo asks "what is the run after this many seconds?" and draws that, so it can be paused, dragged and jumped through. After a decision the bar is locked, because a sent order must not be undone by dragging.
- **The run and the shop read one list of moments.** `CUES` says when each thing happens. A test walks the whole run and checks that the screen in the shop and the tool card always agree.
- **The shop is rendered once and projected onto live 3D.** Blender renders a few finished pictures. In the browser each point of the model asks where it was in those pictures and takes its color from there, so nothing computes light. A depth map per picture tells which points were hidden, and a second picture without the loose things shows what is behind them ([projection.ts](src/demo/shop/projection.ts)).
- **Nothing is drawn when nothing moves,** and no pixel is drawn that the pictures don't have. If frames still get slow, the scene tries fewer pixels, and goes back to the sharp picture if that did not help.
- **The page scrolls by itself.** Nothing listens to the scroll, so it stays as smooth as the browser can make it. The shop is built in small pieces, so the page never stops for it, and it is not drawn while it is out of sight.
- **Loading is part of the story.** Until the files are here the shop is dark and a glass fills with coffee, as fast as they arrive. Then the lights go on and the run starts. The same glass is on the screen in the shop while the forecast loads, and it empties when that fails ([brew.ts](src/demo/shop/brew.ts)).
- **The shop is optional.** After eight seconds the agent starts without it. A still picture lies exactly where the scene draws its first frame. Without WebGL it stays, and everything works the same.
- **Styles are plain CSS with `--aui-*` variables.** People who use the kit do not have to use Tailwind, and the variables can be mapped to a Tailwind theme.

## Run locally

```bash
npm install
npm run dev
npm test
```
