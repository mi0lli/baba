import pymupdf  # fitz
from collections import defaultdict

pdf_path = r"C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads\284e9b37_test-act.pdf"
doc = pymupdf.open(pdf_path)
print(f"=== Pages: {doc.page_count} ===\n")

for pno, page in enumerate(doc):
    print(f"----- PAGE {pno+1} -----")
    words = page.get_text("words")  # x0,y0,x1,y1,word,block,line,word_no
    # group by line bucket
    buckets = defaultdict(list)
    for w in words:
        x0, y0, x1, y1, word, bno, lno, wno = w
        buckets[round(y0 / 3)].append((x0, y0, x1, y1, word))
    # sort buckets by y
    for yb in sorted(buckets.keys()):
        line_words = buckets[yb]
        # RTL: sort by x descending
        line_words.sort(key=lambda t: -t[0])
        line = " ".join(t[4] for t in line_words)
        print(f"[y~{yb*3}] {line}")
    print()

doc.close()
