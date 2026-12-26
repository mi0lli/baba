import pymupdf

pdf_path = r"C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads\284e9b37_test-act.pdf"
doc = pymupdf.open(pdf_path)
page = doc[0]
# Render at high resolution for OCR
zoom = 3  # 3x = ~216 dpi for a page that's already large
mat = pymupdf.Matrix(zoom, zoom)
pix = page.get_pixmap(matrix=mat)
out = r"C:\Users\pc\baba-ui\page_render.png"
pix.save(out)
print