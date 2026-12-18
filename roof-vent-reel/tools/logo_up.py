"""Upscale the extracted logo 4x (Lanczos + unsharp, softened alpha) for crisp display at large sizes."""
import sys
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA')
big = im.resize((im.width * 4, im.height * 4), Image.LANCZOS)
rgb = big.convert('RGB').filter(ImageFilter.UnsharpMask(radius=3, percent=90, threshold=2))
alpha = big.split()[3].filter(ImageFilter.GaussianBlur(0.8))
Image.merge('RGBA', (*rgb.split(), alpha)).save(dst)
