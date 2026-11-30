# diagram

A local macOS app to keep and edit graphs. It runs a Bun server (Hono) on `127.0.0.1`, opens a React Flow editor in your browser, and stores everything in SQLite.

## Model

The app uses the labeled property graph model of ISO GQL (ISO/IEC 39075). In graph theory terms it supports a mixed pseudograph: directed and undirected edges, parallel edges between the same two nodes, loops, and cycles.

| Entity | Fields | Rules |
|---|---|---|
| Node | `id`, `name`, `description`, `type`, `intent`, `status`, `labels[]`, `properties{}` | The core entity. A node does not store its edges. All fields except the name are optional. |
| Edge | `id`, `source`, `target`, `directed`, `type`, `label`, `description`, `intent`, `status`, `properties{}` | Its own entity. Deleting a node deletes its edges. The editor shows the label, or the type name when the label is empty. |
| Graph | `id`, `name`, `description`, `libraryIds[]` + its nodes (with `parentId`) (with `x`, `y`) and edges | A named subgraph. Every node and edge is in a graph: you create them only in a graph (`POST /api/graphs/{id}/nodes` and `.../edges`), and when no graph holds one any more, it is deleted. The API can also put one node in many graphs, with a different position in each. A graph can include an edge only if it includes both nodes. The description says what the graph is for. It is required when you create a graph. |
| Library | `id`, `name`, `description`, `builtIn`, `nodeTypes[]` (`id`, `name`, `description`, `within[]`), `relationshipTypes[]` | A set of node and relationship types that a graph can use. See **Libraries** below. |
| Group | `id`, `graphId`, `name`, `description`, `color` | A named box in one graph that holds a set of its nodes, for example the parts that one file defines. Each node of a graph has a `groupId`, and a node is in at most one group of a graph. The same node can be in a different group in another graph. |
| Flow | `id`, `graphId`, `name`, `description`, `steps[]` (`nodeId`, `edgeId`) | One specific path through a graph, for example the main path of a feature or an edge case. A graph can have many flows. Each step after the first follows an edge of the graph from the node of the step before. A flow is part of the draft, so a publish saves it in the version. |
| Run | `id`, `graphId`, `version`, `flowId`, `label`, `status`, `note`, `properties{}`, `events[]` (`step`, `nodeId`, `at`, `note`), `startedAt`, `endedAt` | One instance of a flow on a published version. `status` is `running`, `completed`, `failed` or `cancelled`. The last event is the current step. Runs stay after the graph is deleted. |
| Version | `graphId`, `version`, `hash`, `publishedAt`, `view` | A published copy of a graph that does not change. `view` holds the graph, its nodes with positions, and its edges as they were at publish time. Versions stay after the graph is deleted. |

Property values are strings, numbers, booleans or `null`. Use `properties` for extensible metadata.

### Design vocabulary

The vocabulary is the set of node types, relationship types and lifecycle statuses that the editor and API clients (for example Claude) share. The types come from the libraries. The statuses (`proposed`, `planned`, `active`, `deprecated`, `retired`) are the same for every graph. `GET /api/vocabulary` returns all of them, and `GET /api/vocabulary?graphId=` returns the types that one graph can use.

- `type` and `status` hold a vocabulary id or `null`. The server rejects a type that is not in a library of the graph, for every route that writes nodes, edges or proposals. The editor uses the same API, so the same rules apply to it.
- `intent` says why the element exists. `description` says what it is.
- The vocabulary holds meaning only. The editor sets the look of each type and status in `client/styles.css`. A type without a style shows in the default look.

### Libraries

A library is a set of node types and relationship types for one kind of graph. A graph turns on libraries (`libraryIds`), and its nodes and edges can use only their types. The database starts with these libraries (`libraries.ts`):

| Library | Node types | Relationship types |
|---|---|---|
| General | the node without a type | the edge without a type |
| Systems | `service`, `module`, `database`, `external-system`, `user-interface`, `decision` | `calls`, `publishes-event`, `consumes-event`, `reads-from`, `writes-to`, `depends-on` |
| Claude Code | `session`, `memory-file`, `settings-file`, `skill`, `plugin`, `agent`, `slash-command`, `hook`, `mcp-server`, `output-style`; second tier: `concept` | `loads`, `invokes`, `provides`, `references`, `configures`, `connects-to` |
| Codebase | `domain`; second tier: `controller-layer`, `service-layer`, `repository-layer` | `http-request`, `in-process-call` |

