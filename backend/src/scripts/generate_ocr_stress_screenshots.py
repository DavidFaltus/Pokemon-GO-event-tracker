#!/usr/bin/env python3
"""
Generate 100 realistic Pokemon GO inventory screenshots (20 scenarios x 5 distinct variations)
based on real fixtures (`true.jpg` and `false.jpg`) for live Google Cloud Vision API stress testing.

Output:
  backend/.cache/ocr_stress_screenshots/*.jpg
  backend/.cache/ocr_stress_screenshots/manifest.json
"""

import io
import json
import math
import os
import random
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent.parent
FIXTURES_DIR = BACKEND_DIR / "src" / "services" / "__fixtures__"
OUT_DIR = BACKEND_DIR / ".cache" / "ocr_stress_screenshots"

# Exact colors sampled from real PoGo screenshots (true.jpg & false.jpg)
SEARCH_BG = (230, 242, 220)
SEARCH_TEXT = (56, 109, 125)
CARD_BG = (250, 255, 249)
POKEMON_TEXT = (62, 98, 92)
MUTED_TEXT = (128, 152, 146)

# Exact bounding boxes in 1080x2424 (true.jpg) and 1080x2400 (false.jpg)
SEARCH_TEXT_BOX = (264, 306, 938, 400)        # keeps original magnifying glass
SEARCH_FULL_BOX = (182, 306, 938, 400)        # covers magnifying glass + text
CRYO_BOX = {
    "true": (65, 1185, 335, 1248),            # center (200, 1216)
    "false": (405, 795, 675, 860),            # center (540, 828)
}
CRYO_CENTER = {
    "true": (200, 1216),
    "false": (540, 828),
}
CRYO_SPRITE_CENTER = {
    "true": (200, 1080),
    "false": (540, 695),
}


def load_font(bold: bool = False, size: int = 38) -> ImageFont.FreeTypeFont:
    win_fonts = Path(r"C:\Windows\Fonts")
    candidates = (
        ["segoeuib.ttf", "arialbd.ttf", "calibrib.ttf", "tahomabd.ttf"]
        if bold
        else ["segoeui.ttf", "arial.ttf", "calibri.ttf", "tahoma.ttf"]
    )
    for name in candidates:
        p = win_fonts / name
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def draw_search_text(
    img: Image.Image,
    text: str,
    clear_icon: bool = False,
    font_size: int = 40,
    x_offset: int = 0,
    y_offset: int = 0,
    bold: bool = False,
    color: Tuple[int, int, int] = SEARCH_TEXT,
    draw_tight_magnifier: bool = False,
) -> Image.Image:
    out = img.copy()
    draw = ImageDraw.Draw(out)
    box = SEARCH_FULL_BOX if clear_icon else SEARCH_TEXT_BOX
    draw.rectangle(box, fill=SEARCH_BG)

    font = load_font(bold=bold, size=font_size)
    if draw_tight_magnifier:
        # Draw a crisp magnifying glass whose handle/circle closely touches the text
        cx, cy, r = 236 + x_offset, 348 + y_offset, 20
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=SEARCH_TEXT, width=5)
        draw.line((cx + 14, cy + 14, cx + 27, cy + 27), fill=SEARCH_TEXT, width=5)
        tx = cx + 24
        ty = 327 + y_offset
        draw.text((tx, ty), text, fill=color, font=font)
    elif text:
        tx = (212 if clear_icon else 274) + x_offset
        ty = 326 + y_offset
        draw.text((tx, ty), text, fill=color, font=font)
    return out


def replace_cryogonal_label(
    img: Image.Image,
    base_key: str,
    new_text: str,
    font_size: int = 36,
    bold: bool = True,
) -> Image.Image:
    out = img.copy()
    draw = ImageDraw.Draw(out)
    box = CRYO_BOX[base_key]
    draw.rectangle(box, fill=CARD_BG)
    if new_text:
        font = load_font(bold=bold, size=font_size)
        bbox = draw.textbbox((0, 0), new_text, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        cx, cy = CRYO_CENTER[base_key]
        draw.text((cx - tw / 2, cy - th / 2 - 4), new_text, fill=POKEMON_TEXT, font=font)
    return out


def apply_slight_crop_and_scale(
    img: Image.Image,
    crop_top: int = 0,
    crop_bottom: int = 0,
    crop_left: int = 0,
    crop_right: int = 0,
    target_width: int = 920,
    brightness: float = 1.0,
    contrast: float = 1.0,
) -> Image.Image:
    w, h = img.size
    out = img.crop((crop_left, crop_top, w - crop_right, h - crop_bottom))
    if brightness != 1.0:
        out = ImageEnhance.Brightness(out).enhance(brightness)
    if contrast != 1.0:
        out = ImageEnhance.Contrast(out).enhance(contrast)
    if target_width and out.width > target_width:
        new_h = int(round(out.height * (target_width / out.width)))
        out = out.resize((target_width, new_h), Image.Resampling.LANCZOS)
    return out


def save_compact_jpeg(
    img: Image.Image,
    out_path: Path,
    quality: int = 72,
    max_width: int = 960,
    double_compress: bool = False,
) -> int:
    work = img.convert("RGB")
    if max_width and work.width > max_width:
        new_h = int(round(work.height * (max_width / work.width)))
        work = work.resize((max_width, new_h), Image.Resampling.LANCZOS)

    if double_compress:
        buf = io.BytesIO()
        work.save(buf, format="JPEG", quality=max(18, quality - 4), optimize=True)
        buf.seek(0)
        work = Image.open(buf).convert("RGB")

    # Keep under 120KB cleanly
    q = quality
    while True:
        buf = io.BytesIO()
        work.save(buf, format="JPEG", quality=q, optimize=True)
        size = buf.tell()
        if size <= 125_000 or q <= 22:
            out_path.write_bytes(buf.getvalue())
            return size
        q = max(22, q - 8)


def add_warm_tint(img: Image.Image, r_mul: float, g_mul: float, b_mul: float) -> Image.Image:
    r, g, b = img.convert("RGB").split()
    r = r.point(lambda p: min(255, int(p * r_mul)))
    g = g.point(lambda p: min(255, int(p * g_mul)))
    b = b.point(lambda p: min(255, int(p * b_mul)))
    return Image.merge("RGB", (r, g, b))


def add_glare_gradient(img: Image.Image, diagonal: bool = True, strength: int = 105) -> Image.Image:
    base = img.convert("RGBA")
    w, h = base.size
    overlay = Image.new("RGBA", (w, h), (255, 255, 245, 0))
    draw = ImageDraw.Draw(overlay)
    if diagonal:
        for i in range(0, w + h, 18):
            dist = abs(i - int((w + h) * 0.42)) / max(1, (w + h) * 0.35)
            alpha = max(0, int(strength * (1.0 - dist)))
            if alpha > 0:
                draw.line([(0, i), (i, 0)], fill=(255, 253, 240, alpha), width=20)
    else:
        # Top-right sun flare
        cx, cy = int(w * 0.82), int(h * 0.22)
        for radius in range(620, 40, -25):
            alpha = int(strength * ((620 - radius) / 620) * 0.45)
            draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(255, 250, 232, alpha))
    return Image.alpha_composite(base, overlay).convert("RGB")


