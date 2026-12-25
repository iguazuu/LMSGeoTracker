"""Ganti file Excel bawaan aplikasi.
Pakai:  python tools/perbarui-file-bawaan.py "Kalender LMS.xlsx"
Setelah itu unggah data/default-data.js ke GitHub. Pengguna akan diberi tahu
saat membuka aplikasi."""
import base64, hashlib, pathlib, sys

if len(sys.argv) != 2:
    sys.exit(__doc__)
raw = pathlib.Path(sys.argv[1]).read_bytes()
out = pathlib.Path(__file__).resolve().parent.parent / "data" / "default-data.js"
out.write_text(
    "/* File Excel bawaan (dibuat oleh tools/perbarui-file-bawaan.py). */\n"
    'window.DEFAULT_XLSX = { name: "Kalender LMS.xlsx", version: "%s", base64: "%s" };\n'
    % (hashlib.sha256(raw).hexdigest()[:16], base64.b64encode(raw).decode()),
    encoding="utf-8",
)
print("Tersimpan:", out)
