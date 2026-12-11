#!/usr/bin/env python3
"""Builds Deliverable 2 as .docx (same content as build_pdf.py), styled like the Deliverable 1 / Lab 6 / Lab 7 reports.

Usage (from repo root): python3 docs/deliverable-2/tools/build_docx.py OUT.docx
Needs: pandoc, python-docx, LibreOffice (only to compute page numbers for the contents list).
"""
import copy, html, pathlib, re, subprocess, sys, tempfile
import markdown
from docx import Document
from docx.oxml import parse_xml
from docx.oxml.ns import qn, nsdecls
from docx.shared import Pt, RGBColor, Mm
from docx.enum.text import WD_ALIGN_PARAGRAPH

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import build_pdf as B  # noqa: E402

BLUE = "1F3A8A"; HEAD_BG = "EEF2F7"; BORDER = "C9D1DC"
SANS = "IBM Plex Sans Thai"; MONO = "IBM Plex Mono"
PORTRAIT_W = 11906 - 2 * 1020      # text width in twips
LAND_W = 16838 - 2 * 680

def body_html():
    md_text = B.build_md()
    parts = re.split(r'(<div class="wide">.*?</div>)', md_text, flags=re.S)
    out = []
    for p in parts:
        if p.startswith('<div class="wide">'):
            inner = p[len('<div class="wide">'):-len("</div>")]
            out.append("<p>@@WIDE_START@@</p>" + markdown.markdown(inner, extensions=["tables"]) + "<p>@@WIDE_END@@</p>")
        else:
            out.append(markdown.markdown(p, extensions=["tables", "fenced_code", "sane_lists"]))
    body = "\n".join(out)
    body = body.replace('<span class="tbc">', '<span custom-style="TBC">')
    return body

def cover_html():
    banner = re.search(r'<div class="banner">(.*?)</div>', B.cover(), re.S).group(1)
    banner_ps = "".join(f'<div custom-style="Banner"><p>{x.strip()}</p></div>' for x in banner.split("<br>") if x.strip())
    banner_ps = banner_ps.replace('<span class="tbc">', '<span custom-style="TBC">')
    return f"""
<div custom-style="CoverSmall"><p>CPE 334 Software Engineering · Project Deliverable 2</p></div>
<div custom-style="CoverTitle"><p>Appointly</p></div>
<div custom-style="CoverSub"><p>Sprint 2 Implementation, Sprint 3 Progress and Release Readiness</p></div>
<div custom-style="CoverSmall"><p>Clinic Appointment &amp; Scheduling Management System · Team TH-017 (2 auan)</p></div>
<div custom-style="CoverBold"><p>Project Deliverable 2</p></div>
<div custom-style="CoverLabel"><p>Product team members</p></div>
<table><thead><tr><th>No.</th><th>Name</th><th>Student ID</th></tr></thead><tbody>
<tr><td>1</td><td>Kamonnat Seetakhai (GitHub Kamonnatt23)</td><td>67070501001</td></tr>
<tr><td>2</td><td>Benyapha Rattanakhunodom (GitHub Piink7878)</td><td>67070501030</td></tr></tbody></table>
<p> </p>
<table><tbody>
<tr><td><b>Repository</b></td><td>{B.REPO}</td></tr>
<tr><td><b>Candidate commit</b></td><td>Sprint 2 is merged into <code>staging</code> (PR #46, #48, #49) and into <code>main</code> by release PR #50, merge commit <code>6c80d64</code>.</td></tr>
<tr><td><b>Immutable tag</b></td><td><code>{B.TAG_PLANNED}</code> — created on <code>6c80d64</code> (E9 Figure 19)</td></tr>
<tr><td><b>Last accepted deployment</b></td><td>https://s96ba5182-4d7hbszvwq-as.a.run.app · commit <code>89633578</code> · revision <code>s96ba5182-00007-6g2</code> (Lab 7). Sprint 2 deployment: Deploy demo run #13 on <code>6c80d64</code> succeeded, smoke test passed (E9 Figure 12); Cloud Run revision <code>s96ba5182-00008-vpk</code> at 100% traffic (E9 Figure 20)</td></tr>
<tr><td><b>Document date</b></td><td>{B.TODAY}</td></tr>
</tbody></table>
<p> </p>
{banner_ps}
<p>@@TOC@@</p>
"""