def add_dark_overlay(img: Image.Image, alpha: int = 115, tint: Tuple[int, int, int] = (8, 12, 20)) -> Image.Image:
    base = img.convert("RGBA")
    overlay = Image.new("RGBA", base.size, (tint[0], tint[1], tint[2], alpha))
    return Image.alpha_composite(base, overlay).convert("RGB")


def draw_star(draw: ImageDraw.ImageDraw, cx: int, cy: int, r_outer: int, color: Tuple[int, int, int, int]):
    pts = []
    r_inner = max(3, int(r_outer * 0.38))
    for i in range(8):
        angle = i * math.pi / 4.0
        r = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + r * math.cos(angle), cy + r * math.sin(angle)))
    draw.polygon(pts, fill=color)


def draw_icon_overlap(img: Image.Image, base_key: str, variant: int) -> Image.Image:
    base = img.convert("RGBA")
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    sx, sy = CRYO_SPRITE_CENTER[base_key]
    cx, cy = CRYO_CENTER[base_key]

    if variant == 1:
        # Shiny gold sparkles around Cryogonal sprite (not covering text)
        for dx, dy, r in [(-85, -75, 22), (-52, -45, 13), (-98, -28, 14), (78, -60, 18), (62, -20, 12)]:
            draw_star(draw, sx + dx, sy + dy, r, (250, 204, 21, 225))
    elif variant == 2:
        # Pink/magenta Dynamax clouds above sprite
        for dx, dy, rx, ry in [(-55, -90, 48, 22), (10, -102, 56, 26), (62, -85, 42, 20)]:
            draw.ellipse((sx + dx - rx, sy + dy - ry, sx + dx + rx, sy + dy + ry), fill=(219, 39, 119, 165))
        draw.ellipse((sx - 75, sy - 70, sx + 75, sy + 40), outline=(236, 72, 153, 150), width=6)
    elif variant == 3:
        # Best Buddy orange/pink ribbon badge on Cryogonal top-left + subtle heart
        bx, by = sx - 82, sy + 20
        draw.ellipse((bx - 28, by - 28, bx + 28, by + 28), fill=(249, 115, 22, 235), outline=(255, 255, 255, 240), width=4)
        draw.polygon([(bx - 14, by + 22), (bx - 22, by + 56), (bx - 2, by + 44)], fill=(234, 88, 12, 230))
        draw.polygon([(bx + 14, by + 22), (bx + 22, by + 56), (bx + 2, by + 44)], fill=(234, 88, 12, 230))
    elif variant == 4:
        # Lucky golden aura + icy weather icon badge near Cryogonal
        draw.ellipse((sx - 110, sy - 95, sx + 110, sy + 85), fill=(253, 224, 71, 68))
        bx, by = sx + 85, sy - 75
        draw.rounded_rectangle((bx - 24, by - 24, bx + 24, by + 24), radius=12, fill=(56, 189, 248, 215))
        draw_star(draw, bx, by, 14, (255, 255, 255, 245))
    else:
        # Favorite star on Cryogonal + tag pill chip on far right of search bar (not touching age0)
        draw_star(draw, sx + 95, sy - 85, 24, (250, 204, 21, 245))
        draw.rounded_rectangle((700, 318, 920, 386), radius=26, fill=(56, 189, 248, 200))
        f = load_font(bold=True, size=26)
        draw.text((735, 336), "ICE TAG", fill=(255, 255, 255, 245), font=f)
        # Subtle sparkle near Cryogonal label edge (left of text)
        draw_star(draw, cx - 110, cy, 12, (250, 204, 21, 210))

    return Image.alpha_composite(base, overlay).convert("RGB")


