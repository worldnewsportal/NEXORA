# Navigation & AI (Phase 7)

Status: implemented `NavigationGrid` + `StateMachine`/sentry brain + script integration; unit-tested (path around obstacle, no corner cutting, unreachable, nearest walkable, FSM transitions, sentry script patrol/chase/capture). **Not tested at scale or on device.**

## `NavigationGrid` (`src/engine/navigation/navGrid.ts`)

- Uniform grid `cols × rows` with `cellSize`, origin offset, optional 4-neighbour mode; blocked cells array.
- A* with octile/Manhattan heuristic, binary min-heap, closed set, gScore Float64Array.
- Diagonal moves forbidden when either orthogonal neighbour is blocked (no corner cutting).
- `nearestWalkable(wx, wz, maxRadius=6)` ring search (BFS radius).
- `findPath(start, goal)` returns world-space waypoints including goal cell centre, `expanded` count, `reached`; empty when unreachable. Collinear interior points are simplified away; no line-of-sight string pulling beyond that.
- Coordinate helpers `worldToCell`, `cellToWorld`; `isBlocked` treats out-of-bounds as blocked. Constructor validates positive integer dimensions.
- `GridOptions` also lists `diagonals`; note the type includes `originX/originZ` too.
- Complexity: O(N log N) per query on grid cells (16×16 demo ≈ 256 cells); suitable for small tile worlds; no navmesh/runtime baking claimed. PlaySession rebuilds grid without dynamic obstacle blocking.

## FSM (`src/engine/ai/behavior.ts`)

- `StateMachine<TState, TContext>(initial, states{enter/update/exit}, transitions?)`: `transition(to, ctx)` validates target exists and (if transitions for current state are provided) is allowed; calls exit/enter; self transitions no-op true. `update(ctx, dt)` increments elapsed time in state then calls current `update`; if it returns a different state, transitions. History trail capped 32. `start(ctx)` calls initial enter.
- Note `canTransition` returns true when no restriction table exists for the current state.
- `createSentryBrain(config = DEFAULT_SENTRY_CONFIG {detectionRadius:5.5, loseRadius:8.5, waypointTolerance:0.45, speedPatrol:2.0, speedChase:3.4})`:
  - `patrol`: player within detection → chase; reaching waypoint tolerance advances `nextWaypointIndex` modulo waypoint count and clears path.
  - `chase`: player farther than lose radius → search; enter clears path/timer.
  - `search`: player within detection → chase; reaching `lastSeen` within tolerance → patrol.
  - speed getter: chase 3.4; patrol 2.0; search 2.4.
  - `reset(ctx)` clears path/lastSeen/pathIndex and returns to patrol.
  - transitions restricted to patrol→chase, chase→search, search→chase|patrol.
- `lastSeen` capture is done by the runtime script on the chase→search transition (see `createSentryScript`).

## Limitations
No behaviour trees, utility AI, crowd steering, avoidance, off-mesh links, dynamic obstacles, multiple agents optimization (each sentry script would run its own A* queries), or EQS. This is deliberately simple/demo-grade AI.