def pandoc_docx(html_text, out):
    tmp = pathlib.Path(tempfile.mkdtemp())
    (tmp / "in.html").write_text(html_text)
    subprocess.run(["pandoc", str(tmp / "in.html"), "-f", "html+smart-auto_identifiers", "-o", str(out), "--no-highlight"], check=True)

# ---------------------------------------------------------------- styling
def T(el):
    return "".join(el.xpath(".//w:t/text()"))

def set_font(style, name, size=None, bold=None, color=None, italic=None):
    f = style.font
    f.name = name
    rpr = style.element.get_or_add_rPr()
    rf = rpr.find(qn("w:rFonts"))
    if rf is None:
        rf = parse_xml(f"<w:rFonts {nsdecls('w')}/>"); rpr.insert(0, rf)
    for a in ("ascii", "hAnsi", "cs", "eastAsia"):
        rf.set(qn("w:" + a), name)
    for a in ("asciiTheme", "hAnsiTheme", "cstheme", "eastAsiaTheme"):
        if rf.get(qn("w:" + a)) is not None: del rf.attrib[qn("w:" + a)]
    if size: f.size = Pt(size)
    if bold is not None: f.bold = bold
    if italic is not None: f.italic = italic
    if color: f.color.rgb = RGBColor.from_string(color)

def pborder(style_or_p, bottom=None, box=None, shade=None, space=4):
    el = style_or_p.element
    ppr = el.get_or_add_pPr()
    for t in ("w:pBdr", "w:shd"):
        old = ppr.find(qn(t))
        if old is not None: ppr.remove(old)
    xml = ""
    if bottom: xml += f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="{bottom[0]}" w:space="{space}" w:color="{bottom[1]}"/></w:pBdr>'
    if box: xml += f'<w:pBdr {nsdecls("w")}>' + "".join(f'<w:{s} w:val="single" w:sz="{box[0]}" w:space="4" w:color="{box[1]}"/>' for s in ("top","left","bottom","right")) + "</w:pBdr>"
    if shade: xml += f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="{shade}"/>'
    for x in re.findall(r"<w:(?:pBdr|shd).*?(?:</w:pBdr>|/>)(?=<w:|$)", xml, re.S) or []:
        pass
    # parse each top-level element separately
    for frag in re.findall(r"(<w:pBdr.*?</w:pBdr>|<w:shd[^>]*/>)", xml, re.S):
        node = parse_xml(frag)
        # schema order: pBdr, shd come after keepNext/keepLines/pageBreakBefore, before spacing/ind/jc
        anchor = None
        for tag in ("w:spacing", "w:ind", "w:contextualSpacing", "w:jc", "w:outlineLvl"):
            anchor = ppr.find(qn(tag))
            if anchor is not None: break
        if node.tag == qn("w:shd"):
            pb = ppr.find(qn("w:pBdr"))
            if pb is not None: pb.addnext(node); continue
        if anchor is not None: anchor.addprevious(node)
        else: ppr.append(node)

class _St:
    def __init__(self, styles): self.s = styles
    def _find(self, n):
        for x in self.s:
            if x.name == n: return x
        return None
    def __getitem__(self, n):
        x = self._find(n)
        if x is None: raise KeyError(n)
        return x
    def __iter__(self): return iter(self.s)
    def add_style(self, name, t):
        x = self._find(name)
        if x is not None: return x
        return self.s.add_style(name, t)

