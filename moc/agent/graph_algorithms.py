"""Bounded, deterministic graph algorithms for Mộc's typed knowledge relations."""
from __future__ import annotations

from collections import defaultdict, deque
from typing import Iterable, Mapping, Sequence


Edge = tuple[str, str]


def adjacency_from_edges(edges: Iterable[Edge], *, directed: bool = True) -> dict[str, tuple[str, ...]]:
    graph: dict[str, set[str]] = defaultdict(set)
    for source, target in edges:
        source, target = str(source), str(target)
        graph[source].add(target)
        graph.setdefault(target, set())
        if not directed:
            graph[target].add(source)
    return {node: tuple(sorted(neighbors)) for node, neighbors in graph.items()}


def breadth_first_distances(
    graph: Mapping[str, Sequence[str]], start: str, *, max_depth: int = 3
) -> dict[str, int]:
    if max_depth < 0:
        raise ValueError("max_depth must be non-negative")
    distances = {start: 0}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        depth = distances[node]
        if depth >= max_depth:
            continue
        for neighbor in sorted(graph.get(node, ())):
            if neighbor not in distances:
                distances[neighbor] = depth + 1
                queue.append(neighbor)
    return distances


def shortest_path(
    graph: Mapping[str, Sequence[str]], start: str, target: str, *, max_depth: int = 6
) -> tuple[str, ...] | None:
    if max_depth < 0:
        raise ValueError("max_depth must be non-negative")
    if start == target:
        return (start,)
    queue = deque([(start, (start,))])
    visited = {start}
    while queue:
        node, path = queue.popleft()
        if len(path)-1 >= max_depth:
            continue
        for neighbor in sorted(graph.get(node, ())):
            if neighbor == target:
                return path + (neighbor,)
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append((neighbor, path + (neighbor,)))
    return None


def connected_components(graph: Mapping[str, Sequence[str]]) -> tuple[tuple[str, ...], ...]:
    undirected: dict[str, set[str]] = defaultdict(set)
    for source, neighbors in graph.items():
        undirected[source]
        for target in neighbors:
            undirected[source].add(target)
            undirected[target].add(source)
    unseen = set(undirected)
    components = []
    while unseen:
        root = min(unseen)
        queue = deque([root])
        unseen.remove(root)
        component = []
        while queue:
            node = queue.popleft()
            component.append(node)
            for neighbor in sorted(undirected[node]):
                if neighbor in unseen:
                    unseen.remove(neighbor)
                    queue.append(neighbor)
        components.append(tuple(sorted(component)))
    return tuple(sorted(components))


def pagerank(
    graph: Mapping[str, Sequence[str]], *, damping: float = 0.85,
    iterations: int = 50, tolerance: float = 1e-10
) -> dict[str, float]:
    """Deterministic PageRank; centrality is not evidence validity or truth."""
    import math
    d, tol = float(damping), float(tolerance)
    if not math.isfinite(d) or not 0 <= d < 1:
        raise ValueError("damping must be finite and in [0, 1)")
    if isinstance(iterations, bool) or not isinstance(iterations, int) or iterations <= 0:
        raise ValueError("iterations must be a positive integer")
    if not math.isfinite(tol) or tol <= 0:
        raise ValueError("tolerance must be finite and positive")
    nodes = sorted(set(graph) | {v for values in graph.values() for v in values})
    if not nodes:
        return {}
    n = len(nodes)
    scores = {node: 1/n for node in nodes}
    outgoing = {node: tuple(sorted(set(graph.get(node, ())))) for node in nodes}
    incoming: dict[str, list[str]] = {node: [] for node in nodes}
    for source, targets in outgoing.items():
        for target in targets:
            incoming[target].append(source)
    for _ in range(iterations):
        dangling = sum(scores[node] for node in nodes if not outgoing[node])
        updated = {
            node: (1-d)/n + d*dangling/n
            + d*sum(scores[src]/len(outgoing[src]) for src in incoming[node])
            for node in nodes
        }
        delta = sum(abs(updated[node]-scores[node]) for node in nodes)
        scores = updated
        if delta < tol:
            break
    total = sum(scores.values())
    return {node: scores[node]/total for node in nodes}
