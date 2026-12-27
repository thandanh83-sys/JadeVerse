import unittest

from moc.agent.text_algorithms import (
    normalize_search_text, tokenize, character_ngrams, jaccard_similarity,
    weighted_jaccard, expand_query_terms, cosine_similarity,
)
from moc.agent.ranking_algorithms import (
    minmax_normalize, weighted_score, maximal_marginal_relevance, rank_biased_overlap,
)
from moc.agent.graph_algorithms import (
    adjacency_from_edges, breadth_first_distances, shortest_path,
    connected_components, pagerank,
)
from moc.agent.reasoning_algorithms import (
    TRUE, FALSE, UNKNOWN, Rule, three_valued_and, three_valued_or,
    forward_chain, compare_claims,
)
from moc.agent.validation_algorithms import (
    sha256_text, inspect_unicode, validate_relative_source_path,
    audit_record_ids, audit_source_identity, completeness_ratio,
)


class AlgorithmFoundationTests(unittest.TestCase):
    def test_text_primitives(self):
        self.assertEqual(normalize_search_text("  ĐIỆN  "), "điện")
        self.assertEqual(tokenize("Nguyễn Trãi 1420"), ["nguyễn", "trãi", "1420"])
        self.assertEqual(character_ngrams("abcd", 2), ("ab", "bc", "cd"))
        self.assertAlmostEqual(jaccard_similarity(["a", "b"], ["b", "c"]), 1/3)
        self.assertAlmostEqual(weighted_jaccard({"a": 2}, {"a": 1, "b": 1}), 1/3)
        self.assertEqual(expand_query_terms("lục", {"lục": ["bát"]}), ("lục", "bát"))
        self.assertAlmostEqual(cosine_similarity({"a": 1}, {"a": 2}), 1.0)

    def test_ranking_and_diversity(self):
        self.assertEqual(minmax_normalize([2, 4]), [0.0, 1.0])
        self.assertEqual(weighted_score({"a": 2}, {"a": 3}), 6)
        result = maximal_marginal_relevance(
            ["a", "b", "c"], {"a": 1, "b": 0.9, "c": 0.8},
            {"a": ["x"], "b": ["x"], "c": ["y"]}, limit=2,
        )
        self.assertEqual([item[0] for item in result], ["a", "c"])
        self.assertGreater(rank_biased_overlap(["a", "b"], ["a", "c"]), 0.5)

    def test_graph_algorithms(self):
        graph = adjacency_from_edges([("a", "b"), ("b", "c")])
        self.assertEqual(breadth_first_distances(graph, "a", max_depth=2), {"a": 0, "b": 1, "c": 2})
        self.assertEqual(shortest_path(graph, "a", "c"), ("a", "b", "c"))
        self.assertIsNone(shortest_path(graph, "c", "a"))
        self.assertEqual(connected_components(graph), (("a", "b", "c"),))
        scores = pagerank(graph)
        self.assertAlmostEqual(sum(scores.values()), 1.0)

    def test_explicit_reasoning(self):
        self.assertEqual(three_valued_and([TRUE, UNKNOWN]), UNKNOWN)
        self.assertEqual(three_valued_and([TRUE, FALSE]), FALSE)
        self.assertEqual(three_valued_or([FALSE, UNKNOWN]), UNKNOWN)
        result = forward_chain(
            ["a", "b"],
            [Rule("r1", ("a", "b"), "c"), Rule("r2", ("c",), "d")],
        )
        self.assertEqual(result["facts"], ["a", "b", "c", "d"])
        self.assertEqual(result["derived"], {"c": ["r1"], "d": ["r2"]})
        self.assertEqual(compare_claims(["c1", "c2"], {"c1": ["e1"]})["unmapped"], 1)

    def test_data_validation(self):
        self.assertEqual(len(sha256_text("abc")), 64)
        self.assertEqual(inspect_unicode("abc")["replacement_characters"], 0)
        self.assertEqual(len(inspect_unicode("a\u200bb")["format_controls"]), 1)
        self.assertTrue(validate_relative_source_path("poems/a.json"))
        self.assertFalse(validate_relative_source_path("../secret"))
        self.assertFalse(validate_relative_source_path("."))
        self.assertFalse(audit_record_ids([{"id": "a"}, {"id": "a"}])["valid"])
        identity = audit_source_identity(
            "poems/a.json#p1", "poems/a.json", "p1", "data/poems/a.json"
        )
        self.assertEqual(identity["status"], "verified")
        self.assertAlmostEqual(
            completeness_ratio(["title", "body"], {"title": "x", "body": ""}), 0.5
        )


if __name__ == "__main__":
    unittest.main()
