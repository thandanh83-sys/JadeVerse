"""Deterministic, dependency-free algorithms used by Mộc's bounded utilities.

These helpers are not part of Store v1.2's frozen ranking hot path. They are
explicit utilities with documented input domains and complexity guarantees.
"""
from __future__ import annotations

from fractions import Fraction
from math import isqrt
from typing import Iterable, Sequence, TypeVar

T = TypeVar("T")
_MASK32 = 0xFFFFFFFF
_DEBRUIJN32 = 0x077CB531
_DEBRUIJN_INDEX = (
    0, 1, 28, 2, 29, 14, 24, 3,
    30, 22, 20, 15, 25, 17, 4, 8,
    31, 27, 13, 23, 21, 19, 16, 7,
    26, 12, 18, 6, 11, 5, 10, 9,
)


def binary_search(values: Sequence[T], target: T) -> int:
    """Return any matching index in a sorted ascending sequence, else -1."""
    low, high = 0, len(values) - 1
    while low <= high:
        mid = low + (high - low) // 2
        value = values[mid]
        if value < target:
            low = mid + 1
        elif value > target:
            high = mid - 1
        else:
            return mid
    return -1


def interpolation_search(values: Sequence[int | float], target: int | float) -> int:
    """Interpolation search; average O(log log n) on uniform data, worst O(n)."""
    low, high = 0, len(values) - 1
    while low <= high and values[low] <= target <= values[high]:
        left, right = values[low], values[high]
        if left == right:
            return low if left == target else -1
        position = low + int((target - left) * (high - low) / (right - left))
        position = min(high, max(low, position))
        value = values[position]
        if value == target:
            return position
        if value < target:
            low = position + 1
        else:
            high = position - 1
    return -1


def jump_search(values: Sequence[T], target: T) -> int:
    """Search a sorted sequence in O(sqrt(n)) comparisons."""
    size = len(values)
    if not size:
        return -1
    step = max(1, isqrt(size))
    start, end = 0, step
    while start < size and values[min(end, size) - 1] < target:
        start, end = end, end + step
    for index in range(start, min(end, size)):
        if values[index] == target:
            return index
        if values[index] > target:
            break
    return -1


class SparseTable:
    """Static idempotent range min/max queries: O(n log n) build, O(1) query."""

    def __init__(self, values: Iterable[T], mode: str = "min") -> None:
        if mode not in {"min", "max"}:
            raise ValueError("mode must be 'min' or 'max'")
        self._combine = min if mode == "min" else max
        base = list(values)
        self._length = len(base)
        self._table: list[list[T]] = [base] if base else []
        width = 1
        while (1 << width) <= self._length:
            previous = self._table[width - 1]
            half = 1 << (width - 1)
            span = 1 << width
            row = [
                self._combine(previous[i], previous[i + half])
                for i in range(self._length - span + 1)
            ]
            self._table.append(row)
            width += 1

    def query(self, left: int, right: int) -> T:
        """Return min/max on the inclusive interval [left, right]."""
        if not self._length or left < 0 or right < left or right >= self._length:
            raise IndexError("query range must be a valid non-empty inclusive interval")
        width = (right - left + 1).bit_length() - 1
        span = 1 << width
        return self._combine(self._table[width][left], self._table[width][right - span + 1])


def lowest_set_bit_index_32(value: int) -> int | None:
    """Index of the least-significant set bit for an unsigned 32-bit integer."""
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= _MASK32:
        raise ValueError("value must be an unsigned 32-bit integer")
    if value == 0:
        return None
    isolated = value & -value
    return _DEBRUIJN_INDEX[((isolated * _DEBRUIJN32) & _MASK32) >> 27]


def popcount32(value: int) -> int:
    """SWAR population count for an unsigned 32-bit integer."""
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= _MASK32:
        raise ValueError("value must be an unsigned 32-bit integer")
    value -= (value >> 1) & 0x55555555
    value = (value & 0x33333333) + ((value >> 2) & 0x33333333)
    value = (value + (value >> 4)) & 0x0F0F0F0F
    return ((value * 0x01010101) & _MASK32) >> 24


class FenwickTree:
    """Fenwick tree with zero-based updates and half-open prefix/range sums."""

    def __init__(self, values: Iterable[int | float]) -> None:
        data = list(values)
        self._size = len(data)
        self._tree = [0] * (self._size + 1)
        for index, value in enumerate(data):
            self.add(index, value)

    def add(self, index: int, delta: int | float) -> None:
        if not 0 <= index < self._size:
            raise IndexError("Fenwick index out of range")
        cursor = index + 1
        while cursor <= self._size:
            self._tree[cursor] += delta
            cursor += cursor & -cursor

    def prefix_sum(self, end_exclusive: int) -> int | float:
        if not 0 <= end_exclusive <= self._size:
            raise IndexError("prefix endpoint out of range")
        total = 0
        cursor = end_exclusive
        while cursor:
            total += self._tree[cursor]
            cursor -= cursor & -cursor
        return total

    def range_sum(self, start: int, end_exclusive: int) -> int | float:
        if not 0 <= start <= end_exclusive <= self._size:
            raise IndexError("range must satisfy 0 <= start <= end <= size")
        return self.prefix_sum(end_exclusive) - self.prefix_sum(start)


def z_algorithm(text: str) -> list[int]:
    """Return the Z-array in O(n); Z[0] is defined as 0."""
    size = len(text)
    if not size:
        return []
    z = [0] * size
    left = right = 0
    for index in range(1, size):
        if index <= right:
            z[index] = min(right - index + 1, z[index - left])
        while index + z[index] < size and text[z[index]] == text[index + z[index]]:
            z[index] += 1
        if index + z[index] - 1 > right:
            left, right = index, index + z[index] - 1
    return z


def kmp_prefix_function(pattern: str) -> list[int]:
    """Return the KMP prefix/failure function in O(n)."""
    prefix = [0] * len(pattern)
    border = 0
    for index in range(1, len(pattern)):
        while border and pattern[index] != pattern[border]:
            border = prefix[border - 1]
        if pattern[index] == pattern[border]:
            border += 1
        prefix[index] = border
    return prefix


def row_major_offset(indices: Sequence[int], dimensions: Sequence[int]) -> int:
    """Compute a zero-based row-major offset after validating every index."""
    if not dimensions or len(indices) != len(dimensions):
        raise ValueError("indices and dimensions must have the same non-zero rank")
    offset = 0
    for index, dimension in zip(indices, dimensions):
        if isinstance(index, bool) or not isinstance(index, int) or not isinstance(dimension, int):
            raise TypeError("indices and dimensions must be integers")
        if dimension <= 0 or not 0 <= index < dimension:
            raise IndexError("array index is outside its dimension")
        offset = offset * dimension + index
    return offset


def exact_binomial_probability(n: int, k: int, p: str | int | float | Fraction) -> Fraction:
    """Exact rational P(X=k); decimal inputs are interpreted by their decimal text."""
    if isinstance(n, bool) or not isinstance(n, int) or not 0 <= n <= 10000:
        raise ValueError("n must be an integer from 0 to 10000")
    if isinstance(k, bool) or not isinstance(k, int) or not 0 <= k <= n:
        raise ValueError("k must satisfy 0 <= k <= n")
    probability = p if isinstance(p, Fraction) else Fraction(str(p))
    if not 0 <= probability <= 1:
        raise ValueError("p must be between 0 and 1")
    complement = 1 - probability
    coefficient = 1
    for step in range(1, min(k, n - k) + 1):
        coefficient = coefficient * (n - min(k, n - k) + step) // step
    return coefficient * probability ** k * complement ** (n - k)
