"""Build a portable HTML app with no network or package dependencies."""
import argparse, subprocess
from pathlib import Path
root = Path(__file__).resolve().parent
src = root / "src"
args = argparse.ArgumentParser()
args.add_argument("--test", action="store_true", help="Run Node.js tests after the build")
args = args.parse_args()
page = (src/"index.html").read_text(encoding="utf8")
for key, path in [("license",root/"LICENSE"),("style",src/"style.css"), *[(x,src/(x+".js")) for x in ["tritone","prepare","trace","fidelity","export","worker","samples","app"]]]:
    body = path.read_text(encoding="utf8")
    if path.suffix == ".js" and "</script" in body.lower():
        raise ValueError(f"Unescaped script tag in {path}")
    assert page.count("{{"+key+"}}")==1, key
    page = page.replace("{{"+key+"}}", body)
out = root/"Raster2NURBS.html"
out.write_bytes(page.encode("utf8"))
# Publish the exact standalone build from the docs folder on GitHub Pages.
pages = root / "docs"
pages.mkdir(exist_ok=True)
(pages/"index.html").write_bytes(out.read_bytes())
(pages/".nojekyll").touch()
print("Built",out.name, out.stat().st_size,"bytes")
if args.test:
    for path in sorted((root/"tests").glob("*.cjs")):
        subprocess.run(["node",str(path)],cwd=root,check=True)
