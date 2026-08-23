from pathlib import Path

from reportlab.pdfgen import canvas
from reportlab.lib.colors import Color, HexColor


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "tests" / "fixtures" / "template-analysis"
OUTPUT.mkdir(parents=True, exist_ok=True)
PATH = OUTPUT / "fillable-vector-form.pdf"

page_width, page_height = 612, 792
pdf = canvas.Canvas(str(PATH), pagesize=(page_width, page_height), pageCompression=1)
blue = HexColor("#3d5e7d")
charcoal = HexColor("#1d2b36")
paper = HexColor("#fffdf8")
pdf.setFillColor(paper)
pdf.rect(0, 0, page_width, page_height, stroke=0, fill=1)
pdf.setFillColor(charcoal)
pdf.setFont("Helvetica-Bold", 24)
pdf.drawString(54, 728, "Verified project intake")
pdf.setFont("Helvetica", 10)
pdf.drawString(54, 706, "Real vector rules and AcroForm widgets for local field analysis.")

pdf.setStrokeColor(blue)
pdf.setLineWidth(1.5)
pdf.setFillColor(charcoal)
pdf.setFont("Helvetica", 11)
pdf.drawString(54, 668, "Project name")
pdf.drawString(54, 620, "Owner")
pdf.drawString(330, 620, "Due date")
pdf.drawString(54, 568, "Notes")

form = pdf.acroForm
field_style = dict(borderColor=blue, fillColor=Color(1, 1, 1, alpha=0), textColor=charcoal, borderWidth=1, forceBorder=True)
form.textfield(name="project_name", tooltip="Project name", x=138, y=650, width=420, height=26, fontName="Helvetica", fontSize=11, **field_style)
form.textfield(name="owner", tooltip="Owner", x=104, y=602, width=190, height=26, fontName="Helvetica", fontSize=11, **field_style)
form.textfield(name="due_date", tooltip="Due date", x=388, y=602, width=170, height=26, fontName="Helvetica", fontSize=11, **field_style)
form.textfield(name="notes", tooltip="Notes", x=54, y=390, width=504, height=160, fontName="Helvetica", fontSize=11, fieldFlags=4096, **field_style)

pdf.setFont("Helvetica", 9)
pdf.setFillColor(charcoal)
pdf.drawString(54, 350, "Milestone rows")
pdf.setStrokeColor(blue)
for y in (330, 286, 242, 198):
    pdf.line(54, y, 558, y)
pdf.line(54, 198, 54, 330)
pdf.line(330, 198, 330, 330)
pdf.line(558, 198, 558, 330)
pdf.save()

print(PATH)
