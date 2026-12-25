"""Measure Second Marker against people.

Setup: give it only ONE human's marks and the answers. It flags marks that look out
of line. Then look at what the OTHER human, marking the same answers independently,
decided. Settings are picked on the validation exercises. The test exercises are
only scored with the settings already fixed.
"""
import argparse
import itertools
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from data import CACHE, TEST_EXERCISES, VALID_EXERCISES, mohler
from kernel import expected_marks, similarities

HERE = Path(__file__).parent


def embed(folder, texts, name):
    """Vectors from an ONNX file. For our model this is the very file the app ships."""
    folder = Path(folder); model = folder / "onnx" / "model_quantized.onnx"; cached = CACHE / f"vec_{name}.npy"
    if cached.exists() and cached.stat().st_mtime > model.stat().st_mtime:
        return np.load(cached)
    options = ort.SessionOptions(); options.intra_op_num_threads = 4
    session = ort.InferenceSession(str(model), options); names = [i.name for i in session.get_inputs()]
    tok = Tokenizer.from_file(str(folder / "tokenizer.json")); tok.enable_truncation(512); tok.enable_padding()
    order = np.argsort([len(t) for t in texts]); out = np.zeros((len(texts), 384), np.float32)
    for i in range(0, len(order), 16):
        ix = order[i:i + 16]; enc = tok.encode_batch([texts[j] for j in ix])
        feed = dict(input_ids=[e.ids for e in enc], attention_mask=[e.attention_mask for e in enc], token_type_ids=[e.type_ids for e in enc])
        h = session.run(None, {n: np.array(feed[n], np.int64) for n in names})[0]
        k = np.array(feed["attention_mask"])[..., None]; v = (h * k).sum(1); out[ix] = v / np.linalg.norm(v, axis=1, keepdims=True)
    np.save(cached, out)
    return out


def flags(df, vec, col, sharp, prior, gap, evidence, twin):
    exp = np.full(len(df), np.nan); hit = np.zeros(len(df), bool)
    for ix in df.groupby("question_id").indices.values():
        marks = df[col].to_numpy()[ix] / 5
        sim = similarities(vec[ix], df.text.to_numpy()[ix])
        e, w = expected_marks(sim, marks, sharp, prior); exp[ix] = e
        np.fill_diagonal(sim, -1)
        d = e - marks; g = marks[None, :] - marks[:, None]
        has_twin = ((sim >= twin) & (np.sign(g) == np.sign(d)[:, None]) & (np.abs(g) >= gap - 1e-9)).any(1)
        hit[ix] = (np.abs(d) >= gap) & (w >= evidence) & has_twin
    return exp * 5, hit


def judge(df, exp, hit, mine, other):
    """Backed = the other human also moved the mark by at least 1 of 5 in the same direction."""
    a, b = df[mine].to_numpy(), df[other].to_numpy()
    d = np.sign(exp - a); backed = d * (b - a) >= 1
    # Fair baseline: the same direction and the same original mark, but any answer.
    base = np.array([(d[i] * (b[a == a[i]] - a[i]) >= 1).mean() for i in np.where(hit)[0]])
    return backed[hit], base


def summary(df, vec, params, rng):
    rows, B, S = {}, [], []
    for mine, other in (("mark_1", "mark_2"), ("mark_2", "mark_1")):
        exp, hit = flags(df, vec, mine, *params)
        backed, base = judge(df, exp, hit, mine, other)
        rows[mine] = dict(answers=len(df), flagged=int(hit.sum()), backed=round(float(backed.mean()), 3) if len(backed) else None, baseline=round(float(base.mean()), 3) if len(base) else None)
        B.append(backed); S.append(base)
        a, b = df[mine].to_numpy(), df[other].to_numpy()
        flat = df.groupby("question_id")[mine].transform("mean").to_numpy()
        rows[mine]["signal_with_text"] = round(float(np.corrcoef(exp - a, b - a)[0, 1]), 3)
        rows[mine]["signal_without_text"] = round(float(np.corrcoef(flat - a, b - a)[0, 1]), 3)
    b, s = np.concatenate(B).astype(float), np.concatenate(S)
    if len(b):
        boot = [np.mean((b - s)[rng.integers(0, len(b), len(b))]) for _ in range(2000)]
        rows["both"] = dict(flagged=len(b), backed=round(b.mean(), 3), baseline=round(s.mean(), 3), lift=round((b - s).mean(), 3), lift_95=[round(float(x), 3) for x in np.percentile(boot, [2.5, 97.5])])
    return rows


def planted(df, vec, params, rng, rounds=20):
    """Take answers where both humans agree, slip 3% of marks by 2 to 3 points, see how many are found."""
    agree = (df.mark_1 - df.mark_2).abs() < 0.01
    clean = df.copy(); clean["m"] = (df.mark_1 + df.mark_2) / 2
    found = total = false = kept = 0
    for _ in range(rounds):
        pool = np.where(agree)[0]; ix = rng.choice(pool, int(0.03 * len(df)), replace=False)
        t = clean.copy(); m = t["m"].to_numpy().copy(); step = rng.integers(2, 4, len(ix))
        m[ix] = np.where(m[ix] - step >= 0, m[ix] - step, m[ix] + step); t["m"] = m
        _, hit = flags(t, vec, "m", *params)
        found += hit[ix].sum(); total += len(ix)
        rest = np.setdiff1d(pool, ix); false += hit[rest].sum(); kept += len(rest)
    return dict(slips_found=round(found / total, 3), wrongly_flagged=round(false / kept, 4))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--test", action="store_true"); args = ap.parse_args()
    df = mohler(); texts = df.text.tolist()
    models = {"off_the_shelf": CACHE / "base_onnx", "ours": CACHE / "ours_onnx"}
    report = {}
    for name, path in models.items():
        vec = embed(path, texts, name); val = df.exercise.isin(VALID_EXERCISES).to_numpy(); test = df.exercise.isin(TEST_EXERCISES).to_numpy()
        V = df[val].reset_index(drop=True); best = None
        for p in itertools.product((5, 8, 12, 20), (0.05,), (0.25, 0.3, 0.4), (0.1, 0.3), (0.5, 0.6, 0.7)):
            r = summary(V, vec[val], p, np.random.default_rng(1)).get("both")
            if r and r["flagged"] >= 20 and (best is None or r["lift"] * r["flagged"] ** 0.5 > best[0]):
                best = (r["lift"] * r["flagged"] ** 0.5, p)
        params = best[1]; report[name] = dict(settings=dict(zip(("sharpness", "prior", "min_gap", "min_evidence", "min_twin"), params)), validation=summary(V, vec[val], params, np.random.default_rng(1)))
        if args.test:
            T = df[test].reset_index(drop=True)
            report[name]["test"] = summary(T, vec[test], params, np.random.default_rng(1))
            report[name]["test_planted"] = planted(T, vec[test], params, np.random.default_rng(2))
    print(json.dumps(report, indent=1))
    if args.test:
        (HERE / "results.json").write_text(json.dumps(report, indent=1))
