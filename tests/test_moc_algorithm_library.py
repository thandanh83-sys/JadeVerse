import random
import unittest
from fractions import Fraction

from moc.agent.algorithm_library import (
    allocate_integer_budget, bayes_probability, binary_search,
    binomial_probability, birthday_collision_probability,
    bloom_false_positive_rate, bloom_filter_parameters, cosine_similarity,
    exponential_search, fisher_yates, interpolation_search, jaccard_similarity,
    kmp_search, little_law, prefix_function, rabin_karp_search,
    reservoir_sample, row_major_offset, shannon_entropy, stable_softmax,
    ternary_search_min, ucb1, z_function,
)


class AlgorithmLibraryTests(unittest.TestCase):
    def test_sorted_searches(self):
        values = [1, 2, 2, 4, 8, 16, 32]
        self.assertEqual(binary_search(values, 4), 3)
        self.assertEqual(interpolation_search(values, 2), 1)
        self.assertEqual(exponential_search(values, 16), 5)

    def test_string_algorithms(self):
        self.assertEqual(prefix_function("ababaca"), [0, 0, 1, 2, 3, 0, 1])
        self.assertEqual(kmp_search("ababa", "aba"), [0, 2])
        self.assertEqual(rabin_karp_search("ababa", "aba"), [0, 2])
        self.assertEqual(z_function("aaaa"), [4, 3, 2, 1])

    def test_index_and_similarity(self):
        self.assertEqual(row_major_offset([2, 3], [3, 4]), 11)
        self.assertAlmostEqual(jaccard_similarity({1, 2}, {2, 3}), 1/3)
        self.assertAlmostEqual(cosine_similarity({"a": 1}, {"a": 2, "b": 1}), 2/(5**.5))
        self.assertAlmostEqual(ternary_search_min(lambda x: (x-3)**2, -10, 10), 3, places=6)

    def test_budget_conservation(self):
        result = allocate_integer_budget([10, 1, 0], 800, minimum_each=1)
        self.assertEqual(sum(result), 800)
        self.assertTrue(all(x >= 1 for x in result))
        self.assertEqual(allocate_integer_budget([], 0), [])

    def test_exact_probability_and_entropy(self):
        self.assertEqual(binomial_probability(4, 2, Fraction(1, 2)), Fraction(3, 8))
        self.assertEqual(bayes_probability(Fraction(1, 2), Fraction(1, 4), Fraction(1, 2)), Fraction(1, 4))
        self.assertAlmostEqual(shannon_entropy([.5, .5]), 1.0)

    def test_probabilistic_structures(self):
        m, k = bloom_filter_parameters(1000, .01)
        self.assertGreater(m, 0)
        self.assertGreater(k, 0)
        self.assertLess(bloom_false_positive_rate(1000, m, k), .02)
        self.assertGreater(birthday_collision_probability(23, 365), .5)
        self.assertEqual(little_law(2, 3), 6)
        self.assertGreater(ucb1(.5, 20, 5), .5)

    def test_injected_rng_makes_sampling_reproducible(self):
        self.assertEqual(reservoir_sample(range(20), 5, random.Random(7)),
                         reservoir_sample(range(20), 5, random.Random(7)))
        self.assertEqual(fisher_yates(range(8), random.Random(7)),
                         fisher_yates(range(8), random.Random(7)))

    def test_softmax_stability(self):
        values = stable_softmax([1000, 1001])
        self.assertAlmostEqual(sum(values), 1.0)
        self.assertGreater(values[1], values[0])


if __name__ == "__main__":
    unittest.main()
