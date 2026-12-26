"""Pure algorithm/probability primitives; does not replace Store v1.2.

Deterministic routines are exact under their documented input conditions.
Randomized routines accept an injected RNG for reproducibility.
"""
from __future__ import annotations
import math
import random
from fractions import Fraction
from typing import Callable, Iterable, Mapping, Sequence, TypeVar

T = TypeVar("T")


def binary_search(a: Sequence[T], x: T) -> int:
    lo, hi = 0, len(a)
    while lo < hi:
        mid = lo + (hi - lo) // 2
        if a[mid] < x: lo = mid + 1
        else: hi = mid
    return lo if lo < len(a) and a[lo] == x else -1


def interpolation_search(a: Sequence[float], x: float) -> int:
    lo, hi = 0, len(a) - 1
    while lo <= hi and a and a[lo] <= x <= a[hi]:
        if a[lo] == a[hi]: return lo if a[lo] == x else -1
        p = lo + int((x-a[lo]) * (hi-lo) / (a[hi]-a[lo]))
        p = max(lo, min(hi, p))
        if a[p] == x:
            while p > lo and a[p-1] == x: p -= 1
            return p
        if a[p] < x: lo = p + 1
        else: hi = p - 1
    return -1


def jump_search(a: Sequence[T], x: T) -> int:
    n = len(a)
    if not n: return -1
    step, start = max(1, math.isqrt(n)), 0
    end = step
    while start < n and a[min(end, n)-1] < x:
        start, end = end, end + step
    for i in range(start, min(end, n)):
        if a[i] == x: return i
        if a[i] > x: break
    return -1


def exponential_search(a: Sequence[T], x: T) -> int:
    if not a: return -1
    if a[0] == x: return 0
    bound = 1
    while bound < len(a) and a[bound] < x: bound *= 2
    lo, hi = bound // 2, min(bound + 1, len(a))
    i = binary_search(a[lo:hi], x)
    return lo + i if i >= 0 else -1


def ternary_search_min(f: Callable[[float], float], left: float, right: float,
                       iterations: int = 100) -> float:
    if not math.isfinite(left+right) or left > right or iterations < 1:
        raise ValueError("invalid interval/iterations")
    for _ in range(iterations):
        third = (right-left)/3
        m1, m2 = left+third, right-third
        if f(m1) <= f(m2): right = m2
        else: left = m1
    return (left+right)/2


def prefix_function(s: str) -> list[int]:
    pi, j = [0]*len(s), 0
    for i in range(1, len(s)):
        while j and s[i] != s[j]: j = pi[j-1]
        if s[i] == s[j]: j += 1
        pi[i] = j
    return pi


def kmp_search(text: str, pattern: str) -> list[int]:
    if not pattern: return list(range(len(text)+1))
    pi, out, j = prefix_function(pattern), [], 0
    for i, ch in enumerate(text):
        while j and ch != pattern[j]: j = pi[j-1]
        if ch == pattern[j]: j += 1
        if j == len(pattern):
            out.append(i-j+1); j = pi[j-1]
    return out


def z_function(s: str) -> list[int]:
    z, left, right = [0]*len(s), 0, 0
    for i in range(1, len(s)):
        if i <= right: z[i] = min(right-i+1, z[i-left])
        while i+z[i] < len(s) and s[z[i]] == s[i+z[i]]: z[i] += 1
        if i+z[i]-1 > right: left, right = i, i+z[i]-1
    if s: z[0] = len(s)
    return z


def rabin_karp_search(text: str, pattern: str, base: int = 257,
                      modulus: int = 1_000_000_007) -> list[int]:
    if base < 2 or modulus < 2: raise ValueError("invalid hash parameters")
    n, m = len(text), len(pattern)
    if not m: return list(range(n+1))
    if m > n: return []
    power, ph, wh = pow(base, m-1, modulus), 0, 0
    for i in range(m):
        ph = (ph*base+ord(pattern[i])) % modulus
        wh = (wh*base+ord(text[i])) % modulus
    out = []
    for start in range(n-m+1):
        if ph == wh and text[start:start+m] == pattern: out.append(start)
        if start < n-m:
            wh = ((wh-ord(text[start])*power)*base+ord(text[start+m])) % modulus
    return out


def row_major_offset(indices: Sequence[int], dimensions: Sequence[int]) -> int:
    if not indices or len(indices) != len(dimensions): raise ValueError("dimension mismatch")
    offset = 0
    for i, size in zip(indices, dimensions):
        if size <= 0 or i < 0 or i >= size: raise IndexError("index out of bounds")
        offset = offset*size+i
    return offset


def jaccard_similarity(a: Iterable[T], b: Iterable[T]) -> float:
    left, right = set(a), set(b)
    union = left | right
    return len(left & right)/len(union) if union else 1.0


