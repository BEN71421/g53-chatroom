#!/usr/bin/env python3
"""把 doc/PWA-安装指引.md 排成 doc/PWA-安装指引.docx。

只依赖 python-docx；覆盖：标题、元信息框、目录（内部链接）、二级/三级标题、
段落行内加粗/行内代码/自动链接、无序/有序清单、复选框清单、表格、代码块、页脚页码。

用法（工作区根目录）：
    python tools/build-pwa-guide-docx.py
"""
from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.opc.constants import RELATIONSHIP_TYPE as RT

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "doc" / "PWA-安装指引.md"
OUT = ROOT / "doc" / "PWA-安装指引.docx"

CN_FONT = "微软雅黑"
LATIN_FONT = "Segoe UI"
CODE_FONT = "Consolas"

INK = "1C2541"
MUTED = "5E6985"
COBALT = "2F5FFF"
COBALT_DARK = "1B3DB5"
CORAL = "BF4C32"
CODE_TEXT = "1F2D5A"
LINE = "C9D2E8"
WARN_FILL = "FFF6EE"

PAGE_W_CM = 17.4  # A4 21cm - 左右各 1.8cm


# --------------------------------------------------------------------------
# 底层格式工具
# --------------------------------------------------------------------------
def fmt_run(run, size=None, color=None, bold=None, italic=None, name=LATIN_FONT, east=CN_FONT):
    run.font.name = name
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), name)
    rFonts.set(qn("w:hAnsi"), name)
    rFonts.set(qn("w:eastAsia"), east)
    rFonts.set(qn("w:cs"), name)
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = RGBColor.from_string(color)
    if bold is not None:
        run.font.bold = bold
    if italic is not None:
        run.font.italic = italic
    return run


def style_font(style, name=LATIN_FONT, east=CN_FONT, size=None, bold=None, color=None):
    rPr = style.element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    for attr in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        if rFonts.get(qn(attr)) is not None:
            del rFonts.attrib[qn(attr)]
    rFonts.set(qn("w:ascii"), name)
    rFonts.set(qn("w:hAnsi"), name)
    rFonts.set(qn("w:eastAsia"), east)
    rFonts.set(qn("w:cs"), name)
    if size is not None:
        style.font.size = Pt(size)
    if bold is not None:
        style.font.bold = bold
    if color is not None:
        style.font.color.rgb = RGBColor.from_string(color)


def shade_run(run, fill):
    rPr = run._element.get_or_add_rPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    rPr.append(shd)


def shade_cell(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    for old in tcPr.findall(qn("w:shd")):
        tcPr.remove(old)
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tcPr.append(shd)


def set_table_borders(table, color=LINE, sz=4, inside=True):
    tblPr = table._tbl.tblPr
    for old in tblPr.findall(qn("w:tblBorders")):
        tblPr.remove(old)
    borders = OxmlElement("w:tblBorders")
    edges = ["top", "left", "bottom", "right"]
    if inside:
        edges += ["insideH", "insideV"]
    for edge in edges:
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        borders.append(el)
    tblPr.append(borders)


def set_table_cell_margins(table, top=55, left=105, bottom=55, right=105):
    tblPr = table._tbl.tblPr
    for old in tblPr.findall(qn("w:tblCellMar")):
        tblPr.remove(old)
    mar = OxmlElement("w:tblCellMar")
    for side, w in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        el = OxmlElement(f"w:{side}")
        el.set(qn("w:w"), str(w))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tblPr.append(mar)


def set_table_width(table, width_cm):
    tblPr = table._tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:type"), "dxa")
    tblW.set(qn("w:w"), str(int(width_cm * 567)))


def no_split_row(row, header=False):
    trPr = row._tr.get_or_add_trPr()
    cant = OxmlElement("w:cantSplit")
    cant.set(qn("w:val"), "true")
    trPr.append(cant)
    if header:
        th = OxmlElement("w:tblHeader")
        th.set(qn("w:val"), "true")
        trPr.append(th)


def add_bookmark(paragraph, name, bid):
    start = OxmlElement("w:bookmarkStart")
    start.set(qn("w:id"), str(bid))
    start.set(qn("w:name"), name)
    end = OxmlElement("w:bookmarkEnd")
    end.set(qn("w:id"), str(bid))
    paragraph._p.append(start)
    return end


# --------------------------------------------------------------------------
# 行内文本：`code`、**粗体**、<https://...>
# --------------------------------------------------------------------------
INLINE_RE = re.compile(r"`(?P<code>[^`]+)`|\*\*(?P<bold>.+?)\*\*|<(?P<link>https?://[^>\s]+)>")


def add_hyperlink(paragraph, url, text, size=10.5, color=COBALT_DARK, bold=False, underline=True):
    r_id = paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True)
    hl = OxmlElement("w:hyperlink")
    hl.set(qn("r:id"), r_id)
    run = paragraph.add_run(text)
    fmt_run(run, size=size, color=color, bold=bold)
    run.font.underline = underline
    hl.append(run._r)
    paragraph._p.append(hl)


