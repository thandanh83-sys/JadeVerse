import unittest
from moc.agent.retrieval_algorithms import bm25f, character_ngrams, cosine_similarity, edit_similarity, jaccard_similarity, levenshtein_distance, tfidf_vectors, tokenize
from moc.agent.graph_algorithms import adjacency_from_edges, breadth_first_distances, connected_components, pagerank, shortest_path
from moc.agent.reasoning_algorithms import Rule, compare_claims, forward_chain, three_valued_and, three_valued_or
from moc.agent.learning_algorithms import calibration_bins, classification_metrics, deterministic_split, expected_calibration_error, feedback_rate, population_stability_index, ranking_metrics

class RetrievalTests(unittest.TestCase):
    def test_text(self):
        self.assertEqual(tokenize("Đất Nước — Việt Nam"), ["đất","nước","việt","nam"])
        self.assertEqual(levenshtein_distance("mộc","mốc"),1)
        self.assertGreater(edit_similarity("Nguyễn Du","nguyễn du"),0.99)
        self.assertAlmostEqual(jaccard_similarity("thơ lục bát","thơ song thất"),1/5)
        self.assertTrue(character_ngrams("văn học",2))
        vectors=tfidf_vectors(["thơ lục bát","toán đại số"])
        self.assertGreater(cosine_similarity(vectors[0],vectors[0]),0.99)
    def test_bm25f(self):
        docs=[{"id":"b","title":"truyện thơ","author":"Nguyễn Du","body":"đoạn văn"},
              {"id":"a","title":"truyện thơ","author":"Nguyễn Du","body":"nội dung"}]
        result=bm25f("truyện thơ",docs)
        self.assertEqual([x[0] for x in result],["a","b"])
        self.assertGreater(result[0][1],0)
        with self.assertRaises(ValueError): bm25f("x",[{"title":"no id"}])

class GraphTests(unittest.TestCase):
    def test_graph(self):
        graph=adjacency_from_edges([("a","b"),("b","c")])
        self.assertEqual(breadth_first_distances(graph,"a",max_depth=3),{"a":0,"b":1,"c":2})
        self.assertEqual(shortest_path(graph,"a","c"),("a","b","c"))
        self.assertEqual(len(connected_components(graph)),1)
        self.assertAlmostEqual(sum(pagerank(graph).values()),1.0)

class ReasoningTests(unittest.TestCase):
    def test_rules_and_three_valued_logic(self):
        result=forward_chain(["a"],[Rule("r1",("a",),"b"),Rule("r2",("b",),"c")])
        self.assertIn("c",result["facts"])
        self.assertEqual(three_valued_and(["true","unknown"]),"unknown")
        self.assertEqual(three_valued_or(["false","true"]),"true")
        mapped=compare_claims(["c1","c2"],{"c1":["e1","e1"]})
        self.assertEqual(mapped["mapped"],1)
        self.assertEqual(mapped["claims"][0]["evidence_ids"],("e1",))

class LearningTests(unittest.TestCase):
    def test_metrics_calibration_and_split(self):
        result=classification_metrics([1,0,1,0],[1,0,0,0])
        self.assertEqual(result["tp"],1)
        self.assertAlmostEqual(result["accuracy"],0.75)
        self.assertGreater(expected_calibration_error([0.9,0.1],[0,1]),0)
        bins=calibration_bins([0.9,0.1],[1,0],bins=2)
        self.assertEqual(len(bins),2)
        ranked=ranking_metrics({"q1":{"a":2,"b":1},"q2":{"x":1}},
                               {"q1":["a","b"],"q2":["z"]},k=2)
        self.assertAlmostEqual(ranked["mrr"],0.5)
        self.assertAlmostEqual(ranked["ndcg_at_k"],1.0)
        split=deterministic_split(["a","b","c","d"],test_fraction=0.5)
        self.assertEqual(split,deterministic_split(["a","b","c","d"],test_fraction=0.5))
        self.assertEqual(set(split[0])|set(split[1]),{"a","b","c","d"})
    def test_drift_and_feedback(self):
        self.assertGreaterEqual(population_stability_index([0.1,0.2,0.3],[0.7,0.8,0.9]),0)
        self.assertEqual(feedback_rate(3,1),0.75)

if __name__=="__main__": unittest.main()
