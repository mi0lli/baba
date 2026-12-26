import pymupdf  # fitz

pdf_path = r'C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads\f0fafb4a_test-act.pdf'
doc = pymupdf.open(pdf_path)
print('Pages:', len(doc))
for pno, page in enumerate(doc):
    print(f'========== PAGE {pno+1} ==========')
    words = page.get_text('words')  # x0, y0, x1, y1, word, block, line, word_no
    lines = {}
    for w in words:
        x0, y0, x1, y1, word = w[0], w[1], w[2], w[3], w[4]
        bucket = round(y0 / 3)
        lines.setdefault(bucket, []).append((x0, y0, x1, y1, word))
    for bucket in sorted(lines.keys()):
        items = sorted(lines[bucket], key=lambda t: t[0], reverse=True)
        line_text = ' '.join(it[4] for it in items)
        print(f'[y={bucket*3}] {line_text}')
doc.close()
