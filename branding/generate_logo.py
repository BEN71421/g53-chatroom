"""Generate the 53 Company logo suite and brand preview with Pillow only.

Run:
    python branding/generate_logo.py
"""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


HERE = Path(__file__).resolve().parent
FONT_DIR = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"

PAPER = (245, 241, 233)
INK = (17, 26, 61)
COBALT = (47, 95, 255)
AQUA = (134, 234, 215)
CORAL = (255, 122, 89)
SLATE = (75, 88, 120)
WHITE = (255, 255, 255)

BADGE_START = (61, 112, 255)
BADGE_END = (21, 46, 166)

FIVE = [
    ("M", (64, 42)),
    ("L", (34, 42)),
    ("L", (34, 72)),
    ("C", ((40, 70), (46, 68), (52, 68))),
    ("C", ((66, 68), (74, 78), (74, 92))),
    ("C", ((74, 106), (66, 117), (52, 117))),
    ("C", ((44, 117), (37, 113), (33, 107))),
]

THREE = [
    ("M", (96, 43)),
    ("L", (110, 43)),
    ("C", ((119, 43), (125, 49), (125, 58))),
    ("C", ((125, 67), (119, 73), (109, 74))),
    ("L", (100, 74)),
    ("C", ((120, 75), (131, 84), (131, 97))),
    ("C", ((131, 108), (122, 116), (109, 116))),
    ("L", (92, 116)),
]


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def font(name: str, size: float, variation: str | None = None) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(FONT_DIR / name), max(1, round(size)))
    if variation:
        try:
            face.set_variation_by_name(variation)
        except (ValueError, OSError):
            pass
    return face


def sample_path(commands):
    points = []
    current = None
    for command in commands:
        kind = command[0]
        if kind == "M":
            current = command[1]
            points.append(current)
        elif kind == "L":
            current = command[1]
            points.append(current)
        elif kind == "C":
            p0 = current
            p1, p2, p3 = command[1]
            for step in range(1, 49):
                t = step / 48
                u = 1 - t
                points.append(
                    (
                        u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0],
                        u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1],
                    )
                )
            current = p3
    return points


def svg_path(commands) -> str:
    parts = []
    for command in commands:
        if command[0] in ("M", "L"):
            x, y = command[1]
            parts.append(f"{command[0]}{x:g} {y:g}")
        else:
            controls = " ".join(f"{x:g} {y:g}" for x, y in command[1])
            parts.append(f"C{controls}")
    return " ".join(parts)


def gradient_tile(width: int, height: int, radius: int) -> Image.Image:
    gradient = Image.new("RGB", (width, height))
    pixels = gradient.load()
    for y in range(height):
        for x in range(width):
            t = 0.56 * (x / max(1, width - 1)) + 0.44 * (y / max(1, height - 1))
            pixels[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(BADGE_START, BADGE_END))
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, width - 1, height - 1), radius=radius, fill=255)
    tile = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    tile.paste(gradient, (0, 0), mask)
    return tile


def paste_badge(layer: Image.Image, x: float, y: float, unit: float) -> None:
    size = max(2, round(160 * unit))
    radius = max(1, round(42 * unit))
    layer.alpha_composite(gradient_tile(size, size, radius), (round(x), round(y)))
    draw = ImageDraw.Draw(layer)
    stroke = max(1, round(13 * unit))
    for commands, colour in ((FIVE, WHITE), (THREE, AQUA)):
        points = [(x + px * unit, y + py * unit) for px, py in sample_path(commands)]
        draw.line(points, fill=colour + (255,), width=stroke, joint="curve")
        radius_px = stroke / 2
        for px, py in points:
            draw.ellipse((px - radius_px, py - radius_px, px + radius_px, py + radius_px), fill=colour + (255,))


def draw_tracked(draw: ImageDraw.ImageDraw, x: float, y: float, text: str, face, fill, tracking: float) -> None:
    for character in text:
        draw.text((x, y), character, font=face, fill=fill, anchor="ls")
        x += face.getlength(character) + tracking


def tracked_width(text: str, face, tracking: float) -> float:
    return sum(face.getlength(character) for character in text) + tracking * max(0, len(text) - 1)


def render_logo_layer(scale: float, dark: bool = False, icon_only: bool = False) -> Image.Image:
    if icon_only:
        layer = Image.new("RGBA", (round(160 * scale), round(160 * scale)), (0, 0, 0, 0))
        paste_badge(layer, 0, 0, scale)
        return layer

    layer = Image.new("RGBA", (round(520 * scale), round(200 * scale)), (0, 0, 0, 0))
    paste_badge(layer, 0, 20 * scale, scale)
    draw = ImageDraw.Draw(layer)
    ink = (248, 250, 255) if dark else INK
    subline = (180, 196, 233) if dark else SLATE

    number_face = font("bahnschrift.ttf", 86 * scale, "Bold")
    chinese_face = font("msyhbd.ttc", 64 * scale)
    draw.text((197 * scale, 110 * scale), "53", font=number_face, fill=ink, anchor="ls")
    draw.text((302 * scale, 110 * scale), "公司", font=chinese_face, fill=ink, anchor="ls")

    dot_radius = 7.2 * scale
    dot_x, dot_y = 454 * scale, 98 * scale
    draw.ellipse((dot_x - dot_radius, dot_y - dot_radius, dot_x + dot_radius, dot_y + dot_radius), fill=CORAL + (255,))

    small_face = font("seguisb.ttf", 16.5 * scale)
    draw_tracked(draw, 198 * scale, 150 * scale, "FIFTY-THREE COMPANY", small_face, subline, 3.3 * scale)
    return layer


