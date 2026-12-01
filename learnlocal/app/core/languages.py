"""
Shared language metadata for prompts and student-facing language controls.

The model should never have to infer a language from a short code such as
"ps" or "si". Prompt builders use these helpers to spell out the language,
native name, and expected script in a form that survives future model swaps.
"""

from __future__ import annotations

import re

# Ordered registry — one source of truth for every language selector.
#
# Display order everywhere (API list and all dropdowns):
#   1. English                (group "top")
#   2. Indian languages       (group "indian", in this order)
#   3. Arabic + famous languages (group "arabic"), Arabic first
#   4. Everything else, A to Z (group "other")
#
# Each entry is (code, flag). Names come from LANGUAGE_NAMES below, so the
# registry only fixes order and grouping. Every supported code must appear
# exactly once; supported_languages() builds the dropdown list from it.

INDIAN_LANGUAGE_CODES: tuple[str, ...] = (
    "kn",
    "hi",
    "mr",
    "te",
    "ta",
    "gu",
    "pa",
    "bn",
    "ml",
    "or",
    "as",
)

ARABIC_AND_FAMOUS_CODES: tuple[str, ...] = (
    "ar",
    "fa",
    "fr",
    "es",
    "de",
    "it",
    "pt",
    "ru",
    "zh",
    "ja",
    "ko",
    "tr",
    "ur",
    "id",
    "nl",
)

_ORDERED_LANGUAGE_ENTRIES: tuple[tuple[str, str], ...] = (
    # -- English (product default) --
    ("en", "GB"),
    # -- Indian languages --
    ("kn", "IN"),
    ("hi", "IN"),
    ("mr", "IN"),
    ("te", "IN"),
    ("ta", "IN"),
    ("gu", "IN"),
    ("pa", "IN"),
    ("bn", "IN"),
    ("ml", "IN"),
    ("or", "IN"),
    ("as", "IN"),
    # -- Arabic and famous languages --
    ("ar", "SA"),
    ("fa", "AF"),
    ("fr", "FR"),
    ("es", "ES"),
    ("de", "DE"),
    ("it", "IT"),
    ("pt", "PT"),
    ("ru", "RU"),
    ("zh", "CN"),
    ("ja", "JP"),
    ("ko", "KR"),
    ("tr", "TR"),
    ("ur", "PK"),
    ("id", "ID"),
    ("nl", "NL"),
    # -- Remaining refugee-camp languages (still before the A-to-Z tail) --
    ("ps", "AF"),
    ("sw", "KE"),
    ("so", "SO"),
    ("rh", "MM"),
    ("am", "ET"),
    ("ti", "ER"),
    ("ha", "NG"),
    ("yo", "NG"),
    ("ig", "NG"),
    ("ln", "CD"),
    ("rn", "BI"),
    ("rw", "RW"),
    ("ny", "MW"),
    ("zu", "ZA"),
    ("sn", "ZW"),
    ("el", "GR"),
    ("ku", "IQ"),
    ("sd", "PK"),
    ("ne", "NP"),
    ("my", "MM"),
)

# Canonical public code per normalized code. Only "zh-tw" needs it:
# the dropdown used to serve "zh-TW" and clients stored that form.
_CANONICAL_DISPLAY_CODE: dict[str, str] = {"zh-tw": "zh-TW"}


def display_code(code: str) -> str:
    """Return the public dropdown code for a normalized code."""
    return _CANONICAL_DISPLAY_CODE.get(code, code)


# Flags for every remaining supported language, carried over from the old
# dropdown list so the A-to-Z tail keeps its flags. A blank means no flag.
_REMAINING_FLAGS: dict[str, str] = {
    "af": "ZA",
    "sq": "AL",
    "hy": "AM",
    "az": "AZ",
    "eu": "ES",
    "be": "BY",
    "bs": "BA",
    "bg": "BG",
    "ca": "ES",
    "ceb": "PH",
    "zh-tw": "TW",
    "co": "FR",
    "hr": "HR",
    "cs": "CZ",
    "da": "DK",
    "eo": "",
    "et": "EE",
    "fi": "FI",
    "fy": "NL",
    "gl": "ES",
    "ka": "GE",
    "ht": "HT",
    "haw": "US",
    "he": "IL",
    "hmn": "",
    "hu": "HU",
    "is": "IS",
    "ga": "IE",
    "jv": "ID",
    "kk": "KZ",
    "km": "KH",
    "ky": "KG",
    "lo": "LA",
    "la": "",
    "lv": "LV",
    "lt": "LT",
    "lb": "LU",
    "mk": "MK",
    "mg": "MG",
    "ms": "MY",
    "mt": "MT",
    "mi": "NZ",
    "mn": "MN",
    "no": "NO",
    "pl": "PL",
    "ro": "RO",
    "sm": "WS",
    "gd": "GB",
    "sr": "RS",
    "st": "LS",
    "si": "LK",
    "sk": "SK",
    "sl": "SI",
    "su": "ID",
    "tl": "PH",
    "tg": "TJ",
    "th": "TH",
    "tk": "TM",
    "uk": "UA",
    "uz": "UZ",
    "vi": "VN",
    "cy": "GB",
    "xh": "ZA",
    "yi": "",
}


