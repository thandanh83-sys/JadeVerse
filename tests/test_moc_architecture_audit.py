import ast
import unittest

from tools.audit_moc_architecture import cyclomatic_complexity, scan, PY_RULES, JS_RULES


class MocArchitectureAuditTests(unittest.TestCase):
    def test_complexity_counts_branches_and_boolean_operators(self):
        node = ast.parse(
            "def f(x,y):\n"
            "    if x and y:\n"
            "        return 1\n"
            "    for item in []:\n"
            "        if item:\n"
            "            return 2\n"
            "    return 0\n"
        ).body[0]
        self.assertEqual(cyclomatic_complexity(node), 5)

    def test_python_security_patterns(self):
        rows = scan("import os\nos.system('x')\neval('1')\n", "x.py", "python", PY_RULES)
        self.assertEqual({x["rule"] for x in rows}, {"os-system-command", "dynamic-eval"})
        self.assertEqual({x["line"] for x in rows}, {2, 3})

    def test_javascript_security_patterns(self):
        rows = scan("eval(x);\nelement.innerHTML = value;\n", "x.js", "javascript", JS_RULES)
        self.assertEqual({x["rule"] for x in rows}, {"dynamic-eval", "html-sink-review"})


if __name__ == "__main__":
    unittest.main()