def add_inline(paragraph, text, size=10.5, color=INK, bold=False, link_color=COBALT_DARK):
    pos = 0
    for m in INLINE_RE.finditer(text):
        if m.start() > pos:
            run = paragraph.add_run(text[pos:m.start()])
            fmt_run(run, size=size, color=color, bold=bold)
        if m.group("code") is not None:
            run = paragraph.add_run(m.group("code"))
            fmt_run(run, size=size - 0.5, color=COBALT_DARK, bold=False, name=CODE_FONT, east=CN_FONT)
            shade_run(run, "EEF2FA")
        elif m.group("bold") is not None:
            run = paragraph.add_run(m.group("bold"))
            fmt_run(run, size=size, color=color, bold=True)
        else:
            url = m.group("link")
            add_hyperlink(paragraph, url, url, size=size, color=link_color, bold=False, underline=True)
        pos = m.end()
    if pos < len(text):
        run = paragraph.add_run(text[pos:])
        fmt_run(run, size=size, color=color, bold=bold)


# --------------------------------------------------------------------------
# 文档与样式
# --------------------------------------------------------------------------
def build_document():
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.top_margin = Cm(2.0)
    sec.bottom_margin = Cm(1.9)
    sec.left_margin = Cm(1.8)
    sec.right_margin = Cm(1.8)
    sec.header_distance = Cm(1.0)
    sec.footer_distance = Cm(1.0)

    normal = doc.styles["Normal"]
    style_font(normal, size=10.5, color=INK)
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.line_spacing = 1.6

    h1 = doc.styles["Heading 1"]
    style_font(h1, size=17, bold=True, color=COBALT_DARK)
    h1.font.italic = False
    h1.paragraph_format.space_before = Pt(16)
    h1.paragraph_format.space_after = Pt(7)
    h1.paragraph_format.line_spacing = 1.25
    h1.paragraph_format.keep_with_next = True

    h2 = doc.styles["Heading 2"]
    style_font(h2, size=13, bold=True, color=INK)
    h2.font.italic = False
    h2.paragraph_format.space_before = Pt(11)
    h2.paragraph_format.space_after = Pt(4)
    h2.paragraph_format.line_spacing = 1.3
    h2.paragraph_format.keep_with_next = True

    for sname in ("List Bullet", "List Bullet 2", "List Bullet 3"):
        try:
            st = doc.styles[sname]
            style_font(st, size=10.5, color=INK)
            st.paragraph_format.line_spacing = 1.55
            st.paragraph_format.space_after = Pt(3)
        except KeyError:
            pass

    doc.core_properties.title = "五三聊天室 · PWA 安装指引"
    doc.core_properties.author = "53 公司"
    doc.core_properties.subject = "iPhone / iPad / Mac / Windows / 华为鸿蒙 / 安卓全平台 PWA 安装指南"
    doc.core_properties.language = "zh-CN"
    doc.core_properties.keywords = "PWA, 五三聊天室, 安装指引, 主屏幕, 华为, 鸿蒙, Safari"

    add_footer(sec)
    return doc


