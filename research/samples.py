"""Build the sample classes shown in the app. Only test exercises are used, which the model never trained on."""
import argparse
import json
from pathlib import Path

import numpy as np

from confirm import PARAMS
from data import CACHE, mohler
from evaluate import embed
from tune import flag, prepare

ROOT = Path(__file__).parent.parent
OUT = ROOT / "public" / "samples"
CREDIT = "Answers from the Mohler short answer dataset (Mohler, Bunescu and Mihalcea, 2011), shared under CC BY 4.0. Students are already anonymous in it."


def build(df, vec, column, title, note, name):
    questions = sorted(df.question_id.unique()); text = df.groupby("question_id").question.first()
    number = {q: i for i, q in enumerate(questions)}
    rows = [[f"Student {int(r.id[-2:]) + 1}", number[r.question_id], "" if r.text == "(blank)" else r.text, round(float(getattr(r, column)), 2)] for r in df.itertuples()]
    file = dict(title=title, note=note, questions=[dict(text=text[q].replace("<br>", " ").strip(), max=5) for q in questions], rows=rows)
    (OUT / f"{name}.json").write_text(json.dumps(file, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # Backup vectors, one signed byte per number, for browsers that cannot run the model.
    small = np.round(vec / np.abs(vec).max(1, keepdims=True) * 127).astype(np.int8); small.tofile(OUT / f"{name}.vec")
    unit = small / np.linalg.norm(small.astype(float), axis=1, keepdims=True)
    hit, _ = flag(prepare(df, unit), df[column].to_numpy() / 5, *PARAMS); found = np.where(hit)[0].tolist()
    print(name, len(rows), "rows,", len(questions), "questions, flagged rows", found)
    return found


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--exercise", type=int, default=6); args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    df = mohler(); vec = embed(CACHE / "base_onnx", df.text.tolist(), "off_the_shelf"); df["text"] = df.text.str.replace(chr(0xFFFD), '"')  # damaged quotes in the source
    df = df[df.exercise == args.exercise].sort_values("id"); vec = vec[df.index]; df = df.reset_index(drop=True); expected = {}
    expected["class"] = build(df, vec, "mark_1", "A real computer science class", f"These marks were given by the course's teaching assistant. {CREDIT}", "class")

    # Simulated marker: agreed marks, then up to 1.5 marks harsher by the last paper.
    rng = np.random.default_rng(4); place = df.id.str[-2:].astype(int).to_numpy(); share = place / place.max()
    fair = ((df.mark_1 + df.mark_2) / 2).to_numpy()
    df["tired"] = np.clip(np.round((fair - 1.5 * share + rng.normal(0, 0.25, len(df))) * 2) / 2, 0, 5)
    expected["tired"] = build(df, vec, "tired", "A tired marker (simulated)", f"These marks are not real. We took the average of two people's marks, then made them stricter towards the end of the pile. {CREDIT}", "tired")
    (ROOT / "tests" / "expected-flags.json").write_text(json.dumps(expected))
    raised = int((df.mark_2 - df.mark_1).iloc[expected["class"]].ge(1).sum()); print("other human gave at least 1 more to", raised, "of", len(expected["class"]))

    a, b = (df[df.id == i].iloc[0] for i in ("E06.Q07.A09", "E06.Q07.A06"))
    side = lambda r, low: dict(text=r.text, mark=float(r.mark_1), second=float(r.mark_2), low=low)
    opening = dict(question=a.question, max=5, a=side(a, False), b=side(b, True))
    (ROOT / "src" / "data" / "opening.json").write_text(json.dumps(opening, indent=2), encoding="utf-8"); print(opening)
