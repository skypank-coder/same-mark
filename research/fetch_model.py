"""Copy the model the app ships into the research cache."""
import shutil
from pathlib import Path

from data import CACHE

SOURCE = Path(__file__).parent.parent / "public" / "models" / "all-MiniLM-L6-v2"

if __name__ == "__main__":
    shutil.copytree(SOURCE, CACHE / "base_onnx", dirs_exist_ok=True)
    print("ready")