def add_footer(section):
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(0)

    run = p.add_run("五三聊天室 · PWA 安装指引　|　第 ")
    fmt_run(run, size=8.5, color=MUTED)
    add_page_field(p, " PAGE ")
    run = p.add_run(" 页 / 共 ")
    fmt_run(run, size=8.5, color=MUTED)
    add_page_field(p, " NUMPAGES ")
    run = p.add_run(" 页")
    fmt_run(run, size=8.5, color=MUTED)


def add_page_field(paragraph, instr):
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), instr)
    run = paragraph.add_run("1")
    fmt_run(run, size=8.5, color=MUTED)
    fld.append(run._r)
    paragraph._p.append(fld)


# --------------------------------------------------------------------------
# 块级渲染
# --------------------------------------------------------------------------
def add_cover(doc, title, meta_lines, toc_entries):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(26)
    p.paragraph_format.space_after = Pt(8)
    run = p.add_run("53 公司 · 使用指南")
    fmt_run(run, size=10.5, color=CORAL, bold=True)
    rPr = run._element.get_or_add_rPr()
    spacing = OxmlElement("w:spacing")
    spacing.set(qn("w:val"), "40")
    rPr.append(spacing)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.2
    run = p.add_run(title)
    fmt_run(run, size=25, color=INK, bold=True)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(16)
    run = p.add_run("把聊天室装进你的主屏幕 · 全平台 PWA 安装指引")
    fmt_run(run, size=12.5, color=COBALT_DARK, bold=True)

    # 元信息框
    meta = doc.add_table(rows=1, cols=1)
    meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta.autofit = False
    set_table_width(meta, PAGE_W_CM)
    set_table_borders(meta, color="DED6C6", sz=6, inside=False)
    set_table_cell_margins(meta, top=130, left=180, bottom=130, right=180)
    cell = meta.cell(0, 0)
    cell.width = Cm(PAGE_W_CM)
    shade_cell(cell, "F8F4EB")
    first = True
    for line in meta_lines:
        p = cell.paragraphs[0] if first else cell.add_paragraph()
        first = False
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.55
        if "：" in line:
            key, rest = line.split("：", 1)
            key = re.sub(r"[*`]", "", key)
            run = p.add_run(key + "：")
            fmt_run(run, size=9.3, color=INK, bold=True)
            add_inline(p, rest, size=9.3, color=MUTED)
        else:
            add_inline(p, line, size=9.3, color=MUTED)

    spacer(doc, 12)

    # 目录
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(7)
    run = p.add_run("目录")
    fmt_run(run, size=11.5, color=COBALT_DARK, bold=True)

    for idx, (anchor, text) in enumerate(toc_entries):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.line_spacing = 1.35
        add_internal_link(p, anchor, text, size=10.5)
    doc.add_page_break()


def add_internal_link(paragraph, anchor, text, size=10.5):
    hl = OxmlElement("w:hyperlink")
    hl.set(qn("w:anchor"), anchor)
    run = paragraph.add_run(text)
    fmt_run(run, size=size, color=INK, bold=False)
    hl.append(run._r)
    paragraph._p.append(hl)


def spacer(doc, pt=4):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(pt)
    p.paragraph_format.line_spacing = 1.0
    run = p.add_run("")
    run.font.size = Pt(2)
    return p


def add_heading(doc, text, level, bookmark=None, bid=0):
    style = "Heading 1" if level == 1 else "Heading 2"
    p = doc.add_paragraph(style=style)
    end = None
    if bookmark:
        end = add_bookmark(p, bookmark, bid)
    size = 17 if level == 1 else 13
    color = COBALT_DARK if level == 1 else INK
    add_inline(p, text, size=size, color=color, bold=True)
    if end is not None:
        p._p.append(end)
    if level == 1:
        # 标题下的细分隔线
        pPr = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "6")
        bottom.set(qn("w:space"), "4")
        bottom.set(qn("w:color"), "D5DDF3")
        pBdr.append(bottom)
        pPr.append(pBdr)
    return p


def add_paragraph(doc, text):
    p = doc.add_paragraph()
    add_inline(p, text)
    return p


