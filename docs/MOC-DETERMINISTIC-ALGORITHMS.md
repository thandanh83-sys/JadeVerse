# Deterministic Algorithm Utilities for Mộc

**Status:** implemented as isolated utilities; Store v1.2 ranking remains frozen.

This module provides dependency-free, deterministic algorithms with explicit input contracts. It does not silently replace SQLite/FTS5, the current BM25-MML scorer, DataHub, or verified graph traversal.

| Utility | Contract | Complexity |
|---|---|---:|
| Binary search | Sorted ascending sequence | O(log n) |
| Interpolation search | Sorted numeric sequence; uniform distributions improve average behavior | Average O(log log n), worst O(n) |
| Jump search | Sorted ascending sequence | O(√n) |
| Sparse Table | Static idempotent min/max queries, inclusive range | O(n log n) build, O(1) query |
| De Bruijn bit scan | Unsigned 32-bit integer; zero returns no index | O(1) word operations |
| SWAR popcount | Unsigned 32-bit integer | O(1) word operations |
| Fenwick tree | Numeric values; zero-based updates and half-open sums | O(log n) update/query |
| Z algorithm / KMP prefix | String matching primitives | O(n) |
| Row-major offset | Zero-based coordinates with bounds validation | O(rank) |
| Exact binomial | Decimal probability interpreted as an exact rational | Big-integer arithmetic |

## Deliberate boundaries

- Python integers are arbitrary precision; De Bruijn and SWAR explicitly reject values outside the unsigned 32-bit domain. Fixed-word complexity applies only to that bounded domain.
- Interpolation search is not guaranteed O(log log n) for arbitrary distributions.
- Sparse Table supports min/max only; these operations are idempotent, which is required for overlapping-block O(1) queries.
- Exact binomial arithmetic returns a Fraction; it avoids floating-point rounding, but integer bit complexity grows with n.
- Minimal Perfect Hashing and Van Emde Boas trees are not claimed as implemented by this module. They require separate static-key construction and universe-size/memory trade-off decisions.
- Bloom Filter, HyperLogLog, Count-Min Sketch, MinHash, MCMC, UCB1 and simulated annealing remain probabilistic/approximate or stochastic utilities; they are not substitutes for exact identity, rights checks, or evidence validation.
- These helpers are not enabled in the retrieval hot path without a separate benchmark and acceptance test.

## Validation

The deterministic algorithm test suite checks boundary cases, exact outputs, and equivalence against Python's integer reference operations. Performance claims are asymptotic contracts, not measured latency claims.