def _language_group(code: str) -> str:
    """Return the dropdown group for a language code."""
    if code == "en":
        return "top"
    if code in INDIAN_LANGUAGE_CODES:
        return "indian"
    if code in ARABIC_AND_FAMOUS_CODES:
        return "arabic"
    return "other"


def supported_languages() -> list[dict[str, str]]:
    """Return the ordered language list served to every selector.

    English first, then Indian languages, then Arabic and famous
    languages, then every remaining supported language A to Z.
    """
    ordered: list[dict[str, str]] = []

    for code, flag in _ORDERED_LANGUAGE_ENTRIES:
        name = LANGUAGE_NAMES.get(code, code.upper())
        ordered.append(
            {
                "code": display_code(code),
                "name": name,
                "flag": flag,
                "group": _language_group(code),
            }
        )

    known = {entry["code"] for entry in ordered}
    rest = sorted(
        (code for code in LANGUAGE_NAMES if display_code(code) not in known),
        key=lambda code: LANGUAGE_NAMES[code],
    )
    for code in rest:
        ordered.append(
            {
                "code": display_code(code),
                "name": LANGUAGE_NAMES[code],
                "flag": _REMAINING_FLAGS.get(code, ""),
                "group": "other",
            }
        )

    return ordered


LANGUAGE_NAMES: dict[str, str] = {
    "en": "English",
    "si": "Sinhala",
    "ta": "Tamil",
    "ar": "Arabic",
    "fa": "Dari / Farsi",
    "ps": "Pashto",
    "sw": "Swahili",
    "so": "Somali",
    "rh": "Rohingya",
    "fr": "French",
    "tr": "Turkish",
    "am": "Amharic",
    "ti": "Tigrinya",
    "ha": "Hausa",
    "yo": "Yoruba",
    "ig": "Igbo",
    "ln": "Lingala",
    "rn": "Kirundi",
    "rw": "Kinyarwanda",
    "ny": "Chichewa",
    "zu": "Zulu",
    "sn": "Shona",
    "el": "Greek",
    "ur": "Urdu",
    "bn": "Bengali",
    "hi": "Hindi",
    "ku": "Kurdish (Kurmanji)",
    "sd": "Sindhi",
    "ne": "Nepali",
    "my": "Burmese",
    "af": "Afrikaans",
    "sq": "Albanian",
    "hy": "Armenian",
    "az": "Azerbaijani",
    "eu": "Basque",
    "be": "Belarusian",
    "bs": "Bosnian",
    "bg": "Bulgarian",
    "ca": "Catalan",
    "ceb": "Cebuano",
    "zh": "Chinese (Simplified)",
    "zh-tw": "Chinese (Traditional)",
    "co": "Corsican",
    "hr": "Croatian",
    "cs": "Czech",
    "da": "Danish",
    "nl": "Dutch",
    "eo": "Esperanto",
    "et": "Estonian",
    "fi": "Finnish",
    "fy": "Frisian",
    "gl": "Galician",
    "ka": "Georgian",
    "de": "German",
    "gu": "Gujarati",
    "ht": "Haitian Creole",
    "haw": "Hawaiian",
    "he": "Hebrew",
    "hmn": "Hmong",
    "hu": "Hungarian",
    "is": "Icelandic",
    "id": "Indonesian",
    "ga": "Irish",
    "it": "Italian",
    "ja": "Japanese",
    "jv": "Javanese",
    "kn": "Kannada",
    "kk": "Kazakh",
    "km": "Khmer",
    "ko": "Korean",
    "ky": "Kyrgyz",
    "lo": "Lao",
    "la": "Latin",
    "lv": "Latvian",
    "lt": "Lithuanian",
    "lb": "Luxembourgish",
    "mk": "Macedonian",
    "mg": "Malagasy",
    "ms": "Malay",
    "ml": "Malayalam",
    "as": "Assamese",
    "mt": "Maltese",
    "mi": "Maori",
    "mr": "Marathi",
    "mn": "Mongolian",
    "no": "Norwegian",
    "or": "Odia (Oriya)",
    "pl": "Polish",
    "pt": "Portuguese",
    "pa": "Punjabi",
    "ro": "Romanian",
    "ru": "Russian",
    "sm": "Samoan",
    "gd": "Scots Gaelic",
    "sr": "Serbian",
    "st": "Sesotho",
    "xh": "Xhosa",
    "sk": "Slovak",
    "sl": "Slovenian",
    "es": "Spanish",
    "su": "Sundanese",
    "tl": "Tagalog (Filipino)",
    "tg": "Tajik",
    "te": "Telugu",
    "th": "Thai",
    "tk": "Turkmen",
    "uk": "Ukrainian",
    "uz": "Uzbek",
    "vi": "Vietnamese",
    "cy": "Welsh",
    "yi": "Yiddish",
}