def draw_notification_banner(img: Image.Image, variant: int) -> Image.Image:
    base = img.convert("RGBA")
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    w, h = base.size

    if variant == 1:
        # Android heads-up notification at very top (y=12..195, well above search bar y=296)
        draw.rounded_rectangle((28, 16, w - 28, 198), radius=32, fill=(28, 32, 42, 242), outline=(80, 90, 110, 200), width=2)
        draw.ellipse((58, 56, 138, 136), fill=(37, 211, 102, 255))
        draw.text((164, 48), "WhatsApp • PoGo Hradec", fill=(180, 195, 215, 255), font=load_font(False, 26))
        draw.text((164, 92), "Raid u katedrály za 5 minut!", fill=(248, 250, 252, 255), font=load_font(True, 32))
    elif variant == 2:
        # iOS top toast pill (y=20..185)
        draw.rounded_rectangle((70, 20, w - 70, 182), radius=42, fill=(18, 20, 26, 245))
        draw.rounded_rectangle((100, 56, 168, 124), radius=16, fill=(88, 101, 242, 255))
        draw.text((192, 52), "Discord • #souteze", fill=(165, 180, 200, 255), font=load_font(False, 25))
        draw.text((192, 92), "Nová výzva je aktivní!", fill=(255, 255, 255, 255), font=load_font(True, 30))
    elif variant == 3:
        # Floating Messenger chat head on far right edge (doesn't touch Cryogonal or search bar)
        cx, cy, r = w - 82, 1410, 68
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(0, 132, 255, 245), outline=(255, 255, 255, 255), width=6)
        draw.text((cx - 26, cy - 28), "M", fill=(255, 255, 255, 255), font=load_font(True, 50))
        draw.ellipse((cx + 28, cy - 64, cx + 68, cy - 24), fill=(239, 68, 68, 255))
        draw.text((cx + 40, cy - 58), "3", fill=(255, 255, 255, 255), font=load_font(True, 26))
    elif variant == 4:
        # Android bottom navigation bar + right-edge volume slider HUD
        draw.rectangle((0, h - 130, w, h), fill=(12, 14, 18, 240))
        draw.rounded_rectangle((w - 78, 1350, w - 18, 1750), radius=26, fill=(24, 28, 36, 225))
        draw.rounded_rectangle((w - 58, 1500, w - 38, 1720), radius=10, fill=(56, 189, 248, 245))
    else:
        # Bottom screenshot saved toast + low battery top pill (y=8..130)
        draw.rounded_rectangle((180, 12, w - 180, 118), radius=36, fill=(185, 28, 28, 238))
        draw.text((285, 44), "Baterie 15 % • Úsporný režim", fill=(255, 255, 255, 255), font=load_font(True, 30))
        draw.rounded_rectangle((220, h - 220, w - 220, h - 90), radius=32, fill=(30, 34, 42, 235))
        draw.text((310, h - 176), "Snímek obrazovky uložen", fill=(245, 247, 250, 255), font=load_font(False, 32))

    return Image.alpha_composite(base, overlay).convert("RGB")


