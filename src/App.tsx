import { Gallery } from "./demo/Gallery";
import { RunPanel } from "./demo/RunPanel";
import { StockShelf } from "./demo/StockShelf";
import { coffeeRestock } from "./replays/coffee-restock";
import { useReplay } from "./use-replay";
import "./demo/demo.css";

const REPO = "https://github.com/AndyLiu0427/agent-ui-kit";

export default function App() {
  const { run, phase, expiresAt, play, stop, decide } = useReplay(coffeeRestock);

  return (
    <>
      <main>
        <section className="hero">
          <div className="wrap">
            <div className="hero-words">
              <h1>Show what your agent is doing. Ask before it acts.</h1>
              <p>React components for the parts of an AI agent that people need to see: its replies, its tool calls, and the moment it needs a yes.</p>
              <div className="hero-actions">
                <button type="button" className="aui-button" data-variant="primary" onClick={play}>
                  {phase === "idle" ? "Watch a run" : "Start the run again"}
                </button>
                <a className="aui-button" href={REPO}>View on GitHub</a>
              </div>
            </div>
            <RunPanel run={run} phase={phase} expiresAt={expiresAt} onPlay={play} onStop={stop} onDecide={decide} />
            <StockShelf run={run} />
          </div>
        </section>

        <section className="states">
          <div className="wrap">
            <h2>Every state, not only the good one</h2>
            <p className="lead">Pick a state to see it. The buttons inside each component work too.</p>
            <Gallery />
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <p>Alley Coffee and Riverside Supply are made up, and so is every number here. The run is a recorded list of events, so no order is ever sent.</p>
          <a href={REPO}>Source on GitHub</a>
        </div>
      </footer>
    </>
  );
}
