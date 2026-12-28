"""Build first-chapter gift PDFs for melorimusic.org/books (Karl, 6 Dec 2026).

Usage: python3 make_chapters.py <src_dir> <out_dir> <wijb_cover.jpg>
"""
import html
import io
import re
import sys
import zipfile

from pypdf import PdfReader, PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer

FONTS = "/usr/share/fonts/truetype/google-fonts/ofl/crimsontext/"
pdfmetrics.registerFont(TTFont("Crimson", FONTS + "CrimsonText-Regular.ttf"))
pdfmetrics.registerFont(TTFont("Crimson-Italic", FONTS + "CrimsonText-Italic.ttf"))
pdfmetrics.registerFont(TTFont("Crimson-Bold", FONTS + "CrimsonText-Bold.ttf"))
INK = HexColor("#1a1a1a")
GREY = HexColor("#666666")

src, out, wijb_cover = sys.argv[1:]

center = ParagraphStyle("c", fontName="Crimson", fontSize=12, leading=16, alignment=TA_CENTER, textColor=INK)
title_s = ParagraphStyle("t", parent=center, fontName="Crimson-Bold", fontSize=22, leading=26)
h2 = ParagraphStyle("h2", parent=center, fontName="Crimson-Bold", fontSize=14, leading=18, spaceBefore=10, spaceAfter=6)
small = ParagraphStyle("s", parent=center, fontSize=10, leading=13, textColor=GREY)
body_s = ParagraphStyle("b", fontName="Crimson", fontSize=11.5, leading=15.5, alignment=TA_JUSTIFY,
                        firstLineIndent=14, textColor=INK)
quote_s = ParagraphStyle("q", parent=body_s, leftIndent=18, rightIndent=18, firstLineIndent=0,
                         fontName="Crimson-Italic", spaceBefore=4, spaceAfter=4)


def clean(s: str) -> str:
    s = re.sub(r"<(em|i)(\s[^>]*)?>", "<i>", s)
    s = re.sub(r"</(em|i)>", "</i>", s)
    s = re.sub(r"<(strong|b)(\s[^>]*)?>", "<b>", s)
    s = re.sub(r"</(strong|b)>", "</b>", s)
    s = re.sub(r"<(?!/?[ib]>)[^>]+>", "", s)
    s = html.unescape(s).strip()
    s = s.replace("&", "&amp;")
    return re.sub(r"\s+", " ", s)


def blocks(xhtml: str):
    """(kind, text) for headings, quotes and paragraphs, in order."""
    body = xhtml.split("<body", 1)[1]
    for m in re.finditer(r"<(h[1-6]|p|blockquote)[^>]*>(.*?)</\1>", body, flags=re.S):
        tag, inner = m.group(1), m.group(2)
        if tag == "blockquote":
            for p in re.findall(r"<p[^>]*>(.*?)</p>", inner, flags=re.S) or [inner]:
                t = clean(p)
                if t:
                    yield "q", t
            continue
        t = clean(inner)
        if t:
            yield ("h" if tag.startswith("h") else "p"), t


def epub_sample(epub, sections, book, cover_img, out_pdf, sub, footer_name, more_line, link):
    z = zipfile.ZipFile(epub)
    doc = SimpleDocTemplate(out_pdf, pagesize=(5.5 * inch, 8.5 * inch), leftMargin=0.7 * inch,
                            rightMargin=0.7 * inch, topMargin=0.75 * inch, bottomMargin=0.75 * inch,
                            title=f"{book}: {sub} (free sample)", author="Karl Ray")
    story = []
    cov = ImageReader(cover_img)
    cw, ch = cov.getSize()
    h = 5.4 * inch
    story += [Image(cover_img, width=h * cw / ch, height=h), Spacer(1, 14),
              Paragraph(f"A free sample: {sub}", center),
              Paragraph("by Karl Ray", ParagraphStyle("i", parent=center, fontName="Crimson-Italic")),
              PageBreak()]
    for n, sec in enumerate(sections):
        if n:
            story.append(PageBreak())
        first_heading, first_para = True, True
        # Pandoc epubs repeat the file name as a stray first line.
        for kind, t in blocks(z.read(sec).decode("utf-8")):
            if re.fullmatch(r"ch\d+\.xhtml", t):
                continue
            if kind == "h":
                if first_heading:
                    story += [Spacer(1, 30), Paragraph(t, title_s), Spacer(1, 22)]
                    first_heading = False
                else:
                    story.append(Paragraph(t, h2))
                first_para = True
                continue
            if kind == "q":
                story.append(Paragraph(t, quote_s))
                continue
            st = ParagraphStyle("f", parent=body_s, firstLineIndent=0) if first_para else body_s
            story.append(Paragraph(t, st))
            first_para = False
    story += [PageBreak(), Spacer(1, 150), Paragraph("Want the rest?", title_s), Spacer(1, 14),
              Paragraph(more_line, center), Spacer(1, 8), Paragraph(f"<b>{link}</b>", center), Spacer(1, 40),
              Paragraph("© Karl Ray. This sample is free to read and share; please don't sell it.", small)]

    def footer(cv, d):
        if d.page > 1:
            cv.setFont("Crimson", 9)
            cv.setFillColor(GREY)
            cv.drawCentredString(5.5 * inch / 2, 0.4 * inch, f"{footer_name}  ·  Karl Ray  ·  {d.page}")

    doc.build(story, onFirstPage=footer, onLaterPages=footer)