- **General** is built in. Every graph has it, so every graph can be a basic graph. It cannot change.
- A new graph has General only, unless `libraryIds` names more. Graphs from before libraries got Systems.
- A **second-tier** type lists in `within` the first-tier types of its library that can hold it. Each node of that type is within one such node of the graph (`parentId` on the node in the graph). Give `parentId` when you add the node (`POST /api/graphs/{id}/nodes`), or change it with `PATCH /api/graphs/{id}/nodes/{nodeId}`. A first-tier node never has a parent.
- When a node leaves a graph, the nodes within it leave too. A published version keeps the parents. Proposals do not set parents yet.
- Each type id is unique across all libraries. `POST /api/libraries` adds a library; `PATCH /api/libraries/{id}` changes it, and `nodeTypes` and `relationshipTypes` each replace the whole list.
- When a type leaves a library, or a library leaves a graph, nodes and edges keep their types. The editor marks such a type as not in the libraries of the graph.

### Published versions

Apps that run a graph, for example a voice app that walks a decision tree, must run a published version, not the editable graph. Each run records `graphId` and `version`, so you can see later the exact graph that made each decision. A copy of the full graph is necessary because nodes are shared: an edit to a node for one graph also changes every other graph that holds it.

- **Publish** (at the top right of the canvas, or `POST /api/graphs/{id}/versions`) saves version `n + 1`. If nothing changed since the latest version, it returns that version. Positions do not count as a change.
- `GET /api/graphs/{id}/versions/{version}` returns one version. Use `latest` for the newest.
- `hash` is a SHA-256 of the graph content (name, description, nodes and edges, without positions and timestamps).

### Groups

A group puts a box around nodes that belong together, with a name and a description, for example all the rules that one CLAUDE.md file defines.

- `POST /api/graphs/{id}/groups` adds a group with a name, a description, a `color` and its `nodeIds`. The color is `blue`, `green`, `purple`, `orange`, `cyan` or `pink` (each has a light and a dark shade), or a hex color such as `#2563eb`. Without a color, a group takes the named colors in the order of the groups. `PATCH /api/graphs/{id}/groups/{groupId}` changes it, and `nodeIds` replaces all its nodes. `DELETE` removes the group; its nodes stay in the graph.
- `PATCH /api/graphs/{id}/nodes/{nodeId}` with `groupId` puts one node in a group, or takes it out with `null`. A node that moves to a group leaves its old group. `POST /api/graphs/{id}/nodes` also takes a `groupId`.
- `GET /api/graphs/{id}` returns the groups, and each node has its `groupId`. A published version keeps the groups. Groups are part of the content hash only when the graph has groups.
- **Auto layout** places the nodes of each group together, and the canvas draws the box around them, so the box follows its nodes when you drag them.
- Proposals and undo do not include groups yet.

### Flows

A graph that describes a feature shows everything that can happen. A flow picks one path through it, step by step.

- `POST /api/graphs/{id}/flows` adds a flow with a name, a description and its steps. Each step names a node. A step after the first also names the edge it follows from the node before (`edgeId`). Omit `edgeId` when exactly one edge connects the two nodes in that direction. An undirected edge goes both ways.
- `PATCH /api/graphs/{id}/flows/{flowId}` changes a flow, and `steps` replaces all the steps. `DELETE` removes it. `GET /api/graphs/{id}` also returns the flows.
- A flow keeps its steps when a node or an edge leaves the graph. The editor shows those steps in red.
- Flows are part of the content hash only when the graph has flows, so the hash of a graph without flows does not change.
- Proposals and undo do not include flows yet.

### Runs

A run is one instance of a flow: one pass through its steps, for example one call. An app that follows a flow records each run through the API.

1. `POST /api/graphs/{id}/runs` with `flowId` (and optional `version`, `label`, `properties`) starts a run at step 1. The run uses the latest published version by default, and the flow must be in that version.
2. `POST .../runs/{runId}/advance` (optional `note`) moves the run to the next step of its flow.
3. `POST .../runs/{runId}/finish` with `status` `completed`, `failed` or `cancelled` (and an optional `note`) ends it. A run can end at any step, and it does not change after that.
4. `GET /api/graphs/{id}/runs` lists the runs, newest first. Add `?flowId=` for the runs of one flow.

### Proposals

A proposal is a changed copy of a graph that you review before it changes the graph. Claude (or any API client) makes one; you compare it with a published version and then apply or discard it.

| Field | Use |
|---|---|
| `title`, `rationale`, `workItem` | What the change is, why, and the ticket, document or link it is for. |
| `content` | The full proposed graph: name, description, nodes with positions, and edges. |
| `baseVersion` | The latest published version when the proposal was saved. |
| `status` | `open`, `applied` or `discarded`. Only an open proposal can change. |

