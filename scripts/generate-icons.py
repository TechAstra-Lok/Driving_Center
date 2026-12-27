"""Generate crisp PWA PNG icons + SVG mark using Python stdlib only."""
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def write_png(path, width, height, rgba_bytes):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def clamp01(v):
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def blend(bg, fg, a):
    a = clamp01(a)
    inv = 1.0 - a
    return (
        int(bg[0] * inv + fg[0] * a),
        int(bg[1] * inv + fg[1] * a),
        int(bg[2] * inv + fg[2] * a),
        255,
    )


def dist_to_segment(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    c1 = vx * wx + vy * wy
    if c1 <= 0:
        return math.hypot(px - ax, py - ay)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - bx, py - by)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def render_icon(size, maskable=False, rounded=True):
    # Safe zone for maskable icons: draw emblem within central 68%
    emblem_scale = 0.64 if maskable else 0.78
    bg_dark = (17, 22, 29, 255)       # #11161d asphalt slate
    bg_mid = (26, 33, 44, 255)        # subtle gradient
    crimson = (185, 28, 28, 255)      # #b91c1c signal crimson
    amber = (245, 158, 11, 255)       # #f59e0b road marking amber
    white = (248, 250, 252, 255)

    buf = bytearray(size * size * 4)
    cx = size * 0.5
    cy = size * 0.5
    half = size * 0.5
    corner = size * 0.22 if (rounded and not maskable) else 0.0

    # Figure-8 twin circle geometry inside emblem box
    r_loop = size * emblem_scale * 0.24
    sep = r_loop * 0.96
    stroke_outer = max(2.0, size * emblem_scale * 0.088)
    stroke_inner = max(1.0, size * emblem_scale * 0.022)

    for y in range(size):
        gy = y / max(1, size - 1)
        base_r = int(bg_dark[0] + (bg_mid[0] - bg_dark[0]) * (1 - gy))
        base_g = int(bg_dark[1] + (bg_mid[1] - bg_dark[1]) * (1 - gy))
        base_b = int(bg_dark[2] + (bg_mid[2] - bg_dark[2]) * (1 - gy))
        row_bg = (base_r, base_g, base_b, 255)

        for x in range(size):
            px = x + 0.5
            py = y + 0.5
            idx = (y * size + x) * 4

            # Rounded rect alpha for non-maskable icons
            alpha_bg = 1.0
            if corner > 0:
                dx = max(abs(px - cx) - (half - corner), 0.0)
                dy = max(abs(py - cy) - (half - corner), 0.0)
                d_rect = math.hypot(dx, dy) - corner
                alpha_bg = clamp01(0.5 - d_rect)
                if alpha_bg <= 0:
                    buf[idx : idx + 4] = bytes((0, 0, 0, 0))
                    continue

            col = row_bg

            # Top accent highway stripe (crimson bar)
            bar_w = size * emblem_scale * 0.55
            bar_y = cy - r_loop * 1.48
            bar_h = max(2.0, size * emblem_scale * 0.045)
            d_bar = dist_to_segment(px, py, cx - bar_w * 0.5, bar_y, cx + bar_w * 0.5, bar_y)
            if d_bar < bar_h + 1.5:
                col = blend(col, crimson, clamp01((bar_h - d_bar) + 0.5))

            # Subtle outer ring emblem frame
            d_frame = abs(math.hypot(px - cx, py - cy) - (size * emblem_scale * 0.49))
            frame_w = max(1.0, size * 0.009)
            if d_frame < frame_w + 1.5:
                col = blend(col, (148, 163, 184, 255), clamp01((frame_w - d_frame) + 0.5) * 0.35)

            # Figure-8 asphalt road track (two overlapping rings)
            d_left = abs(math.hypot(px - (cx - sep), py - cy) - r_loop)
            d_right = abs(math.hypot(px - (cx + sep), py - cy) - r_loop)
            d_fig = min(d_left, d_right)

            # White outer marking halo
            if d_fig < stroke_outer + 2.0:
                col = blend(col, white, clamp01((stroke_outer - d_fig) + 0.5))

            # Amber inner centerline on the Figure-8
            if d_fig < stroke_inner + 1.5:
                # subtle dashed effect along angle
                angle_l = math.atan2(py - cy, px - (cx - sep))
                angle_r = math.atan2(py - cy, px - (cx + sep))
                ang = angle_l if d_left <= d_right else angle_r
                dash = math.sin(ang * 10.0) > -0.25
                if dash:
                    col = blend(col, amber, clamp01((stroke_inner - d_fig) + 0.5))

            # Bottom anchor dot bar (road direction marker)
            bot_y = cy + r_loop * 1.48
            d_bot = dist_to_segment(px, py, cx - bar_w * 0.32, bot_y, cx + bar_w * 0.32, bot_y)
            if d_bot < bar_h * 0.8 + 1.5:
                col = blend(col, amber, clamp01((bar_h * 0.8 - d_bot) + 0.5))

            buf[idx] = col[0]
            buf[idx + 1] = col[1]
            buf[idx + 2] = col[2]
            buf[idx + 3] = int(col[3] * alpha_bg)

    return buf


svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="New Ilam Panchthar Motor Driving Center">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1a212c"/>
      <stop offset="100%" stop-color="#11161d"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="108" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="196" fill="none" stroke="#94a3b8" stroke-opacity="0.32" stroke-width="5"/>
  <rect x="148" y="102" width="216" height="18" rx="9" fill="#b91c1c"/>
  <circle cx="164" cy="256" r="92" fill="none" stroke="#f8fafc" stroke-width="34"/>
  <circle cx="348" cy="256" r="92" fill="none" stroke="#f8fafc" stroke-width="34"/>
  <circle cx="164" cy="256" r="92" fill="none" stroke="#f59e0b" stroke-width="8" stroke-dasharray="24 18"/>
  <circle cx="348" cy="256" r="92" fill="none" stroke="#f59e0b" stroke-width="8" stroke-dasharray="24 18"/>
  <rect x="192" y="392" width="128" height="14" rx="7" fill="#f59e0b"/>
</svg>
"""

with open(os.path.join(OUT_DIR, "icon.svg"), "w", encoding="utf-8") as f:
    f.write(svg)

write_png(os.path.join(OUT_DIR, "pwa-192x192.png"), 192, 192, render_icon(192, maskable=False, rounded=True))
write_png(os.path.join(OUT_DIR, "pwa-512x512.png"), 512, 512, render_icon(512, maskable=False, rounded=True))
write_png(os.path.join(OUT_DIR, "pwa-maskable-512x512.png"), 512, 512, render_icon(512, maskable=True, rounded=False))
write_png(os.path.join(OUT_DIR, "apple-touch-icon.png"), 180, 180, render_icon(180, maskable=True, rounded=False))
print("Generated PWA icons in", OUT_DIR)
