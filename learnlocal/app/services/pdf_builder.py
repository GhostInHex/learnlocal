"""app/services/pdf_builder.py — shared ReportLab PDF builders.

Extracted from the reportlab blocks in api/routes/feature1.py,
api/routes/translate.py, api/routes/teacher.py and api/routes/students.py.
The routes keep their URLs, filenames and Response headers; only the
reportlab document construction lives here. All builders return raw PDF
bytes and raise RuntimeError on failure (routes map that to HTTP 500).
"""

from __future__ import annotations

import html
import io
from pathlib import Path
from typing import Any

from loguru import logger

from app.core.text_formatting import normalize_ai_output

# Language code -> Noto script font file (superset of the per-route maps).
SCRIPT_FONT_FILES: dict[str, str] = {
    "ar": "NotoSansArabic-Regular.ttf",
    "fa": "NotoSansArabic-Regular.ttf",
    "ur": "NotoSansArabic-Regular.ttf",
    "he": "NotoSansArabic-Regular.ttf",
    "ta": "NotoSansTamil-Regular.ttf",
    "si": "NotoSansSinhala-Regular.ttf",
    "bn": "NotoSansBengali-Regular.ttf",
    "am": "NotoSansEthiopic-Regular.ttf",
    "ti": "NotoSansEthiopic-Regular.ttf",
    "hi": "NotoSansDevanagari-Regular.ttf",
    "mr": "NotoSansDevanagari-Regular.ttf",
    "ne": "NotoSansDevanagari-Regular.ttf",
    "my": "NotoSansMyanmar-Regular.ttf",
    "th": "NotoSansThai-Regular.ttf",
    "kn": "NotoSansKannada-Regular.ttf",
}

# Language code -> (reportlab family name, font file) for the weekly report.
SCRIPT_FONT_FAMILIES: dict[str, tuple[str, str]] = {
    "ar": ("NotoArabic", "NotoSansArabic-Regular.ttf"),
    "fa": ("NotoArabic", "NotoSansArabic-Regular.ttf"),
    "ur": ("NotoArabic", "NotoSansArabic-Regular.ttf"),
    "he": ("NotoArabic", "NotoSansArabic-Regular.ttf"),
    "ta": ("NotoTamil", "NotoSansTamil-Regular.ttf"),
    "si": ("NotoSinhala", "NotoSansSinhala-Regular.ttf"),
    "bn": ("NotoBengali", "NotoSansBengali-Regular.ttf"),
    "am": ("NotoEthiopic", "NotoSansEthiopic-Regular.ttf"),
    "ti": ("NotoEthiopic", "NotoSansEthiopic-Regular.ttf"),
    "hi": ("NotoDevanagari", "NotoSansDevanagari-Regular.ttf"),
    "mr": ("NotoDevanagari", "NotoSansDevanagari-Regular.ttf"),
    "ne": ("NotoDevanagari", "NotoSansDevanagari-Regular.ttf"),
    "my": ("NotoMyanmar", "NotoSansMyanmar-Regular.ttf"),
    "th": ("NotoThai", "NotoSansThai-Regular.ttf"),
    "kn": ("NotoKannada", "NotoSansKannada-Regular.ttf"),
}

RTL_LANGUAGES = {"ar", "fa", "ur", "he"}

HEADER_BLUE = "#2a8dbf"


class EmptyPdfError(RuntimeError):
    """Raised when ReportLab produces no bytes (routes map it to HTTP 500)."""


def fonts_dir() -> Path:
    """Resolve app/data/fonts regardless of caller location."""
    return Path(__file__).resolve().parents[1] / "data" / "fonts"


def try_register_font(font_name: str, font_path: Path) -> bool:
    """Register a TTF with reportlab; True when the file exists."""
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    try:
        if font_path.exists() and font_name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(font_name, str(font_path)))
        return font_path.exists()
    except Exception:
        logger.warning("Could not register PDF font: {}", font_path)
        return False


