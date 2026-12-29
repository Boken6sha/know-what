"""Makes the small PDFs and their cover pictures in web/ from the downloaded originals (see QUELLEN.md).
Needs pymupdf and Pillow.

    python bauen.py ORDNER      the folder holds ltc.pdf, hanon.pdf, carcassi.pdf, foden.pdf and loc/003.jpg to loc/040.jpg
"""
import io
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pymupdf
from PIL import Image, ImageChops, ImageFilter

Image.MAX_IMAGE_PIXELS = None
WEB = Path(__file__).resolve().parent.parent / "web" / "noten"
WIDTH = 2200  # pixels per page: below about 2000 the thin staff lines break up
LIGHT = 185  # brighter than this is paper


def ink(image, box=None):
    """A page in pure black and white, as fax data: sharp and very small."""
    image = image.convert("L")
    if box:
        w, h = image.size
        image = image.crop((int(w * box[0]), int(h * box[1]), int(w * box[2]), int(h * box[3])))
    # The paper around each spot counts as white, so shadows vanish and thin lines stay.
    small = image.resize((image.width // 16, image.height // 16), Image.BOX)
    paper = small.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(3)).resize(image.size, Image.BILINEAR)
    image = ImageChops.invert(ImageChops.subtract(paper, image))
    image = image.resize((WIDTH, round(image.height * WIDTH / image.width)), Image.LANCZOS)
    image = image.point(lambda v: 255 if v > LIGHT else 0).convert("1", dither=Image.NONE)
    out = io.BytesIO()
    image.save(out, "TIFF", compression="group4", tiffinfo={278: image.height})  # one strip
    tiff = Image.open(out)
    [start], [size] = tiff.tag_v2[273], tiff.tag_v2[279]
    return out.getvalue()[start:start + size], image.size, tiff.tag_v2[262] == 1


def scan(name, pages, title, author):
    book = pymupdf.open()
    for data, (w, h), white_is_1 in pages:
        page = book.new_page(width=595, height=595 * h / w)
        # The library would unpack the fax data, so it goes in by hand, in place of a tiny picture.
        blank = io.BytesIO()
        Image.new("L", (page.number + 1, 1)).save(blank, "PNG")  # each one different, or they would share one place
        xref = page.insert_image(page.rect, stream=blank.getvalue(), keep_proportion=False)
        book.update_stream(xref, data, compress=False)
        for key, value in {"Width": w, "Height": h, "BitsPerComponent": 1, "ColorSpace": "/DeviceGray", "Filter": "/CCITTFaxDecode",
                           "DecodeParms": f"<</K -1/Columns {w}/Rows {h}/BlackIs1 {'true' if white_is_1 else 'false'}>>"}.items():
            book.xref_set_key(xref, key, str(value))
    book.set_metadata({"title": title, "author": author})
    book.save(WEB / name, garbage=1, deflate=True)


def violin(source):
    pages = [source / "loc" / f"{n:03}.jpg" for n in range(3, 41)]  # 002, 041 and 042 are adverts
    with ThreadPoolExecutor(4) as pool:
        scan("noten-eichberg.pdf", pool.map(lambda p: ink(Image.open(p), (0.08, 0.05, 0.915, 0.9)), pages),
             "Method for the Violin (1873)", "Julius Eichberg")


def guitar(source):
    pages = []
    for page in list(pymupdf.open(source / "foden.pdf"))[2:-1]:  # without the newer cover and the biography at the end
        zoom = 2675 / page.rect.width  # the scan's own size
        image = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), colorspace=pymupdf.csGRAY)
        pages.append(ink(Image.frombytes("L", (image.width, image.height), image.samples)))
    scan("noten-foden.pdf", pages, "Foden's Grand Method for Guitar, Book 1 (1920)", "William Foden")


def cover(name):
    page = pymupdf.open(WEB / f"noten-{name}.pdf")[0]
    zoom = 1040 / page.rect.width
    image = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), colorspace=pymupdf.csGRAY)
    image = Image.frombytes("L", (image.width, image.height), image.samples)
    image = image.resize((260, round(image.height * 260 / image.width)), Image.LANCZOS)
    image.quantize(8, dither=Image.Dither.NONE).save(WEB / f"noten-{name}.png", optimize=True)


def main(source):
    for name in ("ltc", "hanon", "carcassi"):  # these stay as they are, only packed tighter
        pymupdf.open(source / f"{name}.pdf").save(WEB / f"noten-{name}.pdf", garbage=4, deflate=True, deflate_images=True, deflate_fonts=True)
    violin(source)
    guitar(source)
    for name in ("ltc", "hanon", "carcassi", "foden", "eichberg"):
        cover(name)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