def setup_styles(doc):
    st = _St(doc.styles)
    set_font(st["Normal"], SANS, 9.5, color="1C1C1C")
    for n in ("Body Text", "First Paragraph", "Compact"):
        if n in [s.name for s in st]:
            set_font(st[n], SANS, 9.5)
    st["Body Text"].paragraph_format.space_after = Pt(5); st["Body Text"].paragraph_format.space_before = Pt(0)
    st["First Paragraph"].paragraph_format.space_after = Pt(5); st["First Paragraph"].paragraph_format.space_before = Pt(0)
    st["Compact"].paragraph_format.space_after = Pt(1); st["Compact"].paragraph_format.space_before = Pt(1)
    h = {"Heading 1": (17, True, True), "Heading 2": (12.5, True, False), "Heading 3": (10.5, True, False), "Heading 4": (9.8, True, False)}
    for n, (sz, b, pb) in h.items():
        s = st[n]
        set_font(s, SANS, sz, bold=True, color=BLUE if n in ("Heading 1", "Heading 2") else "1C1C1C", italic=False)
        s.paragraph_format.keep_with_next = True
        s.paragraph_format.space_before = Pt({"Heading 1": 0, "Heading 2": 14, "Heading 3": 10, "Heading 4": 8}[n])
        s.paragraph_format.space_after = Pt({"Heading 1": 8, "Heading 2": 5, "Heading 3": 3, "Heading 4": 2}[n])
        s.paragraph_format.page_break_before = (n == "Heading 1")
    pborder(st["Heading 1"], bottom=(12, BLUE), space=3)
    # code
    sc = st._find("Source Code")
    if sc is not None:
        set_font(sc, MONO, 7.2)
        sc.paragraph_format.space_after = Pt(6); sc.paragraph_format.space_before = Pt(2)
        pborder(sc, box=(4, "D0D7DE"), shade="F6F8FA")
    vc = st._find("Verbatim Char")
    if vc is not None: set_font(vc, MONO, 8, color="1C1C1C")
    # custom styles
    from docx.enum.style import WD_STYLE_TYPE
    def para_style(name, base="Normal"):
        s = st.add_style(name, WD_STYLE_TYPE.PARAGRAPH); s.base_style = st[base]; return s
    s = para_style("CoverSmall"); set_font(s, SANS, 10.5); s.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER; s.paragraph_format.space_after = Pt(8)
    s = para_style("CoverTitle"); set_font(s, SANS, 30, bold=True, color=BLUE); s.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    s.paragraph_format.space_before = Pt(8); s.paragraph_format.space_after = Pt(10)
    s = para_style("CoverSub"); set_font(s, SANS, 13); s.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER; s.paragraph_format.space_after = Pt(8)
    s = para_style("CoverBold"); set_font(s, SANS, 11.5, bold=True); s.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    s.paragraph_format.space_before = Pt(22); s.paragraph_format.space_after = Pt(30)
    s = para_style("CoverLabel"); set_font(s, SANS, 8.5, bold=True); s.paragraph_format.space_after = Pt(4); s.paragraph_format.keep_with_next = True
    s = para_style("Banner"); set_font(s, SANS, 8.8); s.paragraph_format.space_after = Pt(3)
    pborder(s, box=(10, BLUE), shade="EEF3FB")
    s = para_style("TocText"); set_font(s, SANS, 9); s.paragraph_format.space_after = Pt(2)
    s = para_style("CompactSmall", "Compact"); set_font(s, SANS, 6.6)
    s = para_style("CompactTable", "Compact"); set_font(s, SANS, 8.2)
    # character style for TEAM TO COMPLETE
    cs = st.add_style("TBC", WD_STYLE_TYPE.CHARACTER)
    set_font(cs, SANS, None, bold=True, color="7A5600")
    cs.element.get_or_add_rPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="FFF3CD"/>'))
    cs.element.get_or_add_rPr().append(parse_xml(f'<w:bdr {nsdecls("w")} w:val="dashed" w:sz="4" w:space="0" w:color="B58105"/>'))