def add_bullet(doc, text, level=1, checkbox=False):
    if checkbox:
        p = doc.add_paragraph()
        pf = p.paragraph_format
        pf.left_indent = Cm(0.78)
        pf.first_line_indent = Cm(-0.78)
        pf.space_after = Pt(3)
        pf.line_spacing = 1.55
        run = p.add_run("☐ ")
        fmt_run(run, size=12, color=COBALT_DARK, bold=True)
        add_inline(p, text)
        return p
    style = "List Bullet" if level <= 1 else f"List Bullet {min(level, 3)}"
    p = doc.add_paragraph(style=style)
    add_inline(p, text)
    return p


def add_numbered(doc, number, text):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(0.78)
    pf.first_line_indent = Cm(-0.78)
    pf.space_after = Pt(4)
    pf.line_spacing = 1.55
    run = p.add_run(f"{number}. ")
    fmt_run(run, size=10.5, color=COBALT_DARK, bold=True)
    add_inline(p, text)
    return p


def disp_len(s):
    s = re.sub(r"[`*]", "", s)
    return sum(2 if ord(ch) > 127 else 1 for ch in s)


def column_widths(rows, ncol, total=PAGE_W_CM):
    weights = []
    for c in range(ncol):
        vals = [disp_len(row[c]) for row in rows]
        mx = max(vals)
        avg = sum(vals) / len(vals)
        weights.append(min(max(0.55 * mx + 0.45 * avg, 6), 42))
    s = sum(weights)
    widths = [total * w / s for w in weights]
    min_w = 1.95
    for _ in range(5):
        fixed = [i for i, w in enumerate(widths) if w <= min_w]
        if not fixed:
            break
        free = [i for i in range(ncol) if i not in fixed]
        remain = total - min_w * len(fixed)
        free_sum = sum(weights[i] for i in free) or 1
        for i in free:
            widths[i] = remain * weights[i] / free_sum
        for i in fixed:
            widths[i] = min_w
    return widths


def add_table(doc, raw_rows):
    header = raw_rows[0]
    data = raw_rows[2:] if len(raw_rows) > 2 else []
    ncol = len(header)
    rows = [header] + data
    widths = column_widths(rows, ncol)

    table = doc.add_table(rows=1 + len(data), cols=ncol)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.style = doc.styles["Table Grid"]
    set_table_width(table, PAGE_W_CM)
    set_table_borders(table, color=LINE, sz=4, inside=True)
    set_table_cell_margins(table, top=55, left=105, bottom=55, right=105)

    # 表头
    hrow = table.rows[0]
    no_split_row(hrow, header=True)
    for j, text in enumerate(header):
        cell = hrow.cells[j]
        cell.width = Cm(widths[j])
        shade_cell(cell, COBALT_DARK)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.3
        add_inline(p, text, size=9.3, color="FFFFFF", bold=True, link_color="FFFFFF")

    for i, row in enumerate(data):
        tr = table.rows[i + 1]
        no_split_row(tr)
        for j in range(ncol):
            text = row[j] if j < len(row) else ""
            cell = tr.cells[j]
            cell.width = Cm(widths[j])
            shade_cell(cell, "F5F7FC" if i % 2 == 1 else "FFFFFF")
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.38
            add_inline(p, text, size=9, color=INK, bold=(j == 0))
    spacer(doc, 5)
    return table


def add_code_block(doc, code_lines):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_width(table, PAGE_W_CM)
    set_table_borders(table, color="D6DDEA", sz=4, inside=False)
    set_table_cell_margins(table, top=110, left=160, bottom=110, right=140)
    row = table.rows[0]
    no_split_row(row)
    cell = row.cells[0]
    cell.width = Cm(PAGE_W_CM)
    shade_cell(cell, "F5F7FB")
    first = True
    for line in code_lines:
        p = cell.paragraphs[0] if first else cell.add_paragraph()
        first = False
        pf = p.paragraph_format
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)
        pf.line_spacing = 1.12
        run = p.add_run(line if line else " ")
        fmt_run(run, size=8.6, color=CODE_TEXT, name=CODE_FONT, east=CN_FONT)
    spacer(doc, 6)