1. Read the graph with `GET /api/graphs/{id}`.
2. Send the full proposed graph to `POST /api/graphs/{id}/proposals`. Use existing ids to keep or change nodes and edges, and new keys (for example `review-step`) for new ones. Omitted fields keep the existing value. A node or edge that is not in the list leaves the graph.
3. Read the changes with `GET /api/graphs/{id}/proposals/{proposalId}/diff`. `against` is `latest` (the default), a version number, or `draft`.
4. In the app, open the proposal from **Proposals** in the panel of the graph, or at `/graphs/{id}/proposals/{proposalId}`. The page shows both graphs on one canvas in color, placed by auto layout each time (the draft keeps its own layout). Click a node or an edge to see its fields before and after in the panel. A warning shows when a changed node is also in other graphs, because the change applies there too.
5. **Apply and publish** makes the graph equal to the proposal and publishes a new version. **Apply to draft** changes only the editable graph. Apply replaces edits that are not published. Use `PUT` on the proposal to revise it.

Not supported: hyperedges (one edge with more than two nodes), nodes more than one level deep, and schemas that limit which labels can connect.

## Run

```bash
bun install
bun start
```

The app opens at http://127.0.0.1:4848.

| Variable | Default | Use |
|---|---|---|
| `PORT` | `4848` | Server port |
| `GRAPH_DB` | `~/Library/Application Support/diagram/graphs.sqlite` | Database file |
| `OPEN_BROWSER` | on | Set `0` to not open the browser |

`bun run build` makes one binary, `dist/diagram`, that holds the server and the UI.

## Use

- **Walkthrough graph** (`/graphs/walkthrough`): a realistic example that uses every node type, relationship type and status. It has two flows: the main path ("Small claim is paid at once") and an edge case ("Large claim needs an adjuster"). Each flow has two example runs on version 1: one completed, and one that is still running or failed. The server makes it and publishes version 1 at start when the database does not have it, so it comes back after a delete. The data is in `walkthrough.ts`.
- **Libraries** (`/libraries`, in the top bar): the table of libraries. Click **+** to add one. A library page (`/libraries/{id}`) edits its name, description, node types and relationship types. Set a node type to **Second tier, within…** and pick the first-tier types that can hold it. **Save** saves all changes at once. The page also lists the graphs that use the library.
- In a graph, with nothing selected, the **Libraries** section of the panel turns libraries on and off. The bar on the left of the canvas has one button for each library that is on, and the node without a type. Click a library to open its node types beside the bar; drag one onto the canvas, or click it. Click the library again, or press Escape, to close it. A second-tier type has a dashed border: drop it onto a node that can hold it, or select such a node and click the button. A node that holds other nodes is a box around them, with its type and name at the top. Drag the box to move it with its nodes. The **Within** list in the inspector moves a node to another holder.
- **Guide** (`/guide`, in the top bar next to **Graphs** and **API**) explains the parts of a graph: node types, edges, statuses, intent, the kinds of graph you can make, versions and proposals. It shows the current vocabulary in the same look as the canvas.
- The first page is a table of graphs. Search it, and click a column name to sort it. The table shows the latest version, a **draft** mark when the draft has changes that are not published, and the number of open proposals. Click **+** to add a graph with a name and a description of its purpose. Click **…** at the end of a row for actions on that graph. **Delete** deletes the graph after you confirm.
- Click a graph to open its draft (`/graphs/{id}`). A floating group at the top left of the canvas shows **←** (back to the list of graphs), the graph name (click it to rename the graph) and **⋮**, a menu with **Delete graph**. The draft is always editable, and each change saves at once. The status next to **Publish** at the top right of the canvas says **Saving…** while a change is on its way, and then if the draft has changes since the latest version. Edit the graph purpose in the panel, add nodes from the bar on the left of the canvas (one button for each node type in the vocabulary, and one for a node without a type: drag it onto the canvas, or click it to add the node in the middle of the view), and click **Publish** to save a version. The app shows only the nodes of the open graph.
- **Undo and redo:** the editor keeps a history of the changes you make to the draft in this session (until you reload or leave the page). Press ⌘Z or Ctrl+Z to undo and ⇧⌘Z, Ctrl+Shift+Z or Ctrl+Y to redo, or use the undo and redo buttons under the node types on the left of the canvas. In a text field, these keys undo your typing instead. With nothing selected, the **History** section in the panel lists the changes; click one to go back to the state just after it. An undo puts back the whole draft state, positions and edge routes included (`PUT /api/graphs/{id}/draft`), so it also undoes changes that others made to this graph in the meantime. A deleted node or edge comes back with the same id. Applying a proposal clears the history.
- **Groups:** with nothing selected, the **Groups** section of the panel lists the groups. Click **+** next to **Groups** to add one. Pick a group for a node in the **Group** list of its inspector, or **New group…** to make one with that node. Click the name of a group on the canvas, or in the list, to edit its name, description and color, see its nodes, or delete it. **Auto** gives the group the next color in order, and the last swatch opens the system color picker for any color.
- **Flows:** with nothing selected, the **Flows** section of the panel lists the flows of the graph. Click **+** next to **Flows**, type a name and click **Add** to make a flow. While a flow is open, a click on a node adds it as the next step, and a click on an edge follows that edge. The canvas shows the path with step numbers and dims the rest. Click **×** on a step to remove it and the steps after it, and **Done** to close the flow. A flow in a published version is read-only. An open flow also lists its **runs**. **Start a run** starts one on the latest version, to step through the flow by hand. Click a run to show it on its version: the current step has a ring, and the steps it did not reach yet are faded. **Next step**, **Complete**, **Fail** and **Cancel run** move it on or end it.
- With nothing selected, the panel shows the graph purpose at the top (click to edit it), then the sections **Flows**, **Proposals**, **Versions** and **History**. Click a section name to open or close it; the browser keeps that state. Hold the pointer on a section name to read what it is for. Pick a version in the **Versions** section to look at it. A version is read-only; **Back to the draft** returns to the draft. Old links to `/graphs/{id}/edit` open the draft.
- **Move around the canvas:** on a trackpad, pinch to zoom and swipe with two fingers to move the view. With a mouse, the wheel moves the view, and ⌘ or Ctrl with the wheel zooms. A drag on an empty part of the canvas also moves it.
- Each node has a dot on each side. Drag from any dot on one node to any dot on another node to add an edge. The node where the drag starts is the source. Drag to another dot on the same node to add a loop.
- Select a node or an edge to edit it in the inspector. Set its type, status, description and intent there. **Delete node** or **Delete edge** removes it from this graph. It stays in other graphs that hold it.
- Press Delete or Backspace to remove the selection from the graph.
- **Auto layout** (at the bottom right of the canvas, or `POST /api/graphs/{id}/auto-layout` and the MCP tool `auto_layout`) places all nodes with ELK (the layered algorithm of `elkjs`, which runs in the page). ELK keeps edge crossings few and routes each edge around the nodes with right-angle bends. The positions and the edge routes are saved for each graph (`PUT /api/graphs/{id}/layout`). When you drag a node, the routes of its edges are removed, and those edges show as direct lines until the next **Auto layout**. New nodes without a position are placed below the others.
- The walkthrough graph starts with the layout in `walkthrough-layout.json`. Run `bun walkthrough-layout.ts` to make that file again after a change to `walkthrough.ts` or to the layout options in `layout.ts`.
- **Horizontal** and **Vertical** (at the bottom right of the canvas) set the layout direction of the graph and place all nodes again in that direction. Each graph keeps its direction, and **Auto layout** uses it. The direction is not a change to publish (`direction` on `PATCH /api/graphs/{id}`).

