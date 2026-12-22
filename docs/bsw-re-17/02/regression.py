import runpy
import sys
from pathlib import Path

folder = Path(__file__).resolve().parent
previous = folder.parent / "01"
sys.path.insert(0, str(previous))
import measure
import geometry

measure.url = measure.url.replace(":5711", ":5722")
measure.folder = folder
if __name__ == "__main__":
    runpy.run_path(str(folder / (sys.argv[1] + ".py")))
