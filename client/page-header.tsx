import type { ReactNode } from "react";
import { AppNav } from "./app-nav.tsx";
import { Link, type Route } from "./router.tsx";

// The bar at the top of every page except the canvas of a graph: the app name, the places of the app, and the actions of
// the page at the right.
export const PageHeader = ({ current, children }: { current: "list" | "libraries" | "guide"; children?: ReactNode }) => (
  <header className="toolbar">
    <h1>Diagram</h1>
    <AppNav current={current} />
    <span className="spacer" />
    {children}
  </header>
);

// The title of a page inside one place of the app: a link back up to that place, the name of the item, and its actions.
export const PageTitle = ({ up, upName, title, children }: { up: Route; upName: string; title: ReactNode; children?: ReactNode }) => (
  <div className="page-title">
    <Link className="page-title-up" to={up} title={`Back to ${upName}`}>
      ← {upName}
    </Link>
    <span className="page-title-sep">/</span>
    <h2 className="page-title-name">{title}</h2>
    <span className="spacer" />
    {children}
  </div>
);
