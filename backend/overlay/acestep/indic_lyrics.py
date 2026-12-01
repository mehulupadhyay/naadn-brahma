"""Read Indic lyrics without damaging English lyrics.

The lyric encoder keeps English words whole and splits Gujarati, Hindi,
Sanskrit, Tamil, and the other Indic scripts into broken bytes. This module
leaves English untouched, keeps the original script on screen, and builds a
Latin pronunciation line for the encoder.
"""

from __future__ import annotations

import re
import unicodedata

from acestep.constants import VALID_LANGUAGES

VOCAL_LANGUAGE_NAMES = {
    "ar": "Arabic",
    "as": "Assamese",
    "az": "Azerbaijani",
    "bg": "Bulgarian",
    "bn": "Bengali",
    "ca": "Catalan",
    "cs": "Czech",
    "da": "Danish",
    "de": "German",
    "el": "Greek",
    "en": "English",
    "es": "Spanish",
    "fa": "Persian",
    "fi": "Finnish",
    "fr": "French",
    "gu": "Gujarati",
    "he": "Hebrew",
    "hi": "Hindi",
    "hr": "Croatian",
    "ht": "Haitian Creole",
    "hu": "Hungarian",
    "id": "Indonesian",
    "is": "Icelandic",
    "it": "Italian",
    "ja": "Japanese",
    "kn": "Kannada",
    "ko": "Korean",
    "la": "Latin",
    "lt": "Lithuanian",
    "ml": "Malayalam",
    "mr": "Marathi",
    "ms": "Malay",
    "ne": "Nepali",
    "nl": "Dutch",
    "no": "Norwegian",
    "or": "Odia",
    "pa": "Punjabi",
    "pl": "Polish",
    "pt": "Portuguese",
    "ro": "Romanian",
    "ru": "Russian",
    "sa": "Sanskrit",
    "sk": "Slovak",
    "sr": "Serbian",
    "sv": "Swedish",
    "sw": "Swahili",
    "ta": "Tamil",
    "te": "Telugu",
    "th": "Thai",
    "tl": "Tagalog",
    "tr": "Turkish",
    "uk": "Ukrainian",
    "ur": "Urdu",
    "vi": "Vietnamese",
    "yue": "Cantonese",
    "zh": "Chinese",
    "unknown": "Instrumental / auto",
}

INDIC_CODES = ("as", "bn", "gu", "hi", "kn", "ml", "mr", "ne", "or", "pa", "sa", "ta", "te", "ur")
DEVANAGARI_CODES = {"hi", "mr", "ne", "sa"}
IAST_MARKS = set("āīūṛṝḷḹṃḥśṣñṅṇṭḍĀĪŪṚṜḶḸṂḤŚṢÑṄṆṬḌ")
_INDIC_RUN = re.compile(r"[\u0900-\u0D7F]+")
_TAG = re.compile(r"\[[^\]]*\]")
_ENGLISH_WORDS = re.compile(
    r"\b(the|and|with|song|verse|chorus|love|night|beautiful|is|are|you|my)\b",
    re.IGNORECASE,
)


def vocal_language_choices() -> list[tuple[str, str]]:
    """Dropdown labels: Indic languages first, then every other language by name."""
    known = set(VALID_LANGUAGES)
    indic = [(VOCAL_LANGUAGE_NAMES[code], code) for code in INDIC_CODES if code in known]
    rest = sorted(
        (
            (VOCAL_LANGUAGE_NAMES.get(code, code), code)
            for code in known
            if code not in INDIC_CODES and code != "unknown"
        ),
        key=lambda item: item[0],
    )
    return [("Instrumental / auto", "unknown"), *indic, *rest]


