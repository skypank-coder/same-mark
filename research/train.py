"""Fine-tune a small sentence encoder so that distance means "deserves the same mark".

The objective is metric learning for kernel regression: hide one answer's mark,
predict it from the other answers to the same question, and backpropagate the error.
Mohler exercises 2, 4, 6, 8, 10 and 12 are never touched here.

Each run resumes from the last finished epoch, so long training can be split up.
"""
import argparse
import json
import os
import time
from pathlib import Path

import numpy as np
import torch
from transformers import AutoModel, AutoTokenizer

from data import CACHE, TRAIN_EXERCISES, VALID_EXERCISES, mohler, scientsbank
from kernel import PRIOR, SHARPNESS

BASE = "sentence-transformers/all-MiniLM-L6-v2"


def encode(model, tok, texts):
    batch = tok(texts, padding=True, truncation=True, max_length=96, return_tensors="pt")
    hidden = model(**batch).last_hidden_state
    mask = batch["attention_mask"][..., None]
    return torch.nn.functional.normalize((hidden * mask).sum(1) / mask.sum(1), dim=1)


def loo_loss(vec, marks):
    sim = vec @ vec.T
    weight = torch.exp((sim - 1) * SHARPNESS) * (1 - torch.eye(len(marks)))
    rest = (marks.sum() - marks) / (len(marks) - 1)
    pred = (weight @ marks + PRIOR * rest) / (weight.sum(1) + PRIOR)
    return ((pred - marks) ** 2).mean(), ((rest - marks) ** 2).mean()


def groups(frame, key, col, scale):
    out = []
    for _, g in frame.groupby(key):
        marks = (g[col] / scale).to_numpy(np.float32)
        if len(g) >= 8 and marks.std() > 0.05:
            out.append((g.text.tolist(), marks))
    return out


def validate(model, tok, val):
    model.eval()
    ours, flat = 0.0, 0.0
    with torch.inference_mode():
        for texts, marks in val:
            a, b = loo_loss(encode(model, tok, texts), torch.tensor(marks))
            ours += a.item(); flat += b.item()
    model.train()
    return 1 - ours / flat


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=5)
    ap.add_argument("--threads", type=int, default=max(2, (os.cpu_count() or 4) - 3))
    args = ap.parse_args()
    torch.set_num_threads(args.threads); torch.manual_seed(7); rng = np.random.default_rng(7)

    m = mohler(); m["consensus"] = (m.mark_1 + m.mark_2) / 2
    train = groups(m[m.exercise.isin(TRAIN_EXERCISES)], "question_id", "consensus", 5) * 2
    train += groups(scientsbank(), "question", "mark", 1)
    val = groups(m[m.exercise.isin(VALID_EXERCISES)], "question_id", "consensus", 5)

    tok = AutoTokenizer.from_pretrained(BASE)
    model = AutoModel.from_pretrained(BASE)
    opt = torch.optim.AdamW(model.parameters(), lr=2e-5, weight_decay=0.01)
    ckpt = CACHE / "last.pt"; best_dir = CACHE / "best"; log = []; start = 0
    if ckpt.exists():
        state = torch.load(ckpt); model.load_state_dict(state["model"]); opt.load_state_dict(state["opt"])
        start, log = state["epoch"], state["log"]
    else:
        log.append({"epoch": 0, "val_r2": round(validate(model, tok, val), 4)}); print(log[-1], flush=True)
        model.save_pretrained(best_dir); tok.save_pretrained(best_dir)

    for epoch in range(start, args.epochs):
        t = time.time(); model.train(); total = 0.0
        for i in rng.permutation(len(train)):
            texts, marks = train[i]
            keep = rng.permutation(len(texts))[:32]
            loss, _ = loo_loss(encode(model, tok, [texts[j] for j in keep]), torch.tensor(marks[keep]))
            opt.zero_grad(); loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); total += loss.item()
        row = {"epoch": epoch + 1, "train_mse": round(total / len(train), 4), "val_r2": round(validate(model, tok, val), 4), "seconds": round(time.time() - t)}
        if row["val_r2"] > max(r["val_r2"] for r in log):
            model.save_pretrained(best_dir); tok.save_pretrained(best_dir); row["saved"] = True
        log.append(row); print(row, flush=True)
        torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "epoch": epoch + 1, "log": log}, ckpt)
        Path(__file__).with_name("training_log.json").write_text(json.dumps(log, indent=1))
