"""Tests for Indic lyric reading. English lyrics must stay untouched."""

import unittest

from acestep.indic_lyrics import explain_lyrics, lyrics_for_encoder, sanskrit_warnings


class IndicLyricsTests(unittest.TestCase):
    def test_english_lyrics_stay_untouched(self):
        lyrics = "[Verse]\nUnder the starry night\nI feel so alive."
        body, language = lyrics_for_encoder(lyrics, "en")
        self.assertEqual(body, lyrics)
        self.assertEqual(language, "en")
        self.assertEqual(explain_lyrics(lyrics, "en"), "")

    def test_gujarati_keeps_section_tags_and_becomes_readable(self):
        lyrics = "[Verse]\nગુજરાતી ગીત સુંદર છે"
        body, language = lyrics_for_encoder(lyrics, "unknown")
        self.assertIn("[Verse]", body)
        self.assertNotRegex(body, r"[\u0A80-\u0AFF]")
        self.assertIn("gujarAtI", body)
        self.assertEqual(language, "gu")
        note = explain_lyrics(lyrics, "unknown")
        self.assertIn("Gujarati", note)
        self.assertIn("gujarAtI", note)

    def test_hindi_uses_selected_language_over_a_default(self):
        lyrics = "हिंदी गीत बहुत सुंदर है"
        body, language = lyrics_for_encoder(lyrics, "mr")
        self.assertNotRegex(body, r"[\u0900-\u097F]")
        self.assertIn("gIta", body)
        self.assertEqual(language, "mr")

    def test_sanskrit_iast_becomes_devanagari_in_the_note(self):
        lyrics = "saṃskṛtaṃ sundaraṃ kāvyam"
        body, language = lyrics_for_encoder(lyrics, "unknown")
        self.assertEqual(language, "sa")
        self.assertNotIn("ṃ", body)
        note = explain_lyrics(lyrics, "sa")
        self.assertIn("संस्कृतं", note)
        self.assertIn("सुन्दरं", note)

    def test_english_sentence_is_not_treated_as_sanskrit_code(self):
        lyrics = "hello world"
        body, language = lyrics_for_encoder(lyrics, "sa")
        self.assertEqual(body, lyrics)
        self.assertEqual(language, "sa")

    def test_sanskrit_nukta_is_called_out_in_plain_language(self):
        warnings = sanskrit_warnings("रामः क़")
        self.assertTrue(any("dotted" in warning for warning in warnings))

    def test_explicit_sanskrit_slp1_shows_devanagari(self):
        body, language = lyrics_for_encoder("rAmaH", "sa")
        self.assertEqual(language, "sa")
        self.assertEqual(body, "rAmaH")
        note = explain_lyrics("rAmaH", "sa")
        self.assertIn("रामः", note)
        self.assertIn("Devanagari", note)


if __name__ == "__main__":
    unittest.main()
