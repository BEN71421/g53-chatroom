# -*- coding: utf-8 -*-
"""生成 VIP 会员权益图（白钻 / 金钻 / 红钻）。运行：python tools/generate_vip_image.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "vip" / "vip-tiers.png"
FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

W, H = 1600, 1000
S = 2  # 先画 2 倍大，再缩小，边缘更平滑

_font_cache = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(FONT_BOLD if bold else FONT_REGULAR, size * S)
    return _font_cache[key]


def lerp(c1, c2, t):
    a = np.array(c1, dtype=np.float32)
    b = np.array(c2, dtype=np.float32)
    return tuple(int(v) for v in (a + (b - a) * t))


def gradient_array(w, h, stops, direction="diag"):
    """在低分辨率生成渐变，再放大，避免占用太多内存。stops: [(t, (r,g,b)), ...]"""
    gw, gh = max(2, w // 8), max(2, h // 8)
    ys, xs = np.mgrid[0:gh, 0:gw].astype(np.float32)
    if direction == "vertical":
        t = ys / max(1, gh - 1)
    elif direction == "horizontal":
        t = xs / max(1, gw - 1)
    else:
        t = (xs / max(1, gw - 1) + ys / max(1, gh - 1)) / 2
    out = np.zeros((gh, gw, 3), dtype=np.float32)
    for i in range(len(stops) - 1):
        t0, c0 = stops[i]
        t1, c1 = stops[i + 1]
        seg = (t >= t0) & (t <= t1)
        local = np.clip((t - t0) / max(1e-6, t1 - t0), 0, 1)
        for ch in range(3):
            out[..., ch] = np.where(seg, c0[ch] + (c1[ch] - c0[ch]) * local, out[..., ch])
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
    return img.resize((w, h), Image.LANCZOS)


def make_background():
    gw, gh = 800, 500
    ys, xs = np.mgrid[0:gh, 0:gw].astype(np.float32)
    t = np.clip((xs / gw + ys / gh) / 2, 0, 1)
    c0 = np.array([8, 13, 32], dtype=np.float32)
    c1 = np.array([18, 26, 58], dtype=np.float32)
    c2 = np.array([30, 16, 40], dtype=np.float32)
    out = np.zeros((gh, gw, 3), dtype=np.float32)
    for ch in range(3):
        out[..., ch] = np.where(t < 0.52, c0[ch] + (c1[ch] - c0[ch]) * (t / 0.52), c1[ch] + (c2[ch] - c1[ch]) * ((t - 0.52) / 0.48))

    def glow(cx, cy, r, color, strength, power=2.0):
        d = np.sqrt(((xs - cx / 2) / (r / 2)) ** 2 + ((ys - cy / 2) / (r / 2)) ** 2)
        a = np.clip(1 - d, 0, 1) ** power * strength
        for ch in range(3):
            out[..., ch] += color[ch] * a

    glow(260, 250, 430, (106, 169, 255), 0.55)
    glow(800, 480, 470, (255, 194, 71), 0.32)
    glow(1360, 520, 460, (255, 67, 104), 0.42)
    bg = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB").resize((W * S, H * S), Image.LANCZOS)

    draw = ImageDraw.Draw(bg)
    for x, y, r, a in [
        (110, 120, 3, 90), (370, 70, 2, 80), (540, 150, 2.5, 80), (1060, 90, 2, 80),
        (1250, 160, 3, 85), (1480, 100, 2, 80), (80, 880, 2.5, 70), (1520, 860, 2, 70), (760, 60, 2, 70),
    ]:
        draw.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=(255, 255, 255, a))
    return bg


def rounded_gradient(canvas, box, radius, stops, direction="diag", outline=None, width=3):
    x, y, w, h = [v * S for v in box]
    r = radius * S
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
    grad = gradient_array(w, h, stops, direction)
    canvas.paste(grad, (x, y), mask)
    if outline:
        ImageDraw.Draw(canvas).rounded_rectangle(
            [x, y, x + w - 1, y + h - 1], radius=r, outline=outline, width=width * S
        )
    return x, y, w, h


def rounded_fill(canvas, box, radius, fill, outline=None, width=2):
    x, y, w, h = [v * S for v in box]
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle(
        [x, y, x + w - 1, y + h - 1], radius=radius * S, fill=fill,
        outline=outline, width=width * S if outline else 0,
    )


def shadow(canvas, box, radius, blur=20, dy=16, alpha=150):
    x, y, w, h = [v * S for v in box]
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle(
        [x, y + dy * S, x + w - 1, y + dy * S + h - 1], radius=radius * S, fill=(2, 4, 12, alpha)
    )
    layer = layer.filter(ImageFilter.GaussianBlur(blur * S))
    canvas.alpha_composite(layer)


def text(draw, xy, value, size, bold=False, fill="#ffffff", anchor="mm"):
    draw.text((xy[0] * S, xy[1] * S), value, font=font(size, bold), fill=fill, anchor=anchor)


def spaced_text(draw, cx, y, value, size, bold=True, fill="#ffffff", spacing=5, anchor="mm"):
    f = font(size, bold)
    widths = [draw.textlength(ch, font=f) for ch in value]
    total = sum(widths) + spacing * S * (len(value) - 1)
    x = cx * S - total / 2
    for ch, cw in zip(value, widths):
        draw.text((x, y * S), ch, font=f, fill=fill, anchor="lm")
        x += cw + spacing * S


def gradient_text(canvas, cx, cy, value, size, c1, c2, bold=True, anchor="mm", direction="vertical"):
    f = font(size, bold)
    probe = ImageDraw.Draw(Image.new("L", (8, 8)))
    box = probe.textbbox((0, 0), value, font=f, anchor=anchor)
    w, h = box[2] - box[0] + 4, box[3] - box[1] + 4
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text((-box[0] + 2, -box[1] + 2), value, font=f, fill=255, anchor=anchor)
    grad = gradient_array(w, h, [(0, c1), (1, c2)], direction)
    canvas.paste(grad, (int(cx * S + box[0] - 2), int(cy * S + box[1] - 2)), mask)


def diamond(draw, cx, cy, base, light, line, scale=1.0):
    s = S * scale
    pts = lambda arr: [(cx * S + x * s, cy * S + y * s) for x, y in arr]
    top = pts([(0, -40), (36, -9), (-36, -9)])
    whole = pts([(0, -40), (36, -9), (0, 50), (-36, -9)])
    draw.polygon(whole, fill=base)
    draw.polygon(top, fill=light)
    draw.line(pts([(-36, -9), (0, 50), (36, -9)]), fill=line, width=int(2.5 * S), joint="curve")
    draw.line(pts([(0, -40), (0, 50)]), fill=line, width=int(2.5 * S))
    draw.line(pts([(-36, -9), (36, -9)]), fill=line, width=int(2 * S))


def check(draw, x, y, color, check_color):
    r = 15
    draw.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=color)
    pts = [((x - 7) * S, y * S), ((x - 2) * S, (y + 5) * S), ((x + 8) * S, (y - 6) * S)]
    draw.line(pts, fill=check_color, width=int(3.2 * S), joint="curve")


CARD_W, CARD_H, CARD_Y = 470, 660, 225
WHITE = {
    "x": 60, "stops": [(0, (255, 255, 255)), (1, (228, 238, 251))], "outline": (207, 225, 245),
    "inner": (255, 255, 255, 150), "gem": ((198, 226, 250), (255, 255, 255), (255, 255, 255, 200)),
    "title": (33, 55, 77), "title2": (52, 92, 128), "en": (107, 141, 171), "divider": (199, 220, 240),
    "small": (88, 120, 148), "box_bg": (229, 241, 253), "box_outline": (185, 215, 240),
    "big": (47, 109, 159), "benefit": (42, 64, 85), "check_bg": (91, 155, 209), "check_fg": (255, 255, 255),
    "chip_bg": (227, 239, 250), "chip_outline": (169, 203, 232), "chip": (46, 95, 134),
    "name": "白钻", "en_name": "WHITE DIAMOND", "daily": "+20", "chip_text": "入门会员 · WHITE",
    "benefits": ["专属头像框", "专属名称样式"], "benefit_ys": [712, 772],
}
GOLD = {
    "x": 565, "stops": [(0, (43, 31, 10)), (1, (61, 43, 14))], "outline": (196, 147, 44),
    "inner": (255, 215, 122, 80), "gem": ((255, 201, 79), (255, 247, 214), (255, 243, 204, 220)),
    "title": (255, 212, 105), "title2": (255, 222, 128), "en": (213, 178, 108), "divider": (138, 104, 37),
    "small": (217, 184, 114), "box_bg": (74, 53, 17), "box_outline": (184, 138, 44),
    "big": (255, 212, 105), "benefit": (255, 229, 168), "check_bg": (224, 165, 43), "check_fg": (43, 31, 10),
    "chip_bg": (74, 53, 18), "chip_outline": (215, 164, 61), "chip": (255, 215, 122),
    "name": "金钻", "en_name": "GOLD DIAMOND", "daily": "+50", "chip_text": "进阶会员 · GOLD",
    "benefits": ["白钻全部权益", "专属文字颜色"], "benefit_ys": [712, 772],
}
RED = {
    "x": 1070, "stops": [(0, (42, 10, 20)), (1, (64, 15, 32))], "outline": (224, 70, 99),
    "inner": (255, 157, 176, 105), "gem": ((255, 78, 114), (255, 225, 232), (255, 225, 232, 220)),
    "title": (255, 143, 165), "title2": (255, 160, 180), "en": (227, 154, 168), "divider": (126, 36, 56),
    "small": (237, 162, 176), "box_bg": (82, 18, 36), "box_outline": (216, 56, 90),
    "big": (255, 157, 176), "benefit": (255, 211, 220), "check_bg": (240, 74, 105), "check_fg": (61, 13, 28),
    "chip_bg": (75, 16, 32), "chip_outline": (225, 70, 100), "chip": (255, 179, 194),
    "name": "红钻", "en_name": "RED DIAMOND", "daily": "+200", "chip_text": "顶级会员 · RED",
    "benefits": ["金钻全部权益", "更豪华的头像框与名称", "更华丽的专属文字效果"], "benefit_ys": [696, 746, 796],
}


def draw_card(canvas, data, is_red=False):
    x = data["x"]
    cx = x + CARD_W / 2
    draw = ImageDraw.Draw(canvas)
    # 卡片外发光（红钻最豪华）
    if is_red:
        glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        ImageDraw.Draw(glow).rounded_rectangle(
            [x * S - 8 * S, CARD_Y * S - 8 * S, (x + CARD_W) * S + 8 * S, (CARD_Y + CARD_H) * S + 8 * S],
            radius=44 * S, fill=(255, 60, 100, 95),
        )
        glow = glow.filter(ImageFilter.GaussianBlur(22 * S))
        canvas.alpha_composite(glow)
    shadow(canvas, (x, CARD_Y, CARD_W, CARD_H), 36)
    rounded_gradient(canvas, (x, CARD_Y, CARD_W, CARD_H), 36, data["stops"], outline=data["outline"], width=4 if is_red else 3)
    rounded_fill(canvas, (x + 22, CARD_Y + 22, CARD_W - 44, CARD_H - 44), 26, None, outline=data["inner"], width=2)

    draw = ImageDraw.Draw(canvas)
    if is_red:
        # 顶部“最豪华”标签
        rounded_fill(canvas, (x + 34, CARD_Y + 26, 128, 40), 14, (224, 70, 99))
        draw = ImageDraw.Draw(canvas)
        text(draw, (x + 98, CARD_Y + 46), "最 豪 华", 19, True, "#fff4f6")

    diamond(draw, cx, 305, data["gem"][0], data["gem"][1], data["gem"][2])
    gradient_text(canvas, cx, 408, data["name"], 66, data["title"], data["title2"])
    draw = ImageDraw.Draw(canvas)
    spaced_text(draw, cx, 462, data["en_name"], 18, True, data["en"], spacing=5)
    draw.line([((cx - 165) * S, 493 * S), ((cx + 165) * S, 493 * S)], fill=data["divider"], width=2 * S)

    text(draw, (cx, 530), "每日奖励", 22, True, data["small"])
    rounded_fill(canvas, (cx - 177, 552, 354, 104), 24, data["box_bg"], outline=data["box_outline"], width=2)
    draw = ImageDraw.Draw(canvas)
    num_font, unit_font = font(80, True), font(28, True)
    num_w = draw.textlength(data["daily"], font=num_font) / S
    unit_w = draw.textlength("53 币", font=unit_font) / S
    gap = 10
    start = cx - (num_w + gap + unit_w) / 2
    draw.text((start * S, 630 * S), data["daily"], font=num_font, fill=data["big"], anchor="ls")
    draw.text(((start + num_w + gap) * S, 630 * S), "53 币", font=unit_font, fill=data["big"], anchor="ls")

    for item, y in zip(data["benefits"], data["benefit_ys"]):
        check(draw, cx - 153, y, data["check_bg"], data["check_fg"])
        text(draw, (cx - 123, y), item, 27, True, data["benefit"], anchor="lm")

    if is_red:
        rounded_fill(canvas, (cx - 130, 826, 260, 42), 21, data["chip_bg"], outline=data["chip_outline"], width=2)
        text(ImageDraw.Draw(canvas), (cx, 847), data["chip_text"], 19, True, data["chip"])
    else:
        rounded_fill(canvas, (cx - 130, 827, 260, 46), 23, data["chip_bg"], outline=data["chip_outline"], width=2)
        text(ImageDraw.Draw(canvas), (cx, 850), data["chip_text"], 20, True, data["chip"])


def main():
    canvas = make_background().convert("RGBA")
    draw = ImageDraw.Draw(canvas)

    spaced_text(draw, 800, 56, "G5-3 CHATROOM · VIP MEMBERSHIP", 21, True, (159, 176, 210), spacing=6)
    gradient_text(canvas, 800, 110, "VIP 会员权益", 78, (255, 255, 255), (243, 182, 75))
    draw = ImageDraw.Draw(canvas)
    text(draw, (800, 176), "三种钻石会员 · 每日 53 币奖励 · 专属聊天室装扮", 25, False, (185, 198, 223))

    draw_card(canvas, WHITE)
    draw_card(canvas, GOLD)
    draw_card(canvas, RED, is_red=True)

    draw = ImageDraw.Draw(canvas)
    rounded_fill(canvas, (290, 922, 1020, 54), 27, (15, 22, 48), outline=(51, 64, 106), width=2)
    text(ImageDraw.Draw(canvas), (800, 949), "每位同学初始获得 100 53 币  ·  所有 VIP 申请自动通过  ·  每日 0:00（北京时间）发放", 23, False, (210, 219, 240))

    final = canvas.resize((W, H), Image.LANCZOS).convert("RGB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    final.save(OUT, "PNG", optimize=True)
    print(f"已生成 {OUT}（{OUT.stat().st_size} bytes, {W}x{H}）")


if __name__ == "__main__":
    main()