def resolve_base_fonts(fonts: Path) -> tuple[str, str]:
    """Return (base_font, bold_font), preferring NotoSans when available."""
    base_font, bold_font = "Helvetica", "Helvetica-Bold"
    if try_register_font("NotoSans", fonts / "NotoSans-Regular.ttf"):
        base_font = "NotoSans"
    if try_register_font("NotoSans-Bold", fonts / "NotoSans-Bold.ttf"):
        bold_font = "NotoSans-Bold"
    return base_font, bold_font


def resolve_script_font(fonts: Path, language: str, base_font: str) -> str:
    """Swap in the script font for `language` when its file exists."""
    script_file = SCRIPT_FONT_FILES.get(language)
    if script_file:
        script_font_name = f"NotoScript-{language}"
        if try_register_font(script_font_name, fonts / script_file):
            return script_font_name
    return base_font


def header_table(right_label: str, base_font: str, bold_font: str):
    """Standard blue LearnLocal banner header shared by all exports."""
    from reportlab.lib.colors import HexColor, white
    from reportlab.lib.enums import TA_RIGHT
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, Table, TableStyle

    table = Table(
        [
            [
                Paragraph(
                    "LearnLocal",
                    ParagraphStyle(
                        "header_left", fontName=bold_font, fontSize=10, textColor=white
                    ),
                ),
                Paragraph(
                    right_label,
                    ParagraphStyle(
                        "header_right",
                        fontName=base_font,
                        fontSize=10,
                        textColor=white,
                        alignment=TA_RIGHT,
                    ),
                ),
            ]
        ],
        colWidths=[83 * mm, 83 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), HexColor(HEADER_BLUE)),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (0, -1), 8),
                ("RIGHTPADDING", (-1, 0), (-1, -1), 8),
            ]
        )
    )
    return table


def build_translation_pdf(
    *,
    translated_text: str,
    doc_title: str,
    subtitle: str,
    student_name: str,
    target_language: str,
) -> bytes:
    """Translated-material PDF (Feature 1). Returns raw PDF bytes."""
    from reportlab.lib.colors import HexColor, white
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        HRFlowable,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    translated_text = normalize_ai_output(translated_text)
    fonts = fonts_dir()
    base_font, bold_font = resolve_base_fonts(fonts)
    base_font = resolve_script_font(fonts, target_language, base_font)

    is_rtl = target_language in RTL_LANGUAGES
    text_align = TA_RIGHT if is_rtl else TA_LEFT
    safe_title = html.escape(doc_title)
    safe_subtitle = html.escape(subtitle)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title=f"LearnLocal Translation - {student_name}",
        author="LearnLocal",
    )

    header_data = [
        [
            Paragraph(
                "LearnLocal",
                ParagraphStyle(
                    "header_left",
                    fontName=bold_font,
                    fontSize=10,
                    textColor=white,
                ),
            ),
            Paragraph(
                "Translated Material",
                ParagraphStyle(
                    "header_right",
                    fontName=base_font,
                    fontSize=10,
                    textColor=white,
                    alignment=TA_RIGHT,
                ),
            ),
        ]
    ]
    header_table_obj = Table(header_data, colWidths=[83 * mm, 83 * mm])
    header_table_obj.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), HexColor("#2a8dbf")),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (0, -1), 8),
                ("RIGHTPADDING", (-1, 0), (-1, -1), 8),
            ]
        )
    )

    title_style = ParagraphStyle(
        "title",
        fontName=bold_font,
        fontSize=22,
        leading=28,
        textColor=HexColor("#202124"),
        spaceAfter=5,
        alignment=text_align,
    )
    subtitle_style = ParagraphStyle(
        "subtitle",
        fontName=base_font,
        fontSize=10,
        leading=15,
        textColor=HexColor("#5f6368"),
        spaceAfter=14,
        alignment=text_align,
    )
    body_style = ParagraphStyle(
        "body",
        fontName=base_font,
        fontSize=11,
        leading=19,
        textColor=HexColor("#202124"),
        spaceAfter=7,
        alignment=text_align,
    )
    heading_style = ParagraphStyle(
        "heading",
        fontName=bold_font,
        fontSize=13,
        leading=18,
        textColor=HexColor("#202124"),
        spaceBefore=10,
        spaceAfter=4,
        alignment=text_align,
    )
    footer_style = ParagraphStyle(
        "footer",
        fontName=base_font,
        fontSize=8,
        textColor=HexColor("#9aa0a6"),
        alignment=TA_CENTER,
    )

    story = [
        header_table_obj,
        Spacer(1, 6 * mm),
        Paragraph(safe_title, title_style),
        Paragraph(safe_subtitle, subtitle_style),
        HRFlowable(
            width="100%", thickness=1, color=HexColor("#dadce0"), spaceAfter=6 * mm
        ),
    ]

    paragraphs = [p.strip() for p in translated_text.splitlines() if p.strip()]
    if not paragraphs:
        paragraphs = [translated_text.strip()]
    for paragraph in paragraphs:
        safe = html.escape(paragraph)
        if paragraph.startswith("##"):
            story.append(
                Paragraph(html.escape(paragraph.lstrip("#").strip()), heading_style)
            )
        else:
            story.append(Paragraph(safe, body_style))

    story.extend(
        [
            Spacer(1, 8 * mm),
            HRFlowable(
                width="100%",
                thickness=1,
                color=HexColor("#dadce0"),
                spaceBefore=4 * mm,
                spaceAfter=3 * mm,
            ),
            Paragraph("Generated by LearnLocal", footer_style),
        ]
    )
    doc.build(story)
    pdf_data = buffer.getvalue()
    if not pdf_data:
        raise RuntimeError("ReportLab produced an empty PDF.")
    return pdf_data


