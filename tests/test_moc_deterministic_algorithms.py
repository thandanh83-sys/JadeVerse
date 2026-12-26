import unittest
from fractions import Fraction

from moc.agent.deterministic_algorithms import (
    FenwickTree, SparseTable, binary_search, exact_binomial_probability,
    interpolation_search, jump_search, kmp_prefix_function,
    lowest_set_bit_index_32, popcount32, row_major_offset, z_algorithm,
)


class DeterministicAlgorithmTests(unittest.TestCase):
    def test_search_algorithms_and_empty_boundaries(self):
        values = [-9, -2, 0, 4, 8, 11, 19]
        for search in (binary_search, jump_search):
            self.assertEqual(search(values, 8), 4)
            self.assertEqual(search(values, 7), -1)
            self.assertEqual(search([], 1), -1)
        self.assertEqual(interpolation_search(values, 8), 4)
        self.assertEqual(interpolation_search(values, 7), -1)
        self.assertEqual(interpolation_search([3, 3, 3], 3), 0)
        self.assertEqual(interpolation_search([3, 3, 3], 2), -1)

    def test_sparse_table_min_and_max_are_constant_time_queries(self):
        values = [7, 2, 9, -1, 5, 3]
        self.assertEqual(SparseTable(values, "min").query(1, 4), -1)
        self.assertEqual(SparseTable(values, "max").query(1, 4), 9)
        with self.assertRaises(IndexError):
            SparseTable(values).query(-1, 2)
        with self.assertRaises(ValueError):
            SparseTable(values, "sum")

    def test_debruijn_and_swar_match_integer_reference(self):
        for value in (0, 1, 2, 3, 0x80000000, 0xFFFFFFFF, 0x01010000):
            expected = None if value == 0 else (value & -value).bit_length() - 1
            self.assertEqual(lowest_set_bit_index_32(value), expected)
            self.assertEqual(popcount32(value), value.bit_count())
        with self.assertRaises(ValueError):
            popcount32(-1)
        with self.assertRaises(ValueError):
            lowest_set_bit_index_32(1 << 32)

    def test_fenwick_half_open_ranges_and_updates(self):
        tree = FenwickTree([2, 1, 3, 4, 5])
        self.assertEqual(tree.prefix_sum(3), 6)
        self.assertEqual(tree.range_sum(1, 4), 8)
        tree.add(2, 7)
        self.assertEqual(tree.range_sum(1, 4), 15)
        self.assertEqual(tree.range_sum(2, 2), 0)

    def test_string_scan_functions(self):
        self.assertEqual(z_algorithm("aaaaa"), [0, 4, 3, 2, 1])
        self.assertEqual(z_algorithm(""), [])
        self.assertEqual(kmp_prefix_function("ababaca"), [0, 0, 1, 2, 3, 0, 1])
        self.assertEqual(kmp_prefix_function(""), [])

    def test_row_major_offset_validates_rank_and_bounds(self):
        self.assertEqual(row_major_offset([1, 2], [3, 4]), 6)
        self.assertEqual(row_major_offset([1, 2, 3], [2, 3, 4]), 23)
        with self.assertRaises(IndexError):
            row_major_offset([3, 0], [3, 4])
        with self.assertRaises(ValueError):
            row_major_offset([0], [2, 3])

    def test_exact_binomial_probability_returns_reduced_fraction(self):
        self.assertEqual(exact_binomial_probability(3, 2, "0.5"), Fraction(3, 8))
        self.assertEqual(exact_binomial_probability(5, 0, "0"), Fraction(1, 1))
        self.assertEqual(exact_binomial_probability(5, 5, "1"), Fraction(1, 1))
        self.assertEqual(exact_binomial_probability(0, 0, "0.125"), Fraction(1, 1))
        with self.assertRaises(ValueError):
            exact_binomial_probability(3, 4, "0.5")


if __name__ == "__main__":
    unittest.main()