## API

The API docs are generated from the code. With the app running, open:

- http://127.0.0.1:4848/docs for the interactive reference (Scalar)
- http://127.0.0.1:4848/openapi.json for the OpenAPI 3.1 spec

Each route in `api.ts` is defined with the Zod schemas in `schemas.ts`. The same schemas validate requests, give the TypeScript types, generate the spec, and type the browser client (`hono/client`), so the docs cannot drift from the code. The docs page loads the Scalar viewer from a CDN, so it needs an internet connection.

## MCP server

Diagram serves an MCP server for Claude at http://127.0.0.1:4848/mcp (Streamable HTTP, JSON responses, `mcp.ts`). Its instructions tell Claude what Diagram is, and its tools read and edit graphs, libraries, flows and proposals.

- Each tool is one API route, listed in `ROUTES` in `mcp.ts`. The tool calls the route in the same process, so the route validates the input and gives the errors. The input schema of each tool comes from the OpenAPI spec of its route, and the `id` in a path gets the name of what it is (`graphId`, `nodeId`, `edgeId` or `libraryId`).
- Routes that delete a graph or a library, or that apply or discard a proposal, are not tools. The user does those in the app.
- The server refuses a request with an `Origin` that is not `localhost` or `127.0.0.1`, and a request that is not JSON, so a web page cannot call the tools.
- Add it to Claude Code for every project with `claude mcp add --scope user --transport http Diagram http://127.0.0.1:4848/mcp`. The tools are then `mcp__Diagram__<tool>`. Diagram must run for the tools to work.

## Check

```bash
bun test
bun run typecheck
```
