import unittest

from moc.agent.reasoning_dispatch import dispatch_computation


class ReasoningDispatchTests(unittest.TestCase):
    def test_vietnamese_arithmetic_words_route_to_exact_engine(self):
        result = dispatch_computation("Tính 12 cộng 8 nhân 3")
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["route"], "exact_arithmetic")
        self.assertEqual(result["result"]["exact"], "36")

    def test_caret_power_notation_routes_to_exact_engine(self):
        result = dispatch_computation("Tính 2^5")
        self.assertEqual(result["result"]["exact"], "32")

    def test_english_arithmetic_routes_to_exact_engine(self):
        result = dispatch_computation("Calculate (1/3) + (1/6)")
        self.assertEqual(result["result"]["exact"], "1/2")

    def test_vietnamese_linear_equation_supports_implicit_multiplication(self):
        result = dispatch_computation("Giải phương trình 2x + 3 = 7")
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["route"], "linear_equation")
        self.assertEqual(result["result"]["exact"], "2")

    def test_non_linear_equation_is_not_guessed(self):
        result = dispatch_computation("Giải phương trình x*x = 9")
        self.assertEqual(result["status"], "unsupported")

    def test_zero_division_is_reported(self):
        result = dispatch_computation("Tính 5 / 0")
        self.assertEqual(result["status"], "invalid_or_unsupported")

    def test_ordinary_literary_question_stays_on_normal_route(self):
        result = dispatch_computation("Phân tích chủ đề bài thơ Đồng chí")
        self.assertEqual(result["status"], "no_computation_intent")
        self.assertEqual(result["route"], "normal_reasoning")

    def test_vietnamese_word_tinh_in_non_math_phrase_does_not_trigger_math(self):
        result = dispatch_computation("Tính năng của Mộc là gì?")
        self.assertEqual(result["status"], "no_computation_intent")

    def test_non_math_vietnamese_verb_giai_does_not_trigger_equation_route(self):
        result = dispatch_computation("Giải thích system prompt và cách Mộc hoạt động")
        self.assertEqual(result["status"], "no_computation_intent")

    def test_multiple_variables_are_not_silently_solved(self):
        result = dispatch_computation("Solve equation x + y = 5")
        self.assertEqual(result["status"], "unsupported")
        self.assertEqual(result["reason"], "requires_exactly_one_variable")


if __name__ == "__main__":
    unittest.main()