_NATIVE_NAMES: dict[str, str] = {
    "si": "\u0dc3\u0dd2\u0d82\u0dc4\u0dbd",
    "ta": "\u0ba4\u0bae\u0bbf\u0bb4\u0bcd",
    "ar": "\u0627\u0644\u0639\u0631\u0628\u064a\u0629",
    "fa": "\u062f\u0631\u06cc / \u0641\u0627\u0631\u0633\u06cc",
    "ps": "\u067e\u069a\u062a\u0648",
    "sw": "Kiswahili",
    "so": "Soomaali",
    "fr": "francais",
    "tr": "Turkce",
    "am": "\u12a0\u121b\u122d\u129b",
    "ti": "\u1275\u130d\u122d\u129b",
    "el": "\u0395\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03ac",
    "ur": "\u0627\u0631\u062f\u0648",
    "bn": "\u09ac\u09be\u0982\u09b2\u09be",
    "hi": "\u0939\u093f\u0928\u094d\u0926\u0940",
    "sd": "\u0633\u0646\u068c\u064a",
    "ne": "\u0928\u0947\u092a\u093e\u0932\u0940",
    "my": "\u1019\u103c\u1014\u103a\u1019\u102c",
    "uk": "\u0443\u043a\u0440\u0430\u0457\u043d\u0441\u044c\u043a\u0430",
    "ru": "\u0440\u0443\u0441\u0441\u043a\u0438\u0439",
    "he": "\u05e2\u05d1\u05e8\u05d9\u05ea",
    "zh": "\u7b80\u4f53\u4e2d\u6587",
    "zh-tw": "\u7e41\u9ad4\u4e2d\u6587",
    "ja": "\u65e5\u672c\u8a9e",
    "ko": "\ud55c\uad6d\uc5b4",
    "kn": "\u0c95\u0ca8\u0ccd\u0ca8\u0ca1",
}

_SCRIPT_RULES: dict[str, str] = {
    "si": "Use Sinhala script.",
    "ta": "Use Tamil script.",
    "ar": "Use Arabic script.",
    "fa": "Use Persian/Arabic script suitable for Dari or Farsi.",
    "ps": "Use Pashto in Arabic script; do not use Persian/Dari, Urdu, Arabic, Norwegian, or English.",
    "rh": "Use the clearest Rohingya form the model supports; if a word has no reliable Rohingya equivalent, keep it short and understandable.",
    "am": "Use Ethiopic script.",
    "ti": "Use Ethiopic script.",
    "el": "Use Greek script.",
    "ur": "Use Urdu in Nastaliq-style Arabic script.",
    "bn": "Use Bengali script.",
    "hi": "Use Devanagari script.",
    "sd": "Use Sindhi in Arabic script.",
    "ne": "Use Devanagari script.",
    "my": "Use Myanmar script.",
    "hy": "Use Armenian script.",
    "be": "Use Cyrillic script.",
    "bg": "Use Cyrillic script.",
    "zh": "Use Simplified Chinese characters.",
    "zh-tw": "Use Traditional Chinese characters.",
    "ka": "Use Georgian script.",
    "gu": "Use Gujarati script.",
    "he": "Use Hebrew script.",
    "ja": "Use Japanese writing.",
    "kn": "Use Kannada script.",
    "kk": "Use Cyrillic Kazakh unless the student uses another Kazakh script.",
    "km": "Use Khmer script.",
    "ko": "Use Hangul.",
    "ky": "Use Cyrillic Kyrgyz unless the student uses another Kyrgyz script.",
    "lo": "Use Lao script.",
    "mk": "Use Cyrillic script.",
    "ml": "Use Malayalam script.",
    "mr": "Use Devanagari script.",
    "mn": "Use Cyrillic Mongolian unless the student uses another Mongolian script.",
    "or": "Use Odia script.",
    "pa": "Use Gurmukhi script.",
    "ru": "Use Cyrillic script.",
    "sr": "Use Serbian Cyrillic unless the student uses Latin script.",
    "tg": "Use Cyrillic Tajik unless the student uses another Tajik script.",
    "te": "Use Telugu script.",
    "th": "Use Thai script.",
    "uk": "Use Ukrainian Cyrillic script; do not use Russian, English, or any unrelated language.",
    "yi": "Use Hebrew script.",
}

