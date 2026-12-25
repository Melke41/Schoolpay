import io
import unittest

from release_evidence import REQUIRED, inventory, verify


class ReleaseEvidenceTest(unittest.TestCase):
    def test_critical_sources_still_present(self):
        for component, required in REQUIRED.items():
            self.assertFalse(required - inventory(component))

    def test_reports(self):
        suite = ('<testsuite name="A" tests="1" failures="0" errors="0" skipped="0">'
                 '<testcase name="test"></testcase></testsuite>')
        self.assertEqual({"A": 1}, verify({"A"}, [io.StringIO(suite)]))
        frontend = io.StringIO(f"<testsuites>{suite}</testsuites>")
        self.assertEqual({"A": 1}, verify({"A"}, [frontend]))
        for reports in ([], [suite, suite], [suite.replace('"A"', '"B"')],
                        [suite.replace('tests="1"', 'tests="2"')],
                        [suite.replace('skipped="0"', 'skipped="1"')],
                        [suite.replace("</testcase>", "<failure/></testcase>")],
                        [suite.replace("</testcase>", "<error/></testcase>")],
                        [suite.replace("</testcase>", "<skipped/></testcase>")]):
            with self.subTest(reports=reports), self.assertRaises(ValueError):
                verify({"A"}, map(io.StringIO, reports))


if __name__ == "__main__":
    unittest.main()