def build_wrong_game_screen(variant: int) -> Image.Image:
    """Build synthetic PoGo-like non-inventory screens with ZERO Pokedex Pokemon names."""
    w, h = 900, 1950
    if variant == 1:
        # Eggs Incubator screen (with age0 header trap)
        img = Image.new("RGB", (w, h), (244, 251, 245))
        draw = ImageDraw.Draw(img)
        draw.text((120, 95), "TAGS       POKÉMON       EGGS", fill=(86, 122, 114), font=load_font(True, 34))
        draw.rectangle((610, 150, 770, 158), fill=(52, 178, 125))
        draw.rounded_rectangle((110, 220, 790, 305), radius=42, fill=SEARCH_BG)
        draw.text((190, 242), "age0", fill=SEARCH_TEXT, font=load_font(False, 38))
        draw.text((310, 345), "INCUBATORS  9/9", fill=(60, 105, 98), font=load_font(True, 32))
        egg_colors = [(16, 185, 129), (245, 158, 11), (168, 85, 247), (239, 68, 68)]
        for idx in range(9):
            col, row = idx % 3, idx // 3
            cx = 165 + col * 285
            cy = 560 + row * 360
            c = egg_colors[idx % len(egg_colors)]
            draw.ellipse((cx - 72, cy - 92, cx + 72, cy + 88), fill=(255, 255, 252), outline=c, width=8)
            draw.ellipse((cx - 28, cy - 35, cx + 18, cy + 12), fill=c)
            draw.text((cx - 68, cy + 108), f"{(idx % 4) + 1}.2 / 5.0 km", fill=POKEMON_TEXT, font=load_font(True, 28))
        return img

    if variant == 2:
        # Trainer Profile screen
        img = Image.new("RGB", (w, h), (236, 248, 246))
        draw = ImageDraw.Draw(img)
        draw.rectangle((0, 0, w, 460), fill=(36, 138, 148))
        draw.text((70, 90), "TRAINER PROFILE", fill=(255, 255, 255), font=load_font(True, 44))
        draw.text((70, 165), "LEVEL 47   •   TEAM MYSTIC", fill=(215, 245, 250), font=load_font(False, 32))
        draw.text((70, 240), "FILTER TAG: age0", fill=(200, 238, 242), font=load_font(False, 28))
        draw.rounded_rectangle((60, 520, w - 60, 1520), radius=34, fill=(255, 255, 255), outline=(210, 232, 226), width=3)
        stats = [
            ("TOTAL XP", "118,450,200"),
            ("DISTANCE WALKED", "4,812.6 km"),
            ("TOTAL CATCHES", "64,920"),
            ("POKESTOPS VISITED", "38,110"),
            ("BATTLES WON", "7,430"),
            ("HOURS DEFENDED", "14,290"),
        ]
        for idx, (label, val) in enumerate(stats):
            y = 590 + idx * 140
            draw.text((110, y), label, fill=MUTED_TEXT, font=load_font(True, 28))
            draw.text((110, y + 42), val, fill=POKEMON_TEXT, font=load_font(True, 42))
        return img

    if variant == 3:
        # Item Bag screen
        img = Image.new("RGB", (w, h), (248, 253, 250))
        draw = ImageDraw.Draw(img)
        draw.text((285, 95), "ITEM BAG", fill=POKEMON_TEXT, font=load_font(True, 46))
        draw.text((310, 162), "1,420 / 1,500", fill=MUTED_TEXT, font=load_font(True, 34))
        items = [
            ("MAX POTION", "x142", (59, 130, 246)),
            ("MAX REVIVE", "x88", (245, 158, 11)),
            ("ULTRA BALL", "x310", (51, 65, 85)),
            ("GOLDEN RAZZ BERRY", "x64", (234, 179, 8)),
            ("SILVER PINAP BERRY", "x29", (148, 163, 184)),
            ("PREMIUM BATTLE PASS", "x18", (16, 185, 129)),
            ("SUPER INCUBATOR", "x12", (139, 92, 246)),
            ("STAR PIECE", "x15", (56, 189, 248)),
        ]
        for idx, (name, qty, color) in enumerate(items):
            y = 280 + idx * 185
            draw.rounded_rectangle((65, y, w - 65, y + 150), radius=24, fill=(255, 255, 255), outline=(220, 236, 228), width=2)
            draw.ellipse((100, y + 32, 186, y + 118), fill=color)
            draw.text((220, y + 36), name, fill=POKEMON_TEXT, font=load_font(True, 34))
            draw.text((220, y + 88), qty, fill=MUTED_TEXT, font=load_font(False, 30))
        return img

    if variant == 4:
        # In-game Shop screen
        img = Image.new("RGB", (w, h), (242, 250, 247))
        draw = ImageDraw.Draw(img)
        draw.rectangle((0, 0, w, 240), fill=(26, 124, 134))
        draw.text((360, 75), "SHOP", fill=(255, 255, 255), font=load_font(True, 52))
        draw.text((295, 155), "2,450 POKECOINS", fill=(253, 224, 71), font=load_font(True, 34))
        draw.rounded_rectangle((110, 275, 790, 355), radius=38, fill=SEARCH_BG)
        draw.text((170, 294), "PROMO CODE: age0", fill=SEARCH_TEXT, font=load_font(True, 32))
        boxes = [
            ("VOYAGER BOX", "1,480 COINS", (56, 189, 248)),
            ("GREAT RAID BOX", "999 COINS", (244, 63, 94)),
            ("REMOTE RAID PASS x3", "525 COINS", (99, 102, 241)),
            ("STORAGE UPGRADE", "200 COINS", (16, 185, 129)),
        ]
        for idx, (title, price, col) in enumerate(boxes):
            y = 430 + idx * 320
            draw.rounded_rectangle((70, y, w - 70, y + 275), radius=28, fill=(255, 255, 255), outline=col, width=5)
            draw.text((120, y + 58), title, fill=POKEMON_TEXT, font=load_font(True, 40))
            draw.rounded_rectangle((120, y + 148, 430, y + 225), radius=34, fill=col)
            draw.text((165, y + 168), price, fill=(255, 255, 255), font=load_font(True, 34))
        return img

    # Variant 5: Medals / Journal screen
    img = Image.new("RGB", (w, h), (245, 252, 248))
    draw = ImageDraw.Draw(img)
    draw.text((325, 90), "MEDALS", fill=POKEMON_TEXT, font=load_font(True, 48))
    draw.text((230, 165), "PLATINUM ACHIEVEMENTS", fill=MUTED_TEXT, font=load_font(True, 32))
    medals = [
        ("COLLECTOR", "64,920"), ("BACKPACKER", "38,110"), ("JOGGER", "4,812 km"),
        ("SCIENTIST", "5,410"), ("BREEDER", "2,190"), ("RANGER", "4,320"),
        ("RISING STAR", "185"), ("TRIUMPHANT", "1,940"), ("GENTLEMAN", "3,120"),
    ]
    for idx, (m_name, m_val) in enumerate(medals):
        col, row = idx % 3, idx // 3
        cx = 160 + col * 290
        cy = 420 + row * 410
        draw.ellipse((cx - 88, cy - 88, cx + 88, cy + 88), fill=(186, 230, 253), outline=(14, 165, 233), width=8)
        draw.text((cx - 85, cy + 108), m_name, fill=POKEMON_TEXT, font=load_font(True, 26))
        draw.text((cx - 55, cy + 148), m_val, fill=MUTED_TEXT, font=load_font(False, 26))
    return img


