"""Arcade card art from the clean source picture. usage: card.py <clean.png>"""
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
here = os.path.dirname(os.path.abspath(__file__))
im = Image.open(sys.argv[1]).convert('RGB'); w, h = im.size
c = im.crop((int(w*.13), int(h*.0), int(w*.13)+int(h*.52), h)).resize((500, round(500*h/int(h*.52))), Image.LANCZOS).crop((0, 0, 500, 940))
c = ImageEnhance.Color(c).enhance(1.08)
c.save(here + '/../assets/card.jpg', quality=84, optimize=True); print(c.size, os.path.getsize(here + '/../assets/card.jpg'))