# --------------------------------------------------------------------------
# 解析 Markdown
# --------------------------------------------------------------------------
def parse_table_row(line):
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def is_separator_row(cells):
    return all(re.fullmatch(r":?-{3,}:?", c.strip()) for c in cells if c.strip() != "") and any(cells)


def main():
    text = SRC.read_text(encoding="utf-8")
    lines = text.splitlines()

    title = lines[0].lstrip("#").strip()
    # 只取正文第一个二级标题之前的引用行作为封面元信息；正文里的 > 提示不算
    meta_lines = []
    for l in lines[1:]:
        if l.startswith("## "):
            break
        if l.startswith(">"):
            meta_lines.append(l.lstrip(">").strip())

    # 先收集二级标题做目录
    toc_entries = []
    in_code = False
    for line in lines:
        if line.startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            continue
        if line.startswith("## "):
            toc_entries.append((f"_sec{len(toc_entries)}", line[3:].strip()))

    doc = build_document()
    add_cover(doc, title, meta_lines, toc_entries)

    i = 0
    n = len(lines)
    started = False
    # 定位第一个二级标题
    while i < n and not lines[i].startswith("## "):
        i += 1
    started = True
    h1_count = 0
    bid = 1000

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not started:
            i += 1
            continue

        # 代码块
        if stripped.startswith("```"):
            i += 1
            code = []
            while i < n and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            i += 1  # 跳过结束围栏
            add_code_block(doc, code)
            continue

        # 空行 / 分隔线
        if not stripped or stripped == "---":
            i += 1
            continue

        # 标题
        if line.startswith("### "):
            add_heading(doc, line[4:].strip(), 2)
            i += 1
            continue
        if line.startswith("## "):
            anchor = f"_sec{h1_count}"
            bid += 1
            add_heading(doc, line[3:].strip(), 1, bookmark=anchor, bid=bid)
            h1_count += 1
            i += 1
            continue
        if line.startswith("# "):
            # 正文里不会再出现一级标题
            i += 1
            continue

        # 引用块（正文中不期望出现，按提示段落处理）
        if line.startswith(">"):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.4)
            add_inline(p, line.lstrip(">").strip(), size=9.5, color=MUTED)
            i += 1
            continue

        # 表格
        if stripped.startswith("|") and stripped.endswith("|"):
            raw = []
            while i < n and lines[i].strip().startswith("|") and lines[i].strip().endswith("|"):
                raw.append(parse_table_row(lines[i]))
                i += 1
            if len(raw) >= 2 and is_separator_row(raw[1]):
                maxc = max(len(r) for r in raw)
                raw = [r + [""] * (maxc - len(r)) for r in raw]
                add_table(doc, raw)
            continue

        # 复选框清单
        m = re.match(r"^(\s*)-\s+\[ \]\s+(.*)$", line)
        if m:
            add_bullet(doc, m.group(2), checkbox=True)
            i += 1
            continue

        # 无序清单（支持嵌套）
        m = re.match(r"^(\s*)-\s+(.*)$", line)
        if m:
            indent = len(m.group(1))
            level = 1 if indent < 2 else (2 if indent < 5 else 3)
            add_bullet(doc, m.group(2), level=level)
            i += 1
            continue

        # 有序清单（手写编号，保证每个列表从 1 开始）
        m = re.match(r"^(\s*)(\d+)\.\s+(.*)$", line)
        if m:
            add_numbered(doc, m.group(2), m.group(3))
            i += 1
            continue

        # 普通段落：合并连续的非特殊行
        para = [stripped]
        i += 1
        while i < n:
            nxt = lines[i]
            ns = nxt.strip()
            if (
                not ns
                or ns == "---"
                or ns.startswith("```")
                or nxt.startswith("#")
                or nxt.startswith(">")
                or ns.startswith("|")
                or re.match(r"^\s*-\s+", nxt)
                or re.match(r"^\s*\d+\.\s+", nxt)
            ):
                break
            para.append(ns)
            i += 1
        add_paragraph(doc, "".join(para))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT)
    print(f"saved: {OUT}")
    print(f"toc entries: {len(toc_entries)}  h1 rendered: {h1_count}")


if __name__ == "__main__":
    main()
