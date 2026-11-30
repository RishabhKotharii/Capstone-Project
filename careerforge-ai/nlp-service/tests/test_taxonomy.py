import unittest
from app.taxonomy import canonical_skill, TAXONOMY, normalized_matches, normalized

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

    def test_common_words_are_not_reported_as_skills(self):
        found = normalized_matches('Experience with React and Docker, as well as on-call duty & reviews to ship.')
        self.assertEqual(found & {'and', 'as', 'on', 'to', '&'}, set())

    def test_multi_word_skills_are_matched_as_whole_phrases(self):
        found = normalized_matches(
            'Know operating systems and computer networks, Ruby on Rails, New Relic, '
            'Infrastructure as Code and Weights & Biases.'
        )
        for skill in ['Operating Systems', 'Computer Networks', 'Ruby on Rails', 'New Relic',
                      'Infrastructure as Code', 'Weights & Biases']:
            self.assertIn(skill, found)
        names = {item['name'] for item in TAXONOMY}
        for fragment in ['Operating', 'Systems', 'Computer', 'New', 'Relic', 'Code', 'Weights']:
            self.assertNotIn(fragment, names)

    def test_everyday_english_words_are_not_skills(self):
        found = normalized_matches(
            'Less than 2 years is fine. Work in our organization, give feedback, '
            'be ready to go live, join our R&D team, and build a solid understanding of the product.'
        )
        self.assertEqual(found, set())

    def test_canonical_skill_maps_aliases_and_leaves_unknowns(self):
        self.assertEqual(canonical_skill('ReactJS'), 'React')
        self.assertEqual(canonical_skill('node'), 'Node.js')
        self.assertEqual(canonical_skill('React.js framework'), 'React')
        self.assertIsNone(canonical_skill('Stakeholder storytelling'))
        self.assertIsNone(canonical_skill(''))

if __name__ == '__main__':
    unittest.main()
