from pathlib import Path
import re

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH


ROOT = Path("/Users/meigui99/Desktop/data-security-platform/paper")
SOURCE = ROOT / "111_revised_source.md"
TEMPLATE = Path("/Users/meigui99/Desktop/111.docx")
OUTPUT = ROOT / "111_修改版.docx"


def parse_blocks(text: str):
    blocks = []

    for raw_line in text.splitlines():
        line = raw_line.rstrip()
        stripped = line.strip()

        if not stripped:
            continue

        if stripped == "---":
            continue

        if stripped.startswith("#### "):
            blocks.append({"type": "heading3", "text": stripped[5:].strip()})
        elif stripped.startswith("### "):
            blocks.append({"type": "heading2", "text": stripped[4:].strip()})
        elif stripped.startswith("## "):
            title = stripped[3:].strip()
            if title in {"摘要", "ABSTRACT", "参考文献"}:
                blocks.append({"type": "section_label", "text": title})
            else:
                blocks.append({"type": "heading1", "text": title})
        elif stripped.startswith("# "):
            blocks.append({"type": "title", "text": stripped[2:].strip()})
        else:
            blocks.append({"type": "paragraph", "text": stripped})

    return blocks


def apply_block(paragraph, block, styles):
    paragraph.clear()
    paragraph.text = block["text"]

    if block["type"] == "blank":
        paragraph.style = styles["normal"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        return

    if block["type"] == "title":
        paragraph.style = styles["normal"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if paragraph.runs:
            paragraph.runs[0].bold = True
        return

    if block["type"] == "section_label":
        paragraph.style = styles["normal"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if paragraph.runs:
            paragraph.runs[0].bold = True
        return

    if block["type"] == "heading1":
        paragraph.style = styles["h1"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        return

    if block["type"] == "heading2":
        paragraph.style = styles["h2"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        return

    if block["type"] == "heading3":
        paragraph.style = styles["h3"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        return

    if re.match(r"^\[\d+\]", block["text"]):
        paragraph.style = styles["plain"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    else:
        paragraph.style = styles["normal"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY


def main():
    source_text = SOURCE.read_text(encoding="utf-8")
    blocks = parse_blocks(source_text)

    doc = Document(str(TEMPLATE))
    start_index = next(i for i, p in enumerate(doc.paragraphs) if p.text.strip() == "摘要")

    styles = {
        "normal": doc.styles["Normal"],
        "h1": doc.styles["Heading 1"],
        "h2": doc.styles["Heading 2"],
        "h3": doc.styles["Heading 3"],
        "plain": doc.styles["Plain Text"] if "Plain Text" in [s.name for s in doc.styles] else doc.styles["Normal"],
    }

    if len(doc.paragraphs) - start_index < len(blocks):
        raise RuntimeError("模板剩余段落数量不足，无法安全回写内容。")

    for offset, block in enumerate(blocks):
        apply_block(doc.paragraphs[start_index + offset], block, styles)

    for idx in range(start_index + len(blocks), len(doc.paragraphs)):
        doc.paragraphs[idx].clear()
        doc.paragraphs[idx].text = ""
        doc.paragraphs[idx].style = styles["normal"]

    doc.save(str(OUTPUT))
    print(f"saved: {OUTPUT}")
    print(f"blocks: {len(blocks)}")


if __name__ == "__main__":
    main()