def build_notes_pdf(
    *,
    title: str,
    content_text: str,
    content_type: str,
    target_language: str,
    student: dict,
    lang_display: str | None = None,
) -> bytes:
    """Study-notes / transcript PDF (Feature 2). Returns raw PDF bytes."""
    from reportlab.lib.colors import HexColor
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        HRFlowable,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        TableStyle,
    )

    from app.core.text_formatting import sanitize_display_name

    content_text = normalize_ai_output(content_text)
    fonts = fonts_dir()
    base_font, bold_font = resolve_base_fonts(fonts)
    base_font = resolve_script_font(fonts, target_language, base_font)

    is_rtl = target_language in RTL_LANGUAGES
    text_align = TA_RIGHT if is_rtl else TA_LEFT

    if lang_display is None:
        from app.core.languages import language_display_name

        lang_display = language_display_name(target_language)
    student_name = sanitize_display_name(student.get("name"))
    grade = str(student.get("grade_level") or "").strip()
    subtitle_parts = [f"Student: {student_name}"]
    if grade:
        subtitle_parts.append(f"Grade {grade}")
    subtitle_parts.append(f"Language: {lang_display}")
    subtitle = " | ".join(subtitle_parts)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title=f"LearnLocal Notes - {student_name}",
        author="LearnLocal",
    )

    header_table_obj = header_table(
        "Study Notes" if content_type == "notes" else "Class Transcript",
        base_font,
        bold_font,
    )

    title_style = ParagraphStyle(
        "title",
        fontName=bold_font,
        fontSize=22,
        leading=28,
        textColor=HexColor("#202124"),
        spaceAfter=5,
        alignment=text_align,
    )
    subtitle_style = ParagraphStyle(
        "subtitle",
        fontName=base_font,
        fontSize=10,
        leading=15,
        textColor=HexColor("#5f6368"),
        spaceAfter=14,
        alignment=text_align,
    )
    body_style = ParagraphStyle(
        "body",
        fontName=base_font,
        fontSize=11,
        leading=19,
        textColor=HexColor("#202124"),
        spaceAfter=6,
        alignment=text_align,
    )
    heading_style = ParagraphStyle(
        "heading",
        fontName=bold_font,
        fontSize=13,
        leading=18,
        textColor=HexColor("#202124"),
        spaceBefore=10,
        spaceAfter=4,
        alignment=text_align,
    )
    bullet_style = ParagraphStyle(
        "bullet",
        fontName=base_font,
        fontSize=11,
        leading=18,
        textColor=HexColor("#202124"),
        leftIndent=14,
        spaceAfter=3,
        alignment=text_align,
    )
    footer_style = ParagraphStyle(
        "footer",
        fontName=base_font,
        fontSize=8,
        textColor=HexColor("#9aa0a6"),
        alignment=TA_CENTER,
    )

    story = [
        header_table_obj,
        Spacer(1, 6 * mm),
        Paragraph(html.escape(title), title_style),
        Paragraph(html.escape(subtitle), subtitle_style),
        HRFlowable(
            width="100%", thickness=1, color=HexColor("#dadce0"), spaceAfter=6 * mm
        ),
    ]

    if content_type == "notes":
        for line in content_text.splitlines():
            line = line.rstrip()
            if not line:
                story.append(Spacer(1, 3 * mm))
            elif line.startswith("## "):
                story.append(Paragraph(html.escape(line[3:]), heading_style))
            elif line.startswith("# "):
                story.append(Paragraph(html.escape(line[2:]), heading_style))
            elif line.startswith(("- ", "* ")):
                story.append(
                    Paragraph(f"&#8226; {html.escape(line[2:])}", bullet_style)
                )
            else:
                story.append(Paragraph(html.escape(line), body_style))
    else:
        for para in content_text.split("\n\n"):
            para = para.strip()
            if para:
                story.append(Paragraph(html.escape(para), body_style))

    story.extend(
        [
            Spacer(1, 8 * mm),
            HRFlowable(
                width="100%",
                thickness=1,
                color=HexColor("#dadce0"),
                spaceBefore=4 * mm,
                spaceAfter=3 * mm,
            ),
            Paragraph("Generated by LearnLocal", footer_style),
        ]
    )

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    if not pdf_bytes:
        raise EmptyPdfError("PDF could not be generated.")
    return pdf_bytes


