import shutil, importlib

print('tesseract binary:', shutil.which('tesseract'))
try:
    import pytesseract
    print('pytesseract: OK', pytesseract.get_tesseract_version())
except Exception as e:
    print('pytesseract: FAIL', e)

try:
    import cv2
    print('opencv: OK')
except Exception as e:
    print('opencv: FAIL', e)

try:
    import PIL
    print('Pillow: OK', PIL.__version__)
except Exception as e:
    print('Pillow: FAIL', e)
