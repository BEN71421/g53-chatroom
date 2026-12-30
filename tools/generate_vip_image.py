# -*- coding: utf-8 -*-
"""生成 VIP 会员权益图（暖纸风格，与五三待办一致）。运行：python tools/generate_vip_image.py"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "vip" / "vip-tiers.png"
FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

W, H = 1600, 1000
S = 2


def px(v):
    return int(round(v * S))


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REGULAR, px(size))


def text(draw, xy, value, size, bold=False, fill="#1c2541", anchor="mm"):
    draw.text((px(xy[0]), px(xy[1])), value, font=font(size, bold), fill=fill, anchor=anchor)


def dotted_text(draw, xy, value, size, bold, fill, spacing=4, anchor="mm"):
    f = font(size, bold)
    widths = [draw.textlength(ch, font=f) for ch in value]
    gap = px(spacing)
    total = sum(widths) + gap * max(0, len(value) - 1)
    x = px(xy[0]) - total / 2
    for ch, width in zip(value, widths):
        draw.text((x, px(xy[1])), ch, font=f, fill=fill, anchor="lm" if anchor == "mm" else anchor)
        x += width + gap


def tape(canvas, cx, y, width, height, color, angle):
    layer = Image.new("RGBA", (px(width + 24), px(height + 24)), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rectangle([px(12), px(12), px(12 + width), px(12 + height)], fill=color)
    layer = layer.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(layer, (px(cx) - layer.width // 2, px(y) - layer.height // 2))


def dashed_line(draw, x1, x2, y, color, width=2, dash=12, gap=9):
    x = x1
    while x < x2:
        draw.line([(px(x), px(y)), (px(min(x + dash, x2)), px(y))], fill=color, width=px(width))
        x += dash + gap


def diamond(draw, cx, cy, base, light, line):
    top = [(px(cx), px(cy - 34)), (px(cx + 31), px(cy - 8)), (px(cx - 31), px(cy - 8))]
    whole = [(px(cx), px(cy - 34)), (px(cx + 31), px(cy - 8)), (px(cx), px(cy + 42)), (px(cx - 31), px(cy - 8))]
    draw.polygon(whole, fill=base)
    draw.polygon(top, fill=light)
    draw.line([whole[3], whole[2], whole[1]], fill=line, width=px(2), joint="curve")
    draw.line([whole[0], whole[2]], fill=line, width=px(2))
    draw.line([whole[3], whole[1]], fill=line, width=px(1.6))


def check(draw, x, y, color):
    r = 13
    draw.ellipse([px(x - r), px(y - r), px(x + r), px(y + r)], fill=color)
    draw.line(
        [(px(x - 6), px(y)), (px(x - 2), px(y + 4.5)), (px(x + 7), px(y - 5))],
        fill="#ffffff",
        width=px(2.8),
        joint="curve",
    )


TIERS = [
    {
        "x": 70, "name": "白钻", "en": "WHITE DIAMOND", "daily": "+20",
        "chip": "入门会员 · WHITE", "tint": "#4f6d88", "border": "#b9c9dc",
        "box": "#f1f6fc", "box_border": "#c6d5e5", "check": "#6189aa",
        "gem": ("#dceaf8", "#f5faff", "#9db6d2"), "tape": "#a9dfd5",
        "benefits": ["专属头像框", "专属名称样式"],
    },
    {
        "x": 565, "name": "金钻", "en": "GOLD DIAMOND", "daily": "+50",
        "chip": "进阶会员 · GOLD", "tint": "#8b611b", "border": "#dcc184",
        "box": "#fff6df", "box_border": "#e4cd98", "check": "#c69339",
        "gem": ("#f4cf7a", "#fff5d6", "#c99a36"), "tape": "#f0d79c",
        "benefits": ["白钻全部权益", "专属文字颜色"],
    },
    {
        "x": 1060, "name": "红钻", "en": "RED DIAMOND", "daily": "+200",
        "chip": "顶级会员 · RED", "tint": "#b14735", "border": "#df9f90",
        "box": "#fff0ea", "box_border": "#e6bcb0", "check": "#d26852",
        "gem": ("#eb9284", "#ffddd4", "#c25c4e"), "tape": "#f0b3a0",
        "benefits": ["金钻全部权益", "更豪华的头像框与名称", "更华丽的专属文字效果"],
    },
]


def make_background():
    canvas = Image.new("RGBA", (W * S, H * S), "#f3eee3")
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    # 上方一层柔白，和待办页的暖纸背景一致
    for y in range(0, px(360), 2):
        alpha = int(86 * (1 - y / px(360)))
        draw.rectangle([0, y, W * S, y + 2], fill=(255, 255, 255, alpha))
    # 细点阵
    for y in range(12, H, 24):
        for x in range(12, W, 24):
            draw.ellipse([px(x - 0.9), px(y - 0.9), px(x + 0.9), px(y + 0.9)], fill=(28, 37, 65, 26))
    canvas.alpha_composite(overlay)
    return canvas


def draw_card(canvas, data, idx):
    x, y, w, h = data["x"], 226, 470, 620
    draw = ImageDraw.Draw(canvas)
    # 微微错开的纸张阴影
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        [px(x + 3), px(y + 5), px(x + w + 3), px(y + h + 5)], radius=px(22), fill=(28, 37, 65, 38)
    )
    canvas.alpha_composite(shadow)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        [px(x), px(y), px(x + w), px(y + h)],
        radius=px(22), fill="#fffdf7", outline=data["border"], width=px(2),
    )
    cx = x + w / 2
    tape(canvas, cx, y - 2, 88, 22, data["tape"], -2.0 if idx != 1 else 1.6)
    draw = ImageDraw.Draw(canvas)

    if idx == 2:
        draw.rounded_rectangle([px(x + 36), px(y + 26), px(x + 164), px(y + 64)], radius=px(19), fill="#bf4c32")
        text(draw, (x + 100, y + 45), "最 豪 华", 17, True, "#fffdf7")

    diamond(draw, cx, y + 100, *data["gem"])
    text(draw, (cx, y + 196), data["name"], 54, True, data["tint"])
    dotted_text(draw, (cx, y + 244), data["en"], 15, True, "#7b86a0", spacing=3.2)
    dashed_line(draw, cx - 162, cx + 162, y + 274, "#ded6c6", 2, 10, 8)

    text(draw, (cx, y + 302), "每日奖励", 19, True, "#5e6985")
    draw.rounded_rectangle(
        [px(cx - 180), px(y + 324), px(cx + 180), px(y + 424)],
        radius=px(16), fill=data["box"], outline=data["box_border"], width=px(1.5),
    )
    num_font, unit_font = font(66, True), font(24, True)
    num_w = draw.textlength(data["daily"], font=num_font) / S
    unit_w = draw.textlength("五三币", font=unit_font) / S
    gap = 9
    start = cx - (num_w + gap + unit_w) / 2
    draw.text((px(start), px(y + 395)), data["daily"], font=num_font, fill=data["tint"], anchor="ls")
    draw.text((px(start + num_w + gap), px(y + 395)), "五三币", font=unit_font, fill=data["tint"], anchor="ls")

    start_y = y + 480 if len(data["benefits"]) == 2 else y + 448
    for i, item in enumerate(data["benefits"]):
        by = start_y + i * (40 if len(data["benefits"]) > 2 else 44)
        check(draw, cx - 152, by, data["check"])
        text(draw, (cx - 125, by), item, 23, True, "#1c2541", anchor="lm")

    draw.rounded_rectangle(
        [px(cx - 132), px(y + h - 62), px(cx + 132), px(y + h - 24)],
        radius=px(19), fill="#f3eee3", outline="#ded6c6", width=px(1.5),
    )
    text(draw, (cx, y + h - 43), data["chip"], 17, True, data["tint"])


def main():
    canvas = make_background()
    draw = ImageDraw.Draw(canvas)

    dotted_text(draw, (800, 64), "G5-3 CHATROOM · VIP MEMBERSHIP", 17, True, "#bf4c32", spacing=3.8)
    text(draw, (800, 118), "VIP 会员权益", 62, True, "#1c2541")
    text(draw, (800, 176), "三种钻石会员 · 每日领取 五三币 · 专属聊天室装扮", 23, False, "#5e6985")

    for i, tier in enumerate(TIERS):
        draw_card(canvas, tier, i)

    draw = ImageDraw.Draw(canvas)
    text(draw, (800, 904), "注册送 100 五三币 · 普通同学每日 +20 五三币 · VIP 每日 20 / 50 / 200 五三币", 21, True, "#4b5878")
    text(draw, (800, 945), "VIP 申请需管理员批准后扣除解锁费用并生效 · 每日 0:00（北京时间）发放", 19, False, "#6f7c98")

    final = canvas.resize((W, H), Image.Resampling.LANCZOS).convert("RGB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    final.save(OUT, "PNG", optimize=True)
    print(f"已生成 {OUT}（{OUT.stat().st_size} bytes, {W}x{H}）")


if __name__ == "__main__":
    main()