def logo_svg(dark: bool = False) -> str:
    ink = "#F8FAFF" if dark else "#111A3D"
    subline = "#B4C4E9" if dark else "#4B5878"
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 200" role="img" aria-labelledby="title desc">
  <title id="title">53 公司</title>
  <desc id="desc">由蓝色渐变圆角徽章、白色数字 5、薄荷绿数字 3 与“53 公司”字标组成的标志。</desc>
  <defs>
    <linearGradient id="badge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3D70FF"/>
      <stop offset="1" stop-color="#152EA6"/>
    </linearGradient>
  </defs>
  <g id="mark" transform="translate(0 20)">
    <rect width="160" height="160" rx="42" fill="url(#badge)"/>
    <path d="{svg_path(FIVE)}" fill="none" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="{svg_path(THREE)}" fill="none" stroke="#86EAD7" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <g id="wordmark" fill="{ink}">
    <text x="197" y="110" font-family="Bahnschrift, 'Segoe UI', Arial, sans-serif" font-size="86" font-weight="700">53</text>
    <text x="302" y="110" font-family="'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', sans-serif" font-size="64" font-weight="700">公司</text>
    <circle cx="454" cy="98" r="7.2" fill="#FF7A59"/>
    <text x="198" y="150" font-family="'Segoe UI', Arial, sans-serif" font-size="16.5" font-weight="600" letter-spacing="3.3" fill="{subline}">FIFTY-THREE COMPANY</text>
  </g>
</svg>
'''


def icon_svg() -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" role="img" aria-labelledby="title desc">
  <title id="title">53 公司图标</title>
  <desc id="desc">蓝色渐变圆角方形徽章内的白色 5 与薄荷绿 3。</desc>
  <defs>
    <linearGradient id="badge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3D70FF"/>
      <stop offset="1" stop-color="#152EA6"/>
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="42" fill="url(#badge)"/>
  <path d="{svg_path(FIVE)}" fill="none" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="{svg_path(THREE)}" fill="none" stroke="#86EAD7" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
'''


def draw_dual_label(draw, x, y, english, chinese, size, fill, tracking, chinese_fill=None) -> None:
    english_face = font("seguisb.ttf", size)
    draw_tracked(draw, x, y, english, english_face, fill, tracking)
    gap = tracked_width(english, english_face, tracking) + size * 1.0
    chinese_face = font("msyh.ttc", size * 0.96)
    draw.text((x + gap, y), chinese, font=chinese_face, fill=chinese_fill or fill, anchor="ls")


