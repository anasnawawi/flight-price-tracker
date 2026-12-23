import { buildGraph } from "./graph";

const MAX_LEGS = 3;

// Every airport reachable from `from` within MAX_LEGS legs, via the real route graph.
export function reachableFrom(from) {
  const graph = buildGraph();
  const seen = new Set([from]);
  const order = [];
  let frontier = [from];
  for (let depth = 0; depth < MAX_LEGS && frontier.length; depth++) {
    const next = [];
    for (const code of frontier) {
      for (const n of graph.get(code) || []) {
        if (seen.has(n)) continue;
        seen.add(n);
        order.push(n);
        next.push(n);
      }
    }
    frontier = next;
  }
  return order;
}

export function allOrigins() {
  return [...buildGraph().keys()].sort();
}