# Language codes whose registry entries are keyed by primary code, so regional
# BCP47 tags (hi_IN, kn-IN, ...) collapse to the primary code. English keeps
# its full tag (En_US stays en-us) because it has no regional collapse rule.
_REGIONAL_COLLAPSE: frozenset[str] = frozenset(
    {"hi", "kn", "ta", "bn", "mr", "ml", "te", "gu", "pa", "ur", "ar"}
)

_LANGUAGE_ALIASES: dict[str, str] = {
    "sinhala": "si",
    "sinhalese": "si",
    "tamil": "ta",
    "ukrainian": "uk",
    "ukranian": "uk",
    "pashto": "ps",
    "pushto": "ps",
    "swahili": "sw",
    "kiswahili": "sw",
    "russian": "ru",
    "kannada": "kn",
    "zh-tw": "zh-tw",
}

_SCRIPT_CHECKS: dict[str, tuple[str, list[str]]] = {
    "si": (
        r"[\u0D80-\u0DFF]",
        [r"[\u0B80-\u0BFF]", r"[\u0600-\u06FF]", r"[\u0400-\u04FF]"],
    ),
    "ta": (
        r"[\u0B80-\u0BFF]",
        [r"[\u0D80-\u0DFF]", r"[\u0600-\u06FF]", r"[\u0400-\u04FF]"],
    ),
    "uk": (
        r"[\u0400-\u04FF]",
        [
            r"[\u0600-\u06FF]",
            r"[\u0D80-\u0DFF]",
            r"[\u0B80-\u0BFF]",
            r"[\u4E00-\u9FFF]",
        ],
    ),
    "ps": (
        r"[\u0600-\u06FF]",
        [
            r"[\u0400-\u04FF]",
            r"[\u0D80-\u0DFF]",
            r"[\u0B80-\u0BFF]",
            r"[\u0900-\u097F]",
            r"[\u4E00-\u9FFF]",
        ],
    ),
    "ru": (
        r"[\u0400-\u04FF]",
        [
            r"[\u0600-\u06FF]",
            r"[\u0D80-\u0DFF]",
            r"[\u0B80-\u0BFF]",
            r"[\u4E00-\u9FFF]",
        ],
    ),
}


def normalize_language_code(language: str | None) -> str:
    """Return the normalized code used by LearnLocal language dropdowns."""
    if not language:
        return "en"
    value = language.strip()
    lowered = value.lower()
    if lowered in _LANGUAGE_ALIASES:
        return _LANGUAGE_ALIASES[lowered]
    if lowered == "zh tw":
        return "zh-tw"
    parts = lowered.replace("_", "-").split("-")
    primary = parts[0]
    if primary == "zh" and len(parts) > 1 and parts[1] == "tw":
        return "zh-tw"
    if primary in _REGIONAL_COLLAPSE:
        return primary
    return lowered.replace("_", "-")


def language_display_name(language: str | None) -> str:
    """Return a plain English display name for a language code."""
    code = normalize_language_code(language)
    return LANGUAGE_NAMES.get(code, language or "English")


def language_prompt_label(language: str | None) -> str:
    """
    Return an explicit model-facing language label.

    Example: "Pashto (...), language code ps. Use Pashto in Arabic script..."
    """
    code = normalize_language_code(language)
    name = LANGUAGE_NAMES.get(code, language or "English")
    native = _NATIVE_NAMES.get(code)
    label = f"{name} ({native})" if native else name
    script_rule = _SCRIPT_RULES.get(code)
    suffix = f" {script_rule}" if script_rule else ""
    return f"{label}, language code {code}.{suffix}"


def language_output_issue(text: str | None, language: str | None) -> str:
    """Return a short issue label when model output clearly drifted languages/scripts."""
    value = text or ""
    if not value.strip():
        return "the output was empty"
    if re.search(r"```|\\text\{|\\\(|\\\[|\$[^$\n]+\$", value):
        return "the output contains raw markdown or LaTeX"

    code = normalize_language_code(language)
    check = _SCRIPT_CHECKS.get(code)
    if not check:
        return ""

    required_pattern, disallowed_patterns = check
    formula_light = re.sub(r"\b[A-Z][A-Za-z]?\d*(?:[A-Z][A-Za-z]?\d*)*\b", " ", value)
    formula_light = re.sub(r"\b\d+(?:\.\d+)?\b", " ", formula_light)
    if not re.search(required_pattern, formula_light):
        return f"the output does not contain the expected script for {language_display_name(code)}"
    if code in {"si", "ta", "uk", "ps", "ru"} and re.search(
        r"\b[a-z]{3,}\b", formula_light
    ):
        return f"the output contains English or Latin-script words for {language_display_name(code)}"
    for pattern in disallowed_patterns:
        if re.search(pattern, formula_light):
            return f"the output mixes in an unrelated script for {language_display_name(code)}"
    return ""
