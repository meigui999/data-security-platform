from pathlib import Path
import re

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Cm


WORKDIR = Path("/Users/meigui99/Desktop/data-security-platform")
SOURCE_DOCX = Path("/Users/meigui99/Downloads/第一版毕业论文 (1).docx")
CONTENT_MD = WORKDIR / "thesis_rewrite_content.md"
OUTPUT_DOCX = WORKDIR / "第一版毕业论文_按模板扩写修订版.docx"


def remove_paragraph(paragraph):
    p = paragraph._element
    p.getparent().remove(p)
    p._p = p._element = None


def clear_body_after_front_matter(doc: Document, keep_count: int = 12):
    for p in list(doc.paragraphs)[keep_count:]:
        remove_paragraph(p)


def set_run_fonts(run, east_asia: str, ascii_font: str = "Times New Roman", size: float | None = None, bold: bool | None = None):
    run.font.name = ascii_font
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    rfonts.set(qn("w:eastAsia"), east_asia)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold


def set_page_layout(doc: Document):
    section = doc.sections[0]
    section.top_margin = Cm(2.54)
    section.bottom_margin = Cm(2.54)
    section.left_margin = Cm(3.0)
    section.right_margin = Cm(2.5)


def set_default_styles(doc: Document):
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")
    normal.font.size = Pt(12)
    pf = normal.paragraph_format
    pf.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
    pf.space_after = Pt(0)
    pf.first_line_indent = Cm(0.74)

    for style_name, font_name, size, bold in [
        ("Heading 1", "黑体", 16, True),
        ("Heading 2", "黑体", 14, True),
        ("Heading 3", "黑体", 12, True),
    ]:
        style = doc.styles[style_name]
        style.font.name = "Times New Roman"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), font_name)
        style.font.size = Pt(size)
        style.font.bold = bold
        style.paragraph_format.first_line_indent = Cm(0)
        style.paragraph_format.line_spacing_rule = WD_LINE_SPACING.ONE_POINT_FIVE
        style.paragraph_format.space_before = Pt(6)
        style.paragraph_format.space_after = Pt(3)


def add_body_paragraph(doc: Document, text: str):
    p = doc.add_paragraph(style="Normal")
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    run = p.add_run(text)
    set_run_fonts(run, "宋体", size=12)
    return p


def add_title_paragraph(doc: Document, text: str):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent = Cm(0)
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(6)
    run = p.add_run(text)
    set_run_fonts(run, "黑体", size=16, bold=True)
    return p


def add_keyword_line(doc: Document, text: str):
    p = doc.add_paragraph(style="Normal")
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.first_line_indent = Cm(0)
    run = p.add_run(text)
    set_run_fonts(run, "宋体", size=12, bold=False)
    return p


def add_reference_paragraph(doc: Document, text: str):
    p = doc.add_paragraph(style="Normal")
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.first_line_indent = Cm(0)
    p.paragraph_format.left_indent = Cm(0)
    run = p.add_run(text)
    set_run_fonts(run, "宋体", size=12)
    return p


def add_page_break(doc: Document):
    p = doc.add_paragraph()
    run = p.add_run()
    run.add_break()


def add_heading(doc: Document, text: str, level: int):
    p = doc.add_paragraph(style=f"Heading {level}")
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run(text)
    if level == 1:
        set_run_fonts(run, "黑体", size=16, bold=True)
    elif level == 2:
        set_run_fonts(run, "黑体", size=14, bold=True)
    else:
        set_run_fonts(run, "黑体", size=12, bold=True)
    return p


def build_document():
    doc = Document(str(SOURCE_DOCX))
    set_page_layout(doc)
    set_default_styles(doc)
    clear_body_after_front_matter(doc, keep_count=12)

    lines = CONTENT_MD.read_text(encoding="utf-8").splitlines()
    after_abstract = False
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        if line.startswith("# "):
            text = line[2:].strip()
            if text == "面向中小企业的数据安全合规管理平台设计与实现":
                add_title_paragraph(doc, text)
            else:
                add_heading(doc, text, 1)
            if text == "ABSTRACT":
                after_abstract = True
            continue
        if line.startswith("## "):
            add_heading(doc, line[3:].strip(), 2)
            continue
        if line.startswith("### "):
            add_heading(doc, line[4:].strip(), 3)
            continue
        if line.startswith("关键词：") or line.startswith("Keywords:"):
            add_keyword_line(doc, line)
            continue
        if re.match(r"^\[\d+\]", line):
            add_reference_paragraph(doc, line)
            continue
        add_body_paragraph(doc, line)

    doc.save(str(OUTPUT_DOCX))
    print(OUTPUT_DOCX)


if __name__ == "__main__":
    build_document()