def make_brand_board() -> Image.Image:
    S = 2
    width, height = 1800, 1200
    image = Image.new("RGB", (width * S, height * S), PAPER)
    draw = ImageDraw.Draw(image)

    # Top label
    top_face = font("seguisb.ttf", 16.5 * S)
    draw_tracked(draw, 95 * S, 94 * S, "BRAND IDENTITY   /   53 COMPANY", top_face, COBALT, 3.1 * S)

    # Primary logo
    logo = render_logo_layer(1.85 * S)
    image.paste(logo, (93 * S, 158 * S), logo)

    # Small description under the primary logo
    desc_face = font("msyh.ttc", 18 * S)
    draw.text((99 * S, 600 * S), "53 公司 · 品牌标志与基础视觉", font=desc_face, fill=SLATE, anchor="ls")

    # Brand idea on the right
    draw_dual_label(draw, 1225 * S, 252 * S, "BRAND IDEA", "品牌理念", 13.2 * S, COBALT, 2.6 * S)
    idea_face = font("msyhbd.ttc", 48 * S)
    draw.text((1222 * S, 340 * S), "连接想法，", font=idea_face, fill=INK, anchor="ls")
    draw.text((1222 * S, 407 * S), "向前一步。", font=idea_face, fill=INK, anchor="ls")
    spark_x, spark_y, spark_r = 1485 * S, 386 * S, 9 * S
    draw.ellipse((spark_x - spark_r, spark_y - spark_r, spark_x + spark_r, spark_y + spark_r), fill=CORAL)

    # Divider
    draw.line(((95 * S, 667 * S), (1705 * S, 667 * S)), fill=(218, 211, 199), width=max(1, round(1.5 * S)))

    # Dark background card
    card_y, card_h = 712, 388
    draw.rounded_rectangle((95 * S, card_y * S, (95 + 652) * S, (card_y + card_h) * S), radius=32 * S, fill=INK)
    dark_logo = render_logo_layer(0.86 * S, dark=True)
    image.paste(dark_logo, (round((95 + (652 - 520 * 0.86) / 2) * S), (card_y + 54) * S), dark_logo)
    draw_dual_label(draw, 133 * S, (card_y + card_h - 48) * S, "DARK BACKGROUND", "深色背景", 12.5 * S, (159, 178, 232), 2.25 * S)

    # Icon card
    icon_x, icon_w = 792, 300
    draw.rounded_rectangle((icon_x * S, card_y * S, (icon_x + icon_w) * S, (card_y + card_h) * S), radius=32 * S, fill=(252, 250, 246), outline=(228, 221, 209), width=max(1, round(1.5 * S)))
    icon = render_logo_layer(1.5 * S, icon_only=True)
    image.paste(icon, (round((icon_x + (icon_w - 240) / 2) * S), (card_y + 65) * S), icon)
    draw_dual_label(draw, (icon_x + 32) * S, (card_y + card_h - 48) * S, "APP ICON", "独立图标", 12.5 * S, SLATE, 2.25 * S)

    # Palette and typography column
    palette_x = 1150
    draw_dual_label(draw, palette_x * S, 723 * S, "COLOR PALETTE", "品牌色", 12.5 * S, INK, 2.5 * S)
    swatches = [
        ("COBALT", "#2F5FFF", COBALT),
        ("DEEP NAVY", "#111A3D", INK),
        ("AQUA", "#86EAD7", AQUA),
        ("CORAL", "#FF7A59", CORAL),
        ("PAPER", "#F5F1E9", PAPER),
    ]
    hex_face = font("seguisb.ttf", 12.5 * S)
    name_face = font("segoeui.ttf", 11.5 * S)
    for index, (name, value, colour) in enumerate(swatches):
        x = palette_x + index * 113
        y = 750
        outline = (213, 205, 192) if name == "PAPER" else None
        draw.rounded_rectangle((x * S, y * S, (x + 100) * S, (y + 100) * S), radius=20 * S, fill=colour, outline=outline, width=max(1, round(1.4 * S)))
        draw.text((x * S, 882 * S), value, font=hex_face, fill=INK, anchor="ls")
        draw.text((x * S, 902 * S), name, font=name_face, fill=SLATE, anchor="ls")

    draw_dual_label(draw, palette_x * S, 967 * S, "TYPOGRAPHY", "字体", 12.5 * S, INK, 2.5 * S)
    type_face = font("msyh.ttc", 15.5 * S)
    draw.text((palette_x * S, 1002 * S), "字标数字：Bahnschrift Bold", font=type_face, fill=SLATE, anchor="ls")
    draw.text((palette_x * S, 1032 * S), "中文与标题：微软雅黑 Bold", font=type_face, fill=SLATE, anchor="ls")
    draw.text((palette_x * S, 1062 * S), "辅助英文：Segoe UI Semibold", font=type_face, fill=SLATE, anchor="ls")

    # Footer
    draw.line(((95 * S, 1142 * S), (1705 * S, 1142 * S)), fill=(218, 211, 199), width=max(1, round(1.5 * S)))
    footer_cn = font("msyh.ttc", 13 * S)
    draw.text((95 * S, 1172 * S), "53 公司 · 品牌视觉提案", font=footer_cn, fill=(119, 128, 148), anchor="ls")
    footer_en = font("seguisb.ttf", 11.5 * S)
    right_text = "FIFTY-THREE COMPANY   /   VISUAL IDENTITY"
    right_width = tracked_width(right_text, footer_en, 2.2 * S)
    draw_tracked(draw, 1705 * S - right_width, 1172 * S, right_text, footer_en, (119, 128, 148), 2.2 * S)

    return image.resize((width, height), Image.Resampling.LANCZOS)


def main() -> None:
    HERE.mkdir(parents=True, exist_ok=True)

    (HERE / "53-logo-primary.svg").write_text(logo_svg(False), encoding="utf-8")
    (HERE / "53-logo-dark.svg").write_text(logo_svg(True), encoding="utf-8")
    (HERE / "53-logo-icon.svg").write_text(icon_svg(), encoding="utf-8")

    # 网站顶部品牌栏直接使用的版本
    public_logo = HERE.parent / "public" / "branding" / "53-logo-primary.svg"
    public_logo.parent.mkdir(parents=True, exist_ok=True)
    public_logo.write_text(logo_svg(False), encoding="utf-8")

    render_logo_layer(3, dark=False).save(HERE / "53-logo-primary.png")
    render_logo_layer(3, dark=True).save(HERE / "53-logo-dark.png")
    render_logo_layer(3.2, icon_only=True).save(HERE / "53-logo-icon.png")
    make_brand_board().save(HERE / "53-brand-preview.png")

    print("Generated 53 Company logo assets:")
    for file in sorted(HERE.iterdir()):
        if file.suffix in {".svg", ".png"}:
            print(f"  {file.name}  ({file.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