def lyrics_for_encoder(lyrics: str, language: str) -> tuple[str, str]:
    """Return ``(pronunciation, language code)`` for the lyric encoder.

    English and other Latin lyrics come back unchanged. Indic letters are
    replaced with a Latin reading. Section tags such as ``[Verse]`` stay put.
    """
    text = unicodedata.normalize("NFC", lyrics or "")
    selected = language or "unknown"
    if not text.strip():
        return text, selected

    if _has_indic(text):
        body = _replace_indic_runs(text)
        detected = _detect_language(text, selected)
        return body, _choose_language(selected, detected, text)

    if _looks_like_iast(text):
        body = _convert_outside_tags(text, "iast", "itrans") or text
        used = selected if selected not in ("", "unknown", "en") else "sa"
        return body, used

    if _looks_like_slp1(text, selected):
        devanagari = _convert_outside_tags(text, "slp1", "devanagari")
        if devanagari and _has_indic(devanagari):
            return _replace_indic_runs(devanagari), "sa"

    return text, selected


def explain_lyrics(lyrics: str, language: str) -> str:
    """Plain note for the lyric box. Empty when there is nothing to explain."""
    text = lyrics or ""
    if not text.strip():
        return ""
    if _has_indic(text) and not _library_ready():
        return "These lyrics use an Indic script. The reading tools are not installed, so the studio may not sing them clearly."

    normalized = unicodedata.normalize("NFC", text).strip()
    body, used = lyrics_for_encoder(text, language)
    changed = body.strip() != normalized
    devanagari = ""
    if used == "sa" or (language or "") == "sa" or _looks_like_iast(text):
        devanagari = devanagari_for_display(text)
    show_devanagari = bool(devanagari) and devanagari.strip() != normalized
    warnings = sanskrit_warnings(devanagari) if show_devanagari or used == "sa" else []
    if not changed and not show_devanagari and not warnings:
        return ""

    name = VOCAL_LANGUAGE_NAMES.get(used, "These")
    lines = [f"{name} lyrics."]
    if changed:
        lines.extend(["The studio reads them as:", "", body.strip()])
    if show_devanagari:
        lines.extend(["", "In Devanagari:", "", devanagari.strip()])
    lines.extend(warnings)
    return "\n".join(lines)


def devanagari_for_display(lyrics: str) -> str:
    """Sanskrit in Devanagari, for the on-screen check. Empty when it is not Sanskrit romanization."""
    text = unicodedata.normalize("NFC", lyrics or "")
    if _devanagari_ratio(text) >= 0.35:
        return text
    if _looks_like_iast(text):
        return _convert_outside_tags(text, "iast", "devanagari") or ""
    if _looks_like_slp1(text, "sa"):
        return _convert_outside_tags(text, "slp1", "devanagari") or ""
    return ""


def sanskrit_warnings(text: str) -> list[str]:
    """Short checks for Sanskrit script. Not a full grammar parse."""
    if not text:
        return []
    warnings = []
    if "\u093c" in text:
        warnings.append("Hindi-only dotted letters are mixed in. Sanskrit does not use those.")
    visible = _TAG.sub("", text)
    stray = any(ch.isalpha() and not ("\u0900" <= ch <= "\u097F") for ch in visible)
    if stray and _devanagari_ratio(text) > 0:
        warnings.append("Some letters are outside the Sanskrit script. Check them before you generate.")
    return warnings


def _library_ready() -> bool:
    try:
        import indic_transliteration.sanscript  # noqa: F401
    except Exception:
        return False
    return True


def _transliterate(text: str, source: str, target: str) -> str | None:
    try:
        from indic_transliteration import sanscript
        from indic_transliteration.sanscript import transliterate
    except Exception:
        return None
    schemes = {
        "devanagari": sanscript.DEVANAGARI,
        "gujarati": sanscript.GUJARATI,
        "bengali": sanscript.BENGALI,
        "gurmukhi": sanscript.GURMUKHI,
        "oriya": sanscript.ORIYA,
        "tamil": sanscript.TAMIL,
        "telugu": sanscript.TELUGU,
        "kannada": sanscript.KANNADA,
        "malayalam": sanscript.MALAYALAM,
        "itrans": sanscript.ITRANS,
        "iast": sanscript.IAST,
        "slp1": sanscript.SLP1,
    }
    try:
        converted = transliterate(text, schemes[source], schemes[target])
    except Exception:
        return None
    if target == "itrans":
        converted = "".join(ch for ch in converted if not (0x0900 <= ord(ch) <= 0x0D7F))
    return converted or None


