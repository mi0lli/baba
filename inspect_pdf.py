import pymupdf

pdf_path = r"C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads\284e9b37_test-act.pdf"
doc = pymupdf.open(pdf_path)
print(f"Pages: {doc.page_count}")
for pno, page in enumerate(doc):
    print(f"\n--- Page {pno+1} ---")
    print(f"Rect: {page.rect}")
    text = page.get_text()
    print(f"get_text() length: {len(text)}")
    print(repr(text[:500]))
    imgs = page.get_images(full=True)
    print(f"Images on page: {len(imgs)}")
    for img in imgs:
        print(f"  xref={img[0]} width={img[2]} height={img[3]}")
    drawings = page.get_drawings()
    print(f"Drawings (vector) count: {len(drawings)}")
doc.close()