def end_page(w, h, line, link):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(w, h))
    c.setFillColor(INK)
    c.setFont("Crimson-Bold", 22)
    c.drawCentredString(w / 2, h * 0.62, "Want the rest?")
    c.setFont("Crimson", 12)
    c.drawCentredString(w / 2, h * 0.62 - 30, line)
    c.setFont("Crimson-Bold", 12)
    c.drawCentredString(w / 2, h * 0.62 - 52, link)
    c.setFillColor(GREY)
    c.setFont("Crimson", 9.5)
    c.drawCentredString(w / 2, h * 0.3, "© Karl Ray. This sample is free to read and share; please don't sell it.")
    c.save()
    buf.seek(0)
    return PdfReader(buf).pages[0]


def slice_pdf(pdf, pages, out_pdf, book, line, link):
    r = PdfReader(pdf)
    w = PdfWriter()
    for p in pages:
        w.add_page(r.pages[p - 1])
    box = r.pages[pages[0] - 1].mediabox
    w.add_page(end_page(float(box.width), float(box.height), line, link))
    w.add_metadata({"/Title": f"{book} (free sample)", "/Author": "Karl Ray"})
    with open(out_pdf, "wb") as f:
        w.write(f)


epub_sample(f"{src}/wijb.epub", ["EPUB/text/ch003.xhtml", "EPUB/text/ch005.xhtml"],
            "Was It Just Business?", wijb_cover, f"{out}/was-it-just-business-chapter-one.pdf",
            "the Introduction and Chapter One", "Was It Just Business?",
            "Get the whole book, and hear Karl Ray read Chapter 1:",
            "melorimusic.org/books/was-it-just-business/was-it-just-business")

zy = zipfile.ZipFile(f"{src}/yarn.epub")
from PIL import Image as PILImage
_c = PILImage.open(io.BytesIO(zy.read("OEBPS/cover.jpg")))
_c.thumbnail((900, 1400))
_c.convert("RGB").save(f"{src}/yarn-cover.jpg", quality=85)
epub_sample(f"{src}/yarn.epub", ["OEBPS/s00.xhtml", "OEBPS/s02.xhtml"], "YARN", f"{src}/yarn-cover.jpg",
            f"{out}/yarn-chapter-one.pdf", "the Prologue and Chapter One", "YARN",
            "Get the whole novel:", "melorimusic.org/books/yarn/yarn")

slice_pdf(f"{src}/rbms.pdf", [1, 2] + list(range(13, 18)), f"{out}/right-before-my-song-chapter-one.pdf",
          "Right Before My Song", "Get the whole book:", "melorimusic.org/books/right-before-my-song/right-before-my-song")
slice_pdf(f"{src}/denny.pdf", [1, 2, 4, 5, 6] + list(range(7, 12)), f"{out}/denny-opening-chapters.pdf",
          "Denny: Never Give Up", "Get the whole book:", "melorimusic.org/books/denny/denny-never-give-up")
slice_pdf(f"{src}/wtb1.pdf", [2, 3] + list(range(7, 14)), f"{out}/without-the-blacks-chapter-one.pdf",
          "Without the Blacks", "Get the Complete Edition, all three volumes in one book:", "melorimusic.org/books/without-the-blacks")
print("ok")