def _has_indic(text: str) -> bool:
    return _INDIC_RUN.search(text) is not None


def _indic_ratio(text: str) -> float:
    letters = [ch for ch in text if ch.isalpha()]
    if not letters:
        return 0.0
    indic = sum(1 for ch in letters if 0x0900 <= ord(ch) <= 0x0D7F)
    return indic / len(letters)


def _devanagari_ratio(text: str) -> float:
    letters = [ch for ch in text if ch.isalpha()]
    if not letters:
        return 0.0
    return sum(1 for ch in letters if 0x0900 <= ord(ch) <= 0x097F) / len(letters)


def _scheme_name(run: str) -> str:
    code = ord(run[0])
    if code <= 0x097F:
        return "devanagari"
    if code <= 0x09FF:
        return "bengali"
    if code <= 0x0A7F:
        return "gurmukhi"
    if code <= 0x0AFF:
        return "gujarati"
    if code <= 0x0B7F:
        return "oriya"
    if code <= 0x0BFF:
        return "tamil"
    if code <= 0x0C7F:
        return "telugu"
    if code <= 0x0CFF:
        return "kannada"
    return "malayalam"


def _replace_indic_runs(text: str) -> str:
    def replace(match: re.Match[str]) -> str:
        run = match.group(0)
        converted = _transliterate(run, _scheme_name(run), "itrans")
        return converted if converted else run

    return _INDIC_RUN.sub(replace, text)


def _convert_outside_tags(text: str, source: str, target: str) -> str | None:
    parts = re.split(r"(\[[^\]]*\])", text)
    converted_parts = []
    changed = False
    for part in parts:
        if part.startswith("[") and part.endswith("]"):
            converted_parts.append(part)
            continue
        converted = _transliterate(part, source, target)
        if not converted:
            return None
        changed = changed or converted != part
        converted_parts.append(converted)
    if not changed:
        return None
    return "".join(converted_parts)


def _detect_language(text: str, selected: str) -> str | None:
    counts: dict[str, int] = {}
    for match in _INDIC_RUN.finditer(text):
        scheme = _scheme_name(match.group(0))
        counts[scheme] = counts.get(scheme, 0) + len(match.group(0))
    if not counts:
        return None
    scheme = max(counts, key=counts.get)
    if scheme == "devanagari":
        if selected in DEVANAGARI_CODES:
            return selected
        return "hi"
    if scheme == "bengali":
        return "as" if selected == "as" else "bn"
    return {
        "gujarati": "gu",
        "gurmukhi": "pa",
        "oriya": "or",
        "tamil": "ta",
        "telugu": "te",
        "kannada": "kn",
        "malayalam": "ml",
    }.get(scheme)


def _choose_language(selected: str, detected: str | None, text: str) -> str:
    if selected in INDIC_CODES:
        return selected
    if detected and _indic_ratio(text) >= 0.35 and selected in ("", "unknown", "en"):
        return detected
    return selected or "unknown"


def _looks_like_iast(text: str) -> bool:
    return any(ch in IAST_MARKS for ch in text)


def _looks_like_slp1(text: str, language: str) -> bool:
    if language != "sa" or _has_indic(text) or _looks_like_iast(text):
        return False
    if _ENGLISH_WORDS.search(text):
        return False
    letters = [ch for ch in text if ch.isalpha()]
    if len(letters) < 4:
        return False
    uppers = sum(ch.isupper() for ch in letters)
    lowers = len(letters) - uppers
    if uppers == 0 or lowers == 0:
        return False
    return uppers / len(letters) >= 0.25