def style_tables(doc):
    body = doc.element.body
    tables = list(body.iter(qn("w:tbl")))
    for tbl in tables:
        wide = False
        # decide width: tables between WIDE markers are landscape; detect by 8 columns & marker later
        t = tbl
        rows = t.findall(qn("w:tr"))
        grid = t.find(qn("w:tblGrid")).findall(qn("w:gridCol"))
        ncol = len(grid)
        has_header = False
        if rows:
            trpr = rows[0].find(qn("w:trPr"))
            has_header = trpr is not None and trpr.find(qn("w:tblHeader")) is not None
        # in landscape block?
        node = t.getprevious(); in_wide = False
        while node is not None:
            txt = T(node)
            if "@@WIDE_END@@" in txt: break
            if "@@WIDE_START@@" in txt: in_wide = True; break
            node = node.getprevious()
        total = LAND_W if in_wide else PORTRAIT_W
        # column weights from content
        lens = [[] for _ in range(ncol)]; words = [1] * ncol
        for r in rows:
            for i, c in enumerate(r.findall(qn("w:tc"))[:ncol]):
                tx = T(c)
                lens[i].append(len(tx))
                words[i] = max(words[i], max([len(x) for x in tx.split()] or [1]))
        w = []
        for i, L in enumerate(lens):
            mx = max(L) if L else 4; av = sum(L) / max(len(L), 1)
            raw = max(5.0, min(0.45 * mx + 0.55 * av, 70.0))
            w.append(max(raw, min(words[i], 24) * (1.15 if in_wide else 1.9) + 2))
        s = sum(w); widths = [int(total * x / s) for x in w]
        widths[-1] += total - sum(widths)
        # pad minimum so narrow columns do not collapse
        for i, g in enumerate(grid): g.set(qn("w:w"), str(widths[i]))
        tblPr = t.find(qn("w:tblPr"))
        for tag in ("w:tblW", "w:tblLayout", "w:tblBorders", "w:tblCellMar", "w:tblInd"):
            o = tblPr.find(qn(tag))
            if o is not None: tblPr.remove(o)
        extra = [
            f'<w:tblW {nsdecls("w")} w:w="{total}" w:type="dxa"/>',
            f'<w:tblBorders {nsdecls("w")}>' + "".join(f'<w:{s} w:val="single" w:sz="4" w:space="0" w:color="{BORDER}"/>' for s in ("top","left","bottom","right","insideH","insideV")) + "</w:tblBorders>",
            f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>',
            f'<w:tblCellMar {nsdecls("w")}><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>',
        ]
        # tblPr children order: tblStyle, ..., tblW, jc, ..., tblBorders, shd, tblLayout, tblCellMar, tblLook
        look = tblPr.find(qn("w:tblLook"))
        for x in extra:
            node = parse_xml(x)
            if look is not None: look.addprevious(node)
            else: tblPr.append(node)
        pstyle = "CompactSmall" if in_wide else "CompactTable"
        for ri, r in enumerate(rows):
            trpr = r.find(qn("w:trPr"))
            if trpr is None:
                trpr = parse_xml(f'<w:trPr {nsdecls("w")}/>'); r.insert(1 if r.find(qn("w:tblPrEx")) is not None else 0, trpr)
            if trpr.find(qn("w:cantSplit")) is None:
                trpr.insert(0, parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
            for ci, c in enumerate(r.findall(qn("w:tc"))):
                tcPr = c.find(qn("w:tcPr"))
                if tcPr is None:
                    tcPr = parse_xml(f'<w:tcPr {nsdecls("w")}/>'); c.insert(0, tcPr)
                for tag in ("w:tcW", "w:shd"):
                    o = tcPr.find(qn(tag))
                    if o is not None: tcPr.remove(o)
                tcPr.insert(0, parse_xml(f'<w:tcW {nsdecls("w")} w:w="{widths[min(ci, ncol-1)]}" w:type="dxa"/>'))
                shade = (has_header and ri == 0) or (not has_header and ci == 0)
                if shade:
                    tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="{HEAD_BG}"/>'))
                for p in c.findall(qn("w:p")):
                    ppr = p.find(qn("w:pPr"))
                    if ppr is None:
                        ppr = parse_xml(f'<w:pPr {nsdecls("w")}/>'); p.insert(0, ppr)
                    ps = ppr.find(qn("w:pStyle"))
                    if ps is None:
                        ps = parse_xml(f'<w:pStyle {nsdecls("w")} w:val="{pstyle}"/>'); ppr.insert(0, ps)
                    ps.set(qn("w:val"), pstyle)
                    if shade:
                        for run in p.findall(qn("w:r")):
                            rpr = run.find(qn("w:rPr"))
                            if rpr is None:
                                rpr = parse_xml(f'<w:rPr {nsdecls("w")}/>'); run.insert(0, rpr)
                            if rpr.find(qn("w:b")) is None: rpr.append(parse_xml(f'<w:b {nsdecls("w")}/>'))
        # spacing paragraph after table is provided by empty paragraph? add small spacer
        nxt = t.getnext()
        if nxt is not None and nxt.tag == qn("w:p") and not T(nxt).strip():
            pass

def fix_inline_code_in_tables(doc):
    pass

def sections_and_markers(doc):
    body = doc.element.body
    portrait = lambda: f'<w:pgSz {nsdecls("w")} w:w="11906" w:h="16838"/><w:pgMar {nsdecls("w")} w:top="1000" w:right="1020" w:bottom="1000" w:left="1020" w:header="500" w:footer="500" w:gutter="0"/>'
    landscape = lambda: f'<w:pgSz {nsdecls("w")} w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar {nsdecls("w")} w:top="900" w:right="680" w:bottom="900" w:left="680" w:header="400" w:footer="400" w:gutter="0"/>'
    first = True
    for p in list(body.findall(qn("w:p"))):
        txt = T(p).strip()
        if txt in ("@@WIDE_START@@", "@@WIDE_END@@"):
            for r in list(p): 
                if r.tag != qn("w:pPr"): p.remove(r)
            ppr = p.find(qn("w:pPr"))
            if ppr is None:
                ppr = parse_xml(f'<w:pPr {nsdecls("w")}/>'); p.insert(0, ppr)
            for o in ppr.findall(qn("w:pStyle")): ppr.remove(o)
            ppr.append(parse_xml(f'<w:spacing {nsdecls("w")} w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>'))
            start = txt.endswith("START@@")
            geom = portrait() if start else landscape()
            sect = parse_xml(f'<w:sectPr {nsdecls("w")}><w:type w:val="nextPage"/>{geom}{"<w:titlePg/>" if first else ""}</w:sectPr>')
            first = False
            ppr.append(sect)
    # final (body) sectPr -> portrait
    fin = body.find(qn("w:sectPr"))
    for t in ("w:pgSz", "w:pgMar"):
        for o in fin.findall(qn(t)): fin.remove(o)
    for frag in (f'<w:pgSz {nsdecls("w")} w:w="11906" w:h="16838"/>', f'<w:pgMar {nsdecls("w")} w:top="1000" w:right="1020" w:bottom="1000" w:left="1020" w:header="500" w:footer="500" w:gutter="0"/>'):
        fin.append(parse_xml(frag))
    if first:  # no wide block
        fin.append(parse_xml(f'<w:titlePg {nsdecls("w")}/>'))

def header_footer(doc):
    widths = [PORTRAIT_W, LAND_W, PORTRAIT_W] if len(doc.sections) == 3 else [PORTRAIT_W] * len(doc.sections)
    def run(t, sz=7.5):
        return f'<w:r {nsdecls("w")}><w:rPr><w:rFonts w:ascii="{SANS}" w:hAnsi="{SANS}" w:cs="{SANS}"/><w:color w:val="555555"/><w:sz w:val="{int(sz*2)}"/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'
    def tab():
        return f'<w:r {nsdecls("w")}><w:tab/></w:r>'
    def fld(code):
        rp = f'<w:rPr {nsdecls("w")}><w:rFonts w:ascii="{SANS}" w:hAnsi="{SANS}"/><w:color w:val="555555"/><w:sz w:val="15"/></w:rPr>'
        return (f'<w:r {nsdecls("w")}>{rp}<w:fldChar w:fldCharType="begin"/></w:r><w:r {nsdecls("w")}>{rp}<w:instrText xml:space="preserve"> {code} </w:instrText></w:r>'
                f'<w:r {nsdecls("w")}>{rp}<w:fldChar w:fldCharType="separate"/></w:r><w:r {nsdecls("w")}>{rp}<w:t>1</w:t></w:r><w:r {nsdecls("w")}>{rp}<w:fldChar w:fldCharType="end"/></w:r>')
    def fill(par, parts, width):
        ppr = par._p.get_or_add_pPr()
        ppr.append(parse_xml(f'<w:tabs {nsdecls("w")}><w:tab w:val="clear" w:pos="4513"/><w:tab w:val="clear" w:pos="9026"/><w:tab w:val="right" w:pos="{width}"/></w:tabs>'))
        for x in parts:
            for c in list(parse_xml(f'<w:p {nsdecls("w")}>{x}</w:p>')):
                par._p.append(c)
    for i, sec in enumerate(doc.sections):
        w = widths[i]
        sec.header.is_linked_to_previous = False
        sec.footer.is_linked_to_previous = False
        fill(sec.header.paragraphs[0], [run("Appointly — Clinic Appointment &amp; Scheduling Management System — Team TH-017"), tab(), run("CPE 334 Project Deliverable 2")], w)
        fill(sec.footer.paragraphs[0], [run("Appointly · commit " + B.SHORT), tab(), run("Page "), fld("PAGE"), run(" of "), fld("NUMPAGES")], w)
        if i == 0:
            sec.different_first_page_header_footer = True

def insert_toc(doc, entries):
    body = doc.element.body
    marker = next(p for p in body.findall(qn("w:p")) if T(p).strip() == "@@TOC@@")
    new = []
    def para(inner, style="TocText", tabs=True, extra=""):
        t = f'<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="{PORTRAIT_W}"/></w:tabs>' if tabs else ""
        return parse_xml(f'<w:p {nsdecls("w")}><w:pPr><w:pStyle w:val="{style}"/>{t}{extra}</w:pPr>{inner}</w:p>')
    # Contents heading (as Heading 1 text, but excluded from TOC by being first)
    new.append(parse_xml(f'<w:p {nsdecls("w")}><w:pPr><w:pStyle w:val="Heading1"/><w:outlineLvl w:val="9"/></w:pPr><w:r><w:t>Contents</w:t></w:r></w:p>'))
    rpr_b = '<w:rPr><w:b/></w:rPr>'
    for i, (lvl, title, pg) in enumerate(entries):
        esc = html.escape(title)
        ind = '<w:ind w:left="240"/>' if lvl == 2 else ""
        rp = rpr_b if lvl == 1 else ""
        inner = ""
        if i == 0:
            inner += ('<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>')
        inner += f'<w:r>{rp}<w:t xml:space="preserve">{esc}</w:t></w:r><w:r><w:tab/></w:r><w:r>{rp}<w:t>{pg}</w:t></w:r>'
        if i == len(entries) - 1:
            inner += '<w:r><w:fldChar w:fldCharType="end"/></w:r>'
        new.append(para(inner, extra=ind))
    for n in new: marker.addprevious(n)
    body.remove(marker)

def build(out, entries):
    html_text = f"<html><body>{cover_html()}{body_html()}</body></html>"
    tmp = pathlib.Path(tempfile.mkdtemp()) / "raw.docx"
    pandoc_docx(html_text, tmp)
    doc = Document(str(tmp))
    setup_styles(doc)
    style_tables(doc)
    insert_toc(doc, entries)
    sections_and_markers(doc)
    header_footer(doc)
    doc.core_properties.title = "Appointly — Deliverable 2 (Team TH-017)"
    doc.core_properties.author = "Team TH-017"
    # spacing on cover first paragraph
    first = doc.paragraphs[0]; first.paragraph_format.space_before = Pt(110)
    doc.save(str(out))

def to_pdf(docx_path, outdir):
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(outdir), str(docx_path)], check=True, capture_output=True)
    return pathlib.Path(outdir) / (pathlib.Path(docx_path).stem + ".pdf")

def main(out):
    out = pathlib.Path(out)
    body = body_html()
    hs = [(l, t) for l, t in B.headings(body) if l in (1, 2)]
    entries = [(l, t, "") for l, t in hs]
    build(out, entries)
    tmpd = pathlib.Path(tempfile.mkdtemp())
    pdf = to_pdf(out, tmpd)
    texts = B.page_texts(pdf)
    def find(title):
        key = re.sub(r"\s+", " ", title)[:50]
        for i, t in enumerate(texts[2:], start=3):
            if key in re.sub(r"\s+", " ", t): return i
        return ""
    entries = [(l, t, find(t)) for l, t in hs]
    build(out, entries)
    pdf = to_pdf(out, tmpd)
    print("pages:", len(B.page_texts(pdf)), "missing:", [t for l, t, p in entries if not p])

if __name__ == "__main__":
    main(sys.argv[1])
