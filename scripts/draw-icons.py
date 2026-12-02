"""Draw the extension's slash and insertion cursor on a dark square. Standard library only."""
import struct
import zlib
from pathlib import Path


def color_at(x, y):
    # All coordinates use the same 32-unit drawing grid.
    if not (2 <= x < 30 and 2 <= y < 30):
        return (0, 0, 0, 0)
    if 7 <= y < 25 and 0 <= x - (16 - (y - 7) / 2) < 3.5:
        return (242, 201, 102, 255)
    if 18.5 <= x < 24.5 and 22 <= y < 24.5:
        return (239, 240, 239, 255)
    return (32, 34, 39, 255)


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def draw(size):
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            samples = [color_at((x + (dx + 0.5) / 4) * 32 / size,
                                (y + (dy + 0.5) / 4) * 32 / size)
                       for dy in range(4) for dx in range(4)]
            alpha_sum = sum(sample[3] for sample in samples)
            for channel in range(3):
                rows.append(round(sum(s[channel] * s[3] for s in samples) / alpha_sum) if alpha_sum else 0)
            rows.append(round(alpha_sum / len(samples)))
    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    icons = Path(__file__).resolve().parents[1] / "extension" / "icons"
    for size in (16, 32, 48, 128):
        (icons / f"icon-{size}.png").write_bytes(draw(size))
