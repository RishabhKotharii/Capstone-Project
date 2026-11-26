import unittest
from app.taxonomy import TAXONOMY, normalized_matches, normalized

class TaxonomyTests(unittest.TestCase):
    def test_taxonomy_has_at_least_300_entries_and_aliases(self):
        self.assertGreaterEqual(len(TAXONOMY), 300)
        self.assertTrue(all(isinstance(item.get('aliases', []), list) for item in TAXONOMY))

    def test_aliases_map_to_canonical_skill_names(self):
        names = {item['name']: item for item in TAXONOMY}
        javascript = names['JavaScript']
        alias = next((value for value in javascript['aliases'] if value.lower() in {'js', 'ecmascript'}), 'js')
        self.assertIn('JavaScript', normalized_matches(f"We need {alias} experience."))

    def test_normalization_preserves_skill_symbols_and_boundary_matching(self):
        self.assertEqual(normalized('C++ and C#'), 'c++ and c#')
        found = normalized_matches('The team uses Node.js and C++ daily.')
        self.assertIn('Node.js', found)
        self.assertIn('C++', found)

if __name__ == '__main__':
    unittest.main()