def build_abstract_non_pogo() -> Image.Image:
    w, h = 800, 1400
    img = Image.new("RGB", (w, h), (24, 34, 52))
    draw = ImageDraw.Draw(img)
    rng = random.Random(42)
    for y in range(0, h, 8):
        r = int(20 + 60 * (y / h))
        g = int(40 + 90 * (1.0 - y / h))
        b = int(75 + 110 * (y / h))
        draw.rectangle((0, y, w, y + 8), fill=(r, g, b))
    for _ in range(18):
        cx, cy = rng.randint(50, w - 50), rng.randint(50, h - 50)
        rad = rng.randint(40, 180)
        col = (rng.randint(80, 230), rng.randint(80, 230), rng.randint(80, 230))
        draw.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=col)
    return img.filter(ImageFilter.GaussianBlur(radius=6))


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Remove any old generated jpgs
    for old in OUT_DIR.glob("*.jpg"):
        old.unlink()

    true_img = Image.open(FIXTURES_DIR / "true.jpg").convert("RGB")
    false_img = Image.open(FIXTURES_DIR / "false.jpg").convert("RGB")
    bases = {"true": true_img, "false": false_img}

    manifest: List[Dict] = []

    def add_case(
        scenario_id: str,
        scenario_name: str,
        trainer_prefix: str,
        variation: int,
        expected_status: str,
        description: str,
        img: Image.Image,
        quality: int = 72,
        max_width: int = 920,
        double_compress: bool = False,
    ):
        trainer_name = f"Sim_{scenario_id}_{trainer_prefix}_{variation}"
        assert len(trainer_name) <= 32, f"trainerName too long: {trainer_name}"
        filename = f"{scenario_id}_{variation:02d}_{trainer_prefix}.jpg"
        out_path = OUT_DIR / filename
        size_bytes = save_compact_jpeg(
            img,
            out_path,
            quality=quality,
            max_width=max_width,
            double_compress=double_compress,
        )
        manifest.append(
            {
                "scenarioId": scenario_id,
                "scenarioName": scenario_name,
                "variation": variation,
                "trainerName": trainer_name,
                "expectedStatus": expected_status,
                "description": description,
                "filename": filename,
                "filePath": str(out_path),
                "sizeBytes": size_bytes,
            }
        )

    # =========================================================================
    # EXPECTED APPROVED (S01 - S10, 50 screenshots)
    # =========================================================================

    # S01: ValidClean
    s01_specs = [
        ("true", 0, 0, 0, 0, 960, 1.0, 1.0, 76, "Clean true.jpg full view"),
        ("false", 0, 0, 0, 0, 960, 1.0, 1.0, 76, "Clean false.jpg full view"),
        ("true", 60, 180, 0, 0, 900, 1.03, 1.02, 74, "true.jpg status bar & bottom slightly cropped"),
        ("false", 45, 220, 8, 8, 880, 0.98, 1.04, 72, "false.jpg tight phone bezel crop"),
        ("true", 0, 420, 0, 0, 1020, 1.0, 1.0, 70, "true.jpg 16:9 shorter aspect crop"),
    ]
    for i, (bk, ct, cb, cl, cr, tw, br, co, q, desc) in enumerate(s01_specs, 1):
        im = apply_slight_crop_and_scale(bases[bk], ct, cb, cl, cr, tw, br, co)
        add_case("S01", "ValidClean", "ValidClean", i, "approved", desc, im, quality=q, max_width=tw)

    # S02: GluedMagnifier
    s02_specs = [
        ("false", None, False, False, 940, "Real false.jpg tight magnifier (Vision reads Qage0)"),
        ("true", "Qage0", True, False, 920, "Glued Qage0 inside search pill"),
        ("false", "Oage0", True, False, 900, "Glued Oage0 inside search pill"),
        ("true", "@age0", True, False, 920, "Glued @age0 inside search pill"),
        ("true", "age0", True, True, 920, "Hand-drawn tight magnifier circle touching age0"),
    ]
    for i, (bk, txt, clear_icon, tight_mag, tw, desc) in enumerate(s02_specs, 1):
        im = bases[bk].copy()
        if txt is not None:
            im = draw_search_text(im, txt, clear_icon=clear_icon, font_size=40, draw_tight_magnifier=tight_mag)
        else:
            im = apply_slight_crop_and_scale(im, crop_top=20, crop_bottom=100, target_width=tw)
        add_case("S02", "GluedMagnifier", "GluedMag", i, "approved", desc, im, quality=74, max_width=tw)

    # S03: Age0TextVariants
    s03_specs = [
        ("true", "AGE0", "Uppercase AGE0"),
        ("false", "Age0", "Title-case Age0"),
        ("true", "age0-0", "Range age0-0"),
        ("false", "age0-1", "Range age0-1"),
        ("true", "age 0", "Spaced age 0"),
    ]
    for i, (bk, txt, desc) in enumerate(s03_specs, 1):
        im = draw_search_text(bases[bk], txt, clear_icon=False, font_size=40)
        add_case("S03", "Age0TextVariants", "Age0Var", i, "approved", desc, im, quality=74, max_width=920)

    # S04: CompoundFilters
    s04_specs = [
        ("true", "age0&ice", "Compound filter age0&ice"),
        ("false", "age0&!traded", "Compound filter age0&!traded"),
        ("true", "age0&4*", "Compound filter age0&4*"),
        ("false", "age0&dynamax", "Compound filter age0&dynamax"),
        ("true", "age0,cryogonal", "Compound filter age0,cryogonal"),
    ]
    for i, (bk, txt, desc) in enumerate(s04_specs, 1):
        im = draw_search_text(bases[bk], txt, clear_icon=False, font_size=38)
        add_case("S04", "CompoundFilters", "Compound", i, "approved", desc, im, quality=74, max_width=920)

    # S05: WhatsAppCompression
    s05_specs = [
        ("true", 540, 22, True, "Heavy WhatsApp 540px Q22 double-JPEG"),
        ("false", 600, 26, True, "Heavy Messenger 600px Q26 double-JPEG"),
        ("true", 680, 30, False, "Compressed 680px Q30"),
        ("false", 720, 36, True, "Compressed 720px Q36 double-JPEG"),
        ("true", 800, 42, False, "Compressed 800px Q42"),
    ]
    for i, (bk, tw, q, dbl, desc) in enumerate(s05_specs, 1):
        im = apply_slight_crop_and_scale(bases[bk], target_width=tw)
        add_case("S05", "WhatsAppCompression", "WhatsApp", i, "approved", desc, im, quality=q, max_width=tw, double_compress=dbl)

    # S06: SunGlareWarmTint
    for i in range(1, 6):
        bk = "true" if i % 2 == 1 else "false"
        im = bases[bk].copy()
        if i == 1:
            im = ImageEnhance.Brightness(im).enhance(1.30)
            im = ImageEnhance.Contrast(im).enhance(0.78)
            desc = "Outdoor sunlight washout (bright 1.30, low contrast 0.78)"
        elif i == 2:
            im = add_warm_tint(im, 1.12, 0.96, 0.72)
            desc = "Strong warm blue-light night-shift tint"
        elif i == 3:
            im = add_glare_gradient(im, diagonal=True, strength=95)
            desc = "Diagonal outdoor sun-glare reflection streak"
        elif i == 4:
            im = add_warm_tint(im, 1.15, 1.02, 0.80)
            im = ImageEnhance.Brightness(im).enhance(1.18)
            desc = "Warm afternoon glare + elevated exposure"
        else:
            im = add_glare_gradient(im, diagonal=False, strength=110)
            im = ImageEnhance.Contrast(im).enhance(0.84)
            desc = "Top-right sunlight flare + faded contrast"
        add_case("S06", "SunGlareWarmTint", "SunGlare", i, "approved", desc, im, quality=72, max_width=900)

    # S07: DimDarkOverlay
    for i in range(1, 6):
        bk = "true" if i % 2 == 1 else "false"
        im = bases[bk].copy()
        if i == 1:
            im = ImageEnhance.Brightness(im).enhance(0.42)
            desc = "Power-saving dim screen (brightness 0.42)"
        elif i == 2:
            im = add_dark_overlay(im, alpha=118, tint=(10, 12, 18))
            desc = "Dark translucent overlay (alpha 118)"
        elif i == 3:
            im = ImageEnhance.Contrast(im).enhance(0.65)
            im = ImageEnhance.Brightness(im).enhance(0.55)
            desc = "Low contrast 0.65 + dimmed 0.55"
        elif i == 4:
            im = add_dark_overlay(im, alpha=105, tint=(12, 24, 48))
            im = ImageEnhance.Brightness(im).enhance(0.72)
            desc = "Cool night-mode blue dark overlay"
        else:
            im = add_dark_overlay(im, alpha=128, tint=(6, 8, 12))
            im = ImageEnhance.Contrast(im).enhance(0.85)
            desc = "Heavy shade dark overlay (alpha 128)"
        add_case("S07", "DimDarkOverlay", "DimDark", i, "approved", desc, im, quality=72, max_width=900)

    # S08: IconOverlaps
    s08_descs = [
        "Shiny gold sparkles around Cryogonal",
        "Pink/magenta Dynamax cloud glow near Cryogonal",
        "Best Buddy orange ribbon badge on Cryogonal",
        "Lucky golden shimmer + icy weather badge near Cryogonal",
        "Favorite star + ICE TAG chip near search bar edge",
    ]
    for i, desc in enumerate(s08_descs, 1):
        bk = "true" if i % 2 == 1 else "false"
        im = draw_icon_overlap(bases[bk], bk, i)
        add_case("S08", "IconOverlaps", "IconOvlp", i, "approved", desc, im, quality=74, max_width=920)

    # S09: NotificationBanners
    s09_descs = [
        "Android WhatsApp heads-up banner at top (not covering age0)",
        "iOS Discord top toast pill (not covering age0)",
        "Floating Messenger chat head on right edge",
        "Android dark bottom nav bar + volume HUD slider",
        "Low-battery top pill + screenshot saved bottom toast",
    ]
    for i, desc in enumerate(s09_descs, 1):
        bk = "true" if i % 2 == 1 else "false"
        im = draw_notification_banner(bases[bk], i)
        add_case("S09", "NotificationBanners", "NotifBan", i, "approved", desc, im, quality=74, max_width=920)

    # S10: MildBlurAndTilt
    s10_specs = [
        ("true", 2.2, 0.8, 0.98, "Slight +2.2deg tilt + mild blur 0.8"),
        ("false", -2.8, 1.0, 0.96, "Slight -2.8deg tilt + mild blur 1.0"),
        ("true", 3.4, 0.9, 1.02, "Slight +3.4deg tilt + mild blur 0.9"),
        ("false", -3.2, 1.2, 0.95, "Slight -3.2deg tilt + mild blur 1.2"),
        ("true", 2.5, 1.4, 1.0, "Slight +2.5deg tilt + hand-shake blur 1.4"),
    ]
    for i, (bk, angle, blur_r, br, desc) in enumerate(s10_specs, 1):
        im = bases[bk].copy()
        im = im.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor=(245, 250, 245))
        im = im.filter(ImageFilter.GaussianBlur(radius=blur_r))
        im = ImageEnhance.Brightness(im).enhance(br)
        add_case("S10", "MildBlurAndTilt", "BlurTilt", i, "approved", desc, im, quality=70, max_width=900)

    # =========================================================================
    # EXPECTED PENDING_REVIEW (S11 - S16, 30 screenshots)
    # =========================================================================

    # S11: MissingAge0EmptyBar
    s11_specs = [
        ("true", "", False, "Empty search bar (magnifying glass only) on true.jpg"),
        ("false", "", False, "Empty search bar (magnifying glass only) on false.jpg"),
        ("true", "Search", False, "Placeholder 'Search' text on true.jpg"),
        ("false", "Search", False, "Placeholder 'Search' text on false.jpg"),
        ("true", "", True, "Completely cleared search pill on true.jpg"),
    ]
    for i, (bk, txt, clear_icon, desc) in enumerate(s11_specs, 1):
        im = draw_search_text(
            bases[bk],
            txt,
            clear_icon=clear_icon,
            font_size=38,
            color=(148, 174, 168),
        )
        add_case("S11", "MissingAge0EmptyBar", "EmptyBar", i, "pending_review", desc, im, quality=74, max_width=920)

    # S12: WrongAgeFilter
    s12_specs = [
        ("true", "age1", "Wrong filter age1"),
        ("false", "age2", "Wrong filter age2"),
        ("true", "age7", "Wrong filter age7"),
        ("false", "age10", "Wrong filter age10"),
        ("true", "age30", "Wrong filter age30"),
    ]
    for i, (bk, txt, desc) in enumerate(s12_specs, 1):
        im = draw_search_text(bases[bk], txt, clear_icon=False, font_size=40)
        add_case("S12", "WrongAgeFilter", "WrongAge", i, "pending_review", desc, im, quality=74, max_width=920)

    # S13: CoveredOrCroppedSearchBar
    for i in range(1, 6):
        bk = "true" if i % 2 == 1 else "false"
        im = bases[bk].copy()
        w, h = im.size
        if i == 1:
            im = im.crop((0, 435, w, h))
            desc = "Top cropped below search bar (y=435..) on true.jpg"
        elif i == 2:
            im = im.crop((0, 455, w, h))
            desc = "Top cropped below search bar (y=455..) on false.jpg"
        elif i == 3:
            draw = ImageDraw.Draw(im)
            draw.rounded_rectangle((36, 250, w - 36, 445), radius=30, fill=(26, 30, 40))
            draw.text((90, 300), "System Alert • Battery Optimized", fill=(245, 247, 250), font=load_font(True, 34))
            draw.text((90, 355), "Tap to manage background apps", fill=(165, 180, 200), font=load_font(False, 28))
            desc = "Android notification banner covering entire search bar"
        elif i == 4:
            draw = ImageDraw.Draw(im)
            draw.rectangle((140, 285, 975, 420), fill=(16, 18, 22))
            desc = "Black redaction bar covering search bar"
        else:
            draw = ImageDraw.Draw(im)
            draw.rounded_rectangle((170, 282, 540, 424), radius=32, fill=(99, 102, 241))
            draw.text((220, 330), "CHAT BUBBLE", fill=(255, 255, 255), font=load_font(True, 34))
            desc = "Floating chat bubble card directly covering age0"
        add_case("S13", "CoveredOrCroppedSearchBar", "CoverBar", i, "pending_review", desc, im, quality=74, max_width=920)

    # S14: SearchBarTrapWords
    s14_specs = [
        ("true", "stage0", "Trap word stage0"),
        ("false", "damage0", "Trap word damage0"),
        ("true", "image0", "Trap word image0"),
        ("false", "page0", "Trap word page0"),
        ("true", "cage0", "Trap word cage0"),
    ]
    for i, (bk, txt, desc) in enumerate(s14_specs, 1):
        im = draw_search_text(bases[bk], txt, clear_icon=False, font_size=40)
        add_case("S14", "SearchBarTrapWords", "TrapWord", i, "pending_review", desc, im, quality=74, max_width=920)

    # S15: WrongGameScreen
    s15_descs = [
        "Non-inventory PoGo Eggs Incubator screen (with age0 text, 0 Pokemon)",
        "Non-inventory PoGo Trainer Profile screen (with age0 tag, 0 Pokemon)",
        "Non-inventory PoGo Item Bag screen (0 Pokemon)",
        "Non-inventory PoGo Shop screen (with promo age0, 0 Pokemon)",
        "Non-inventory PoGo Medals screen (0 Pokemon)",
    ]
    for i, desc in enumerate(s15_descs, 1):
        im = build_wrong_game_screen(i)
        add_case("S15", "WrongGameScreen", "WrongScr", i, "pending_review", desc, im, quality=74, max_width=900)

    # S16: UnreadableBlurryOrDark
    for i in range(1, 6):
        if i == 1:
            im = bases["true"].filter(ImageFilter.GaussianBlur(radius=22))
            desc = "Severely blurred (radius=22) true.jpg"
        elif i == 2:
            im = ImageEnhance.Brightness(bases["false"]).enhance(0.04)
            desc = "Near-black screen (brightness=0.04) false.jpg"
        elif i == 3:
            im = ImageEnhance.Contrast(bases["true"]).enhance(0.10)
            im = ImageEnhance.Brightness(im).enhance(3.6)
            desc = "Heavily overexposed whiteout true.jpg"
        elif i == 4:
            im = bases["false"].filter(ImageFilter.GaussianBlur(radius=18))
            im = ImageEnhance.Brightness(im).enhance(0.14)
            desc = "Extreme blur (18) + near-black (0.14) false.jpg"
        else:
            im = build_abstract_non_pogo()
            desc = "Non-PoGo abstract wallpaper image (zero text)"
        add_case("S16", "UnreadableBlurryOrDark", "Unreadable", i, "pending_review", desc, im, quality=68, max_width=860)

    # =========================================================================
    # EXPECTED REJECTED (S17 - S20, 20 screenshots)
    # =========================================================================

    # S17: NoCryogonalValidAge0
    s17_specs = [
        ("true", "Spheal", "age0 valid, Cryogonal replaced with Spheal"),
        ("false", "Swinub", "age0 valid, Cryogonal replaced with Swinub"),
        ("true", "Snorunt", "age0 valid, Cryogonal replaced with Snorunt"),
        ("false", "Bergmite", "age0 valid, Cryogonal replaced with Bergmite"),
        ("true", "Pikipek", "age0 valid, Cryogonal replaced with Pikipek"),
    ]
    for i, (bk, replacement, desc) in enumerate(s17_specs, 1):
        im = replace_cryogonal_label(bases[bk], bk, replacement)
        add_case("S17", "NoCryogonalValidAge0", "NoCryo", i, "rejected", desc, im, quality=74, max_width=920)

    # S18: LookalikeNamesAge0
    s18_specs = [
        ("true", "Chandelure", "age0 valid, Cryogonal replaced with lookalike Chandelure"),
        ("false", "Cranidos", "age0 valid, Cryogonal replaced with lookalike Cranidos"),
        ("true", "Croagunk", "age0 valid, Cryogonal replaced with lookalike Croagunk"),
        ("false", "Cyndaquil", "age0 valid, Cryogonal replaced with lookalike Cyndaquil"),
        ("true", "Cottonee", "age0 valid, Cryogonal replaced with lookalike Cottonee"),
    ]
    for i, (bk, replacement, desc) in enumerate(s18_specs, 1):
        im = replace_cryogonal_label(bases[bk], bk, replacement)
        add_case("S18", "LookalikeNamesAge0", "Lookalike", i, "rejected", desc, im, quality=74, max_width=920)

    # S19: CorruptedOrFakeNick
    s19_specs = [
        ("true", "Cryo", "age0 valid, Cryogonal renamed to short nick Cryo"),
        ("false", "MyCryo", "age0 valid, Cryogonal renamed to MyCryo"),
        ("true", "IceBoss100", "age0 valid, Cryogonal renamed to IceBoss100"),
        ("false", "HundoCryo", "age0 valid, Cryogonal renamed to HundoCryo"),
        ("true", "FakeSnow", "age0 valid, Cryogonal renamed to FakeSnow"),
    ]
    for i, (bk, nick, desc) in enumerate(s19_specs, 1):
        im = replace_cryogonal_label(bases[bk], bk, nick)
        add_case("S19", "CorruptedOrFakeNick", "FakeNick", i, "rejected", desc, im, quality=74, max_width=920)

    # S20: CroppedHalfCryogonal
    for i in range(1, 6):
        if i == 1:
            # Left-crop x=235..1080 on true.jpg: cuts off 'Cryogo' leaving only 'nal', while age0 (x=275..362) & cols 2-3 remain intact!
            w, h = bases["true"].size
            im = bases["true"].crop((235, 0, w, h))
            desc = "Left edge cropped at x=235 cutting Cryogonal in half (age0 intact)"
        elif i == 2:
            # Opaque thumb/sticker covering 'ogonal' on true.jpg (only 'Cry' visible)
            im = bases["true"].copy()
            draw = ImageDraw.Draw(im)
            draw.ellipse((168, 1170, 325, 1275), fill=(214, 168, 136), outline=(170, 120, 92), width=4)
            desc = "Opaque thumb/sticker covering right two-thirds of Cryogonal"
        elif i == 3:
            # Opaque sticker covering 'Cryog' on false.jpg (only 'nal' visible)
            im = bases["false"].copy()
            draw = ImageDraw.Draw(im)
            draw.rounded_rectangle((432, 788, 592, 868), radius=24, fill=(30, 41, 59))
            desc = "Dark sticker covering left two-thirds of Cryogonal on false.jpg"
        elif i == 4:
            # Truncated nickname 'Cryo...' on true.jpg
            im = replace_cryogonal_label(bases["true"], "true", "Cryo...")
            desc = "Truncated Cryogonal label 'Cryo...'"
        else:
            # Thick red censor stroke across middle+right of Cryogonal on false.jpg
            im = bases["false"].copy()
            draw = ImageDraw.Draw(im)
            draw.rounded_rectangle((472, 798, 650, 856), radius=14, fill=(220, 38, 38))
            desc = "Red marker covering middle & right of Cryogonal on false.jpg"
        add_case("S20", "CroppedHalfCryogonal", "HalfCryo", i, "rejected", desc, im, quality=74, max_width=920)

    assert len(manifest) == 100, f"Expected 100 screenshots, got {len(manifest)}"

    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    sizes = [m["sizeBytes"] for m in manifest]
    print(f"Generated {len(manifest)} screenshots in {OUT_DIR}")
    print(
        f"File sizes: min={min(sizes)/1024:.1f}KB, avg={sum(sizes)/len(sizes)/1024:.1f}KB, max={max(sizes)/1024:.1f}KB, total={sum(sizes)/1024/1024:.2f}MB"
    )
    counts: Dict[str, int] = {}
    for m in manifest:
        counts[m["expectedStatus"]] = counts.get(m["expectedStatus"], 0) + 1
    print("Expected distribution:", counts)


if __name__ == "__main__":
    main()
