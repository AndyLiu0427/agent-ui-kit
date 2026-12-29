import { Gallery } from "./demo/Gallery";
import { ShopRun } from "./demo/ShopRun";
import "./demo/demo.css";

const REPO = "https://github.com/AndyLiu0427/agent-ui-kit";

export default function App() {
  return (
    <>
      <main>
        <ShopRun repo={REPO} />
        <Gallery />
      </main>
      <footer>
        <p>A recorded run in a made-up shop. No order is ever sent.</p>
        <a className="aui-button" href={REPO}>Source</a>
      </footer>
    </>
  );
}