def build_report_card_pdf(data: dict, language: str) -> bytes:
    """One-page parent report card. Renders in the student's script."""
    from reportlab.lib.colors import HexColor, white
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        HRFlowable,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    fonts = fonts_dir()
    base_font, bold_font = resolve_base_fonts(fonts)
    base_font = resolve_script_font(fonts, language, base_font)

    rtl = language in RTL_LANGUAGES
    align = TA_RIGHT if rtl else TA_LEFT
    esc = html.escape

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title=f"LearnLocal Report Card - {data['name']}",
        author="LearnLocal",
    )
    title_s = ParagraphStyle(
        "rc-title",
        fontName=bold_font,
        fontSize=22,
        leading=28,
        textColor=HexColor("#202124"),
        spaceAfter=4,
        alignment=align,
    )
    sub_s = ParagraphStyle(
        "rc-sub",
        fontName=base_font,
        fontSize=11,
        leading=16,
        textColor=HexColor("#5f6368"),
        spaceAfter=6,
        alignment=align,
    )
    head_s = ParagraphStyle(
        "rc-head",
        fontName=bold_font,
        fontSize=13,
        leading=18,
        textColor=HexColor("#202124"),
        spaceBefore=10,
        spaceAfter=4,
        alignment=align,
    )
    body_s = ParagraphStyle(
        "rc-body",
        fontName=base_font,
        fontSize=11,
        leading=17,
        textColor=HexColor("#202124"),
        spaceAfter=3,
        alignment=align,
    )
    foot_s = ParagraphStyle(
        "rc-foot",
        fontName=base_font,
        fontSize=9,
        leading=13,
        textColor=HexColor("#9aa0a6"),
        alignment=TA_CENTER,
    )

    header = Table(
        [
            [
                Paragraph(
                    "LearnLocal",
                    ParagraphStyle(
                        "rch", fontName=bold_font, fontSize=10, textColor=white
                    ),
                ),
                Paragraph(
                    "Report Card",
                    ParagraphStyle(
                        "rch2",
                        fontName=base_font,
                        fontSize=10,
                        textColor=white,
                        alignment=TA_RIGHT,
                    ),
                ),
            ]
        ],
        colWidths=[83 * mm, 83 * mm],
    )
    header.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), HexColor("#2a8dbf")),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (0, -1), 8),
                ("RIGHTPADDING", (-1, 0), (-1, -1), 8),
            ]
        )
    )

    story = [
        header,
        Spacer(1, 6 * mm),
        Paragraph(esc(data["name"]), title_s),
        Paragraph(
            esc(f"Grade {data['grade_level']}  ·  Week: {data['week_range']}"), sub_s
        ),
        HRFlowable(
            width="100%", thickness=1, color=HexColor("#dadce0"), spaceAfter=6 * mm
        ),
    ]
    if not data["has_data"]:
        story.append(
            Paragraph(
                esc(
                    "Not enough data yet — here's what we're working on. "
                    f"{data['practice_line']}"
                ),
                body_s,
            )
        )
    else:
        story.append(Paragraph("Strong this week", head_s))
        for t in data["top_topics"]:
            story.append(
                Paragraph(esc(f"• {t['topic']} — {round(t['mastery'] * 100)}%"), body_s)
            )
        story.append(Paragraph("Focus next", head_s))
        for t in data["focus_topics"]:
            story.append(
                Paragraph(esc(f"• {t['topic']} — {round(t['mastery'] * 100)}%"), body_s)
            )
        story.append(Paragraph("Practice at home", head_s))
        story.append(Paragraph(esc(data["practice_line"]), body_s))
    story += [
        Spacer(1, 10 * mm),
        Paragraph("LearnLocal · offline classroom report", foot_s),
    ]

    doc.build(story)
    return buf.getvalue()


