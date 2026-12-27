import unittest
from moc.agent.retrieval_algorithms import bm25f, tfidf_vectors
from moc.agent.text_algorithms import cosine_similarity
from moc.agent.learning_algorithms import classification_metrics, deterministic_split, feedback_rate, population_stability_index

class RetrievalTests(unittest.TestCase):
    def test_bm25f(self):
        docs=[{"id":"b","title":"truyện thơ","author":"Nguyễn Du","body":"đoạn văn"},
              {"id":"a","title":"truyện thơ","author":"Nguyễn Du","body":"nội dung"}]
        result=bm25f("truyện thơ",docs)
        self.assertEqual([item[0] for item in result],["a","b"])
        self.assertGreater(result[0][1],0)
        with self.assertRaises(ValueError): bm25f("x",[{"title":"missing id"}])
    def test_tfidf_vectors(self):
        vectors=tfidf_vectors(["thơ lục bát","toán đại số"])
        self.assertEqual(len(vectors),2)
        self.assertGreater(cosine_similarity(vectors[0],vectors[0]),0.99)

class LearningTests(unittest.TestCase):
    def test_classification_metrics(self):
        result=classification_metrics([1,0,1,0],[1,0,0,0])
        self.assertEqual(result["tp"],1)
        self.assertAlmostEqual(result["accuracy"],0.75)
    def test_deterministic_split_and_drift(self):
        split=deterministic_split(["a","b","c","d"],test_fraction=0.5)
        self.assertEqual(split,deterministic_split(["a","b","c","d"],test_fraction=0.5))
        self.assertEqual(set(split[0])|set(split[1]),{"a","b","c","d"})
        self.assertGreaterEqual(population_stability_index([0.1,0.2,0.3],[0.7,0.8,0.9]),0)
        self.assertEqual(feedback_rate(3,1),0.75)

if __name__=="__main__": unittest.main()
