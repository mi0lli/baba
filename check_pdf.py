import pymupdf

pdf_path = r'C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads\f0fafb4a_test-act.pdf'
doc = pymupdf.open(pdf_path)
print('Pages:', len(doc))
for pno, page in enumerate(doc):
    print(f'========== PAGE {pno+1} ==========')
    print('Rect:', page.rect)
    print('Text length:', len(page.get_text()))
    print('--- get_text() ---')
    print(repr(page.get_text()))
    print('--- words count ---', len(page.get_text('words')))
    print('--- images ---', page.get_images())
doc.close()
