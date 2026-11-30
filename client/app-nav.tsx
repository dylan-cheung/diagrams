import { Link } from "./router.tsx";

// The app's top-level places. Graphs, Libraries and Guide are pages of this app. API opens the generated API docs in a new tab.
export const AppNav = ({ current }: { current: "list" | "libraries" | "guide" }) => (
  <nav className="app-nav" aria-label="App">
    <Link to={{ page: "list" }} data-label="Graphs" aria-current={current === "list" ? "page" : undefined}>
      Graphs
    </Link>
    <Link to={{ page: "libraries" }} data-label="Libraries" aria-current={current === "libraries" ? "page" : undefined}>
      Libraries
    </Link>
    <Link to={{ page: "guide" }} data-label="Guide" aria-current={current === "guide" ? "page" : undefined}>
      Guide
    </Link>
    <a href="/docs" target="_blank" rel="noreferrer" data-label="API ↗">
      API ↗
    </a>
  </nav>
);
