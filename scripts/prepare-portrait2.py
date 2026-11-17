"""
Prepara "MI FOTO FASE 2" para el efecto linterna del hero.

La imagen ya viene recortada con transparencia. Solo se recorta al sujeto,
se ajusta a la proporción del retrato principal y se exporta en WebP con alfa.
"""
from PIL import Image
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "MI FOTO FASE 2.png")
OUT = os.path.join(ROOT, "assets", "img")
TARGET_RATIO = 2352 / 2124  # proporción del retrato principal

image = Image.open(SRC).convert("RGBA")
bbox = image.getchannel("A").getbbox()
if bbox:
    image = image.crop(bbox)

print("Sujeto recortado:", image.size)

width, height = image.size
target_w = max(width, round(height * TARGET_RATIO))
canvas = Image.new("RGBA", (target_w, height), (0, 0, 0, 0))
canvas.paste(image, ((target_w - width) // 2, 0), image)
print("Lienzo:", canvas.size)

for target in (900, 1500):
    scale = target / canvas.width
    resized = canvas.resize(
        (target, round(canvas.height * scale)), Image.LANCZOS
    )
    path = os.path.join(OUT, f"portrait2-{target}.webp")
    resized.save(path, "WEBP", quality=90, method=6)
    print(path, resized.size)