def cosine_similarity(a: Mapping[T, float], b: Mapping[T, float]) -> float:
    keys = a.keys() | b.keys()
    dot = math.fsum(float(a.get(k, 0))*float(b.get(k, 0)) for k in keys)
    na = math.sqrt(math.fsum(float(v)**2 for v in a.values()))
    nb = math.sqrt(math.fsum(float(v)**2 for v in b.values()))
    return dot/(na*nb) if na and nb else 0.0


def stable_softmax(scores: Sequence[float]) -> list[float]:
    if not scores: return []
    values = [float(x) for x in scores]
    if not all(math.isfinite(x) for x in values): raise ValueError("scores must be finite")
    peak = max(values)
    exps = [math.exp(x-peak) for x in values]
    total = math.fsum(exps)
    return [x/total for x in exps]


def allocate_integer_budget(scores: Sequence[float], total: int,
                            minimum_each: int = 0) -> list[int]:
    """Largest-remainder allocation; conserves total exactly."""
    if total < 0 or minimum_each < 0 or minimum_each*len(scores) > total:
        raise ValueError("infeasible budget")
    if not scores:
        if total: raise ValueError("no candidates")
        return []
    probs = stable_softmax(scores)
    remaining = total-minimum_each*len(scores)
    quotas = [p*remaining for p in probs]
    floors = [math.floor(q) for q in quotas]
    out = [minimum_each+x for x in floors]
    residue = total-sum(out)
    order = sorted(range(len(scores)), key=lambda i: (-(quotas[i]-floors[i]), i))
    for i in order[:residue]: out[i] += 1
    return out


def shannon_entropy(p: Sequence[float], base: float = 2.0) -> float:
    if base <= 0 or base == 1 or any(x < 0 or not math.isfinite(x) for x in p):
        raise ValueError("invalid entropy parameters")
    total = math.fsum(p)
    if not p or total <= 0: return 0.0
    if not math.isclose(total, 1.0, rel_tol=1e-9, abs_tol=1e-9):
        raise ValueError("probabilities must sum to one")
    return -math.fsum(x*math.log(x, base) for x in p if x)


def binomial_probability(n: int, k: int, p: Fraction | int | float) -> Fraction:
    p = p if isinstance(p, Fraction) else Fraction(str(p))
    if n < 0 or k < 0 or k > n or p < 0 or p > 1: raise ValueError("invalid parameters")
    return Fraction(math.comb(n, k))*p**k*(1-p)**(n-k)


def bayes_probability(prior: Fraction, likelihood: Fraction,
                      evidence: Fraction) -> Fraction:
    if not 0 <= prior <= 1 or not 0 <= likelihood <= 1 or not 0 < evidence <= 1:
        raise ValueError("probabilities out of range")
    return prior*likelihood/evidence


def bloom_filter_parameters(n: int, false_positive_rate: float) -> tuple[int, int]:
    if n <= 0 or not 0 < false_positive_rate < 1: raise ValueError("invalid Bloom parameters")
    m = math.ceil(-n*math.log(false_positive_rate)/(math.log(2)**2))
    return m, max(1, round(m/n*math.log(2)))


def bloom_false_positive_rate(n: int, bit_count: int, hash_count: int) -> float:
    if n < 0 or bit_count <= 0 or hash_count <= 0: raise ValueError("invalid Bloom parameters")
    return (1-math.exp(-hash_count*n/bit_count))**hash_count


def birthday_collision_probability(items: int, domain_size: int) -> float:
    if items < 0 or domain_size <= 0: raise ValueError("invalid birthday parameters")
    if items > domain_size: return 1.0
    log_none = math.fsum(math.log1p(-i/domain_size) for i in range(items))
    return -math.expm1(log_none)


def little_law(arrival_rate: float, mean_time: float) -> float:
    if arrival_rate < 0 or mean_time < 0 or not math.isfinite(arrival_rate*mean_time):
        raise ValueError("rates and times must be finite and non-negative")
    return arrival_rate*mean_time


def reservoir_sample(items: Iterable[T], size: int,
                     rng: random.Random | None = None) -> list[T]:
    if size < 0: raise ValueError("size must be non-negative")
    generator, result = rng or random.Random(), []
    for i, item in enumerate(items):
        if i < size: result.append(item)
        elif size:
            j = generator.randrange(i+1)
            if j < size: result[j] = item
    return result


def fisher_yates(items: Sequence[T], rng: random.Random | None = None) -> list[T]:
    generator, result = rng or random.Random(), list(items)
    for i in range(len(result)-1, 0, -1):
        j = generator.randrange(i+1)
        result[i], result[j] = result[j], result[i]
    return result


def ucb1(mean_reward: float, total_trials: int, arm_trials: int) -> float:
    if total_trials < 1 or arm_trials < 1 or arm_trials > total_trials:
        raise ValueError("invalid UCB1 counts")
    if not 0 <= mean_reward <= 1: raise ValueError("reward mean must be in [0,1]")
    return mean_reward+math.sqrt(2*math.log(total_trials)/arm_trials)
