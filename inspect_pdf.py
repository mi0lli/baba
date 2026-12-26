import pymupdf
doc = pymupdf.open(r"C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads\6028d91c_Doc1.pdf")
page = doc[0]
t = page.get_text()
print("get_text():", repr(t[:800]))
print("---")
blocks = page.get_text("dict")["blocks"]
print("dict blocks:", len(blocks))
print("images:", page.get_images(full=True))
print("rect:", page.rect)
# Try rawdict
rd = page.get_text("rawdict")
print("rawdict blocks:", len(rd["blocks"]))
doc.close()