def build_weekly_class_report_pdf(
    *,
    week_label: str,
    master_lang_code: str,
    master_lang_name: str,
    students: list[dict[str, Any]],
    ai_summary: str = "",
) -> bytes:
    """Weekly class report PDF for the teacher dashboard."""
    from datetime import datetime

    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        KeepTogether,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    from app.core.text_formatting import sanitize_display_name

    fonts = fonts_dir()
    script_family, script_file = SCRIPT_FONT_FAMILIES.get(
        master_lang_code, ("NotoSans", "NotoSans-Regular.ttf")
    )

    _registered: set[str] = set()

    def _try_register(name: str, filename: str) -> bool:
        if name in _registered:
            return True
        p = fonts / filename
        if not p.exists():
            return False
        try:
            from reportlab.pdfbase import pdfmetrics
            from reportlab.pdfbase.ttfonts import TTFont

            pdfmetrics.registerFont(TTFont(name, str(p)))
            _registered.add(name)
            return True
        except Exception:
            return False

    _try_register("NotoSans", "NotoSans-Regular.ttf")
    _try_register("NotoSans-Bold", "NotoSans-Bold.ttf")
    _try_register(script_family, script_file)

    body_font = (
        script_family
        if script_family in _registered
        else ("NotoSans" if "NotoSans" in _registered else "Helvetica")
    )
    bold_font = "NotoSans-Bold" if "NotoSans-Bold" in _registered else "Helvetica-Bold"

    BLUE = colors.HexColor("#2a8dbf")
    LIGHT_GREY = colors.HexColor("#f8f9fa")
    BORDER = colors.HexColor("#dadce0")
    TEXT_MUTED = colors.HexColor("#5f6368")
    TEXT_MAIN = colors.HexColor("#202124")

    def _mc(v: float | None) -> colors.HexColor:
        if v is None:
            return colors.HexColor("#AAAAAA")
        return (
            colors.HexColor("#E24B4A")
            if v < 0.40
            else colors.HexColor("#EF9F27")
            if v < 0.75
            else colors.HexColor("#639922")
        )

    ALERT_LABELS = {
        "inactive_3_days": "Inactive 3+ days",
        "stuck_on_topic": "Stuck on topic",
        "level_dropped": "Level dropped",
    }

    total = len(students)
    alert_count = sum(1 for s in students if s.get("alerts"))
    avg_mastery = (
        sum(s.get("mastery_avg", 0) for s in students) / total if total else 0
    )

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )
    W = A4[0] - 36 * mm  # usable width

    story: list = []

    # Banner
    banner_data = [["LearnLocal — Weekly Class Report"]]
    banner_tbl = Table(banner_data, colWidths=[W])
    banner_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BLUE),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.white),
                ("FONTNAME", (0, 0), (-1, -1), bold_font),
                ("FONTSIZE", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(banner_tbl)
    story.append(Spacer(1, 10))

    # Week heading + metadata
    story.append(
        Paragraph(
            week_label,
            ParagraphStyle(
                "h1", fontName=bold_font, fontSize=17, textColor=TEXT_MAIN, spaceAfter=4
            ),
        )
    )
    story.append(
        Paragraph(
            f"Report language: {master_lang_name} &nbsp;|&nbsp; Generated by LearnLocal powered by Gemma 4",
            ParagraphStyle(
                "meta",
                fontName=body_font,
                fontSize=8.5,
                textColor=TEXT_MUTED,
                spaceAfter=10,
            ),
        )
    )

    # AI summary box
    if ai_summary:
        summary_data = [
            [
                Paragraph(
                    ai_summary,
                    ParagraphStyle(
                        "summary",
                        fontName=body_font,
                        fontSize=10,
                        leading=15,
                        textColor=TEXT_MAIN,
                    ),
                )
            ]
        ]
        summary_tbl = Table(summary_data, colWidths=[W - 10])
        summary_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), LIGHT_GREY),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ("LINEAFTER", (0, 0), (0, -1), 4, BLUE),
                    ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ]
            )
        )
        story.append(summary_tbl)
        story.append(Spacer(1, 10))

    # Metrics row
    alert_col = (
        colors.HexColor("#EF9F27") if alert_count > 0 else colors.HexColor("#639922")
    )
    metrics_data = [
        [
            Paragraph(
                f"<font size='17' color='#2a8dbf'><b>{total}</b></font><br/><font size='7' color='#5f6368'>Students</font>",
                ParagraphStyle("m", fontName=body_font, leading=18, alignment=1),
            ),
            Paragraph(
                f"<font size='17'><b>{alert_count}</b></font><br/><font size='7' color='#5f6368'>Flagged</font>",
                ParagraphStyle(
                    "m",
                    fontName=body_font,
                    leading=18,
                    alignment=1,
                    textColor=alert_col,
                ),
            ),
            Paragraph(
                f"<font size='17'><b>{avg_mastery:.0%}</b></font><br/><font size='7' color='#5f6368'>Class Avg Mastery</font>",
                ParagraphStyle(
                    "m",
                    fontName=body_font,
                    leading=18,
                    alignment=1,
                    textColor=_mc(avg_mastery),
                ),
            ),
        ]
    ]
    metrics_tbl = Table(metrics_data, colWidths=[W / 3] * 3)
    metrics_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), LIGHT_GREY),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    story.append(metrics_tbl)
    story.append(Spacer(1, 12))

    # Student cards
    for s in students:
        # Sanitized: legacy rows may predate signup-time cleaning, and this
        # lands inside ReportLab Paragraph markup.
        name = sanitize_display_name(s.get("name"))
        avg = s.get("mastery_avg") or 0
        grade = str(s.get("grade_level", "—"))
        lang = str(s.get("language", "—")).upper()
        la = s.get("last_active") or ""
        if la:
            try:
                from datetime import UTC

                ts = datetime.fromisoformat(la)
                if ts.tzinfo is None:
                    ts = ts.replace(tzinfo=UTC)
                days_ago = (datetime.now(UTC) - ts).days
                la = "Today" if days_ago == 0 else f"{days_ago}d ago"
            except Exception:
                la = la[:10]
        else:
            la = "—"

        alert_texts = [ALERT_LABELS.get(a, a) for a in s.get("alerts", [])]
        alert_str = "  ".join(f"[{t}]" for t in alert_texts)

        header_left = Paragraph(
            f"<b>{name}</b>  <font size='8' color='#5f6368'>Grade {grade} · {lang}</font>"
            + (
                f"<br/><font size='8' color='#dc2626'>{alert_str}</font>"
                if alert_str
                else ""
            ),
            ParagraphStyle("sh", fontName=body_font, fontSize=10, leading=14),
        )
        header_right = Paragraph(
            f"<font size='14'><b>{avg:.0%}</b></font><br/><font size='7.5' color='#5f6368'>Last active: {la}</font>",
            ParagraphStyle(
                "sr",
                fontName=body_font,
                fontSize=8.5,
                leading=13,
                alignment=2,
                textColor=_mc(avg),
            ),
        )
        header_row = Table(
            [[header_left, header_right]], colWidths=[W * 0.72, W * 0.28]
        )
        header_row.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )

        card_items: list = [header_row]
        mastery_list = s.get("mastery_summary", [])
        if mastery_list:
            topic_header = [
                Paragraph(
                    "<b>Topic</b>",
                    ParagraphStyle(
                        "th", fontName=bold_font, fontSize=8, textColor=TEXT_MUTED
                    ),
                ),
                Paragraph(
                    "<b>Mastery</b>",
                    ParagraphStyle(
                        "th",
                        fontName=bold_font,
                        fontSize=8,
                        textColor=TEXT_MUTED,
                        alignment=1,
                    ),
                ),
                Paragraph(
                    "<b>Level</b>",
                    ParagraphStyle(
                        "th",
                        fontName=bold_font,
                        fontSize=8,
                        textColor=TEXT_MUTED,
                        alignment=1,
                    ),
                ),
            ]
            topic_rows_data = [topic_header] + [
                [
                    Paragraph(
                        m["topic"],
                        ParagraphStyle("td", fontName=body_font, fontSize=8.5),
                    ),
                    Paragraph(
                        f"<b>{m['mastery']:.0%}</b>",
                        ParagraphStyle(
                            "td",
                            fontName=bold_font,
                            fontSize=8.5,
                            alignment=1,
                            textColor=_mc(m["mastery"]),
                        ),
                    ),
                    Paragraph(
                        m["level"],
                        ParagraphStyle(
                            "td",
                            fontName=body_font,
                            fontSize=8,
                            alignment=1,
                            textColor=TEXT_MUTED,
                        ),
                    ),
                ]
                for m in mastery_list
            ]
            topic_tbl = Table(topic_rows_data, colWidths=[W * 0.55, W * 0.22, W * 0.23])
            topic_tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f3f4")),
                        ("INNERGRID", (0, 0), (-1, -1), 0.25, BORDER),
                        ("BOX", (0, 0), (-1, -1), 0.25, BORDER),
                        ("TOPPADDING", (0, 0), (-1, -1), 3),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                        ("LEFTPADDING", (0, 0), (-1, -1), 5),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            card_items.append(topic_tbl)

        card_wrapper = Table([[item] for item in card_items], colWidths=[W - 20])
        card_wrapper.setStyle(
            TableStyle(
                [
                    ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.append(KeepTogether([card_wrapper, Spacer(1, 8)]))

    # Footer
    story.append(Spacer(1, 10))
    story.append(
        Paragraph(
            "LearnLocal",
            ParagraphStyle(
                "footer",
                fontName=body_font,
                fontSize=7.5,
                textColor=TEXT_MUTED,
                alignment=1,
                borderPad=0,
                borderWidth=0.5,
                borderColor=BORDER,
                spaceBefore=6,
            ),
        )
    )

    try:
        doc.build(story)
    except Exception as exc:
        logger.error("reportlab PDF build error: {}", exc)
        raise RuntimeError(f"PDF could not be created: {exc}") from exc

    return buf.getvalue()
