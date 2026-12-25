"""Choose how much evidence a flag needs. Uses tuning data only (Mohler validation and SAF train)."""
import itertools

import numpy as np

from data import CACHE, VALID_EXERCISES, _parquet, mohler
from evaluate import embed
from kernel import expected_marks, similarities


def prepare(df, vec):
    return [(ix, similarities(vec[ix], df.text.to_numpy()[ix])) for ix in df.groupby("question_id").indices.values()]


def flag(groups, marks, sharp, gap, z, support, twin=0.5, prior=0.05, evidence=0.1):
    hit = np.zeros(len(marks), bool); miss = np.zeros(len(marks))
    for ix, sim in groups:
        m = marks[ix]; e, w = expected_marks(sim, m, sharp, prior); d = e - m
        # Typical size of a miss on this question, ignoring the largest tenth.
        size = np.sort(np.abs(d)); usual = np.sqrt((size[: max(3, int(np.ceil(0.9 * len(size))))] ** 2).mean())
        s = sim.copy(); np.fill_diagonal(s, -1); near = np.argsort(-s, axis=1, kind="stable")[:, :5]
        step = m[near] - m[:, None]; agree = (np.sign(step) == np.sign(d)[:, None]) & (np.abs(step) >= gap - 1e-9)
        close = np.take_along_axis(s, near, 1) >= twin
        hit[ix] = (np.abs(d) >= np.maximum(gap, z * usual)) & (w >= evidence) & ((agree & close).sum(1) >= support)
        miss[ix] = np.abs(d)
    return hit, miss


def slip_test(df, groups, eligible, params, rounds, seed, low=0.4, high=0.6):
    rng = np.random.default_rng(seed); n = max(3, round(0.03 * len(df))); clean = df["m"].to_numpy() / 5
    question = df.question_id.to_numpy(); names, code = np.unique(question, return_inverse=True); size = np.bincount(code)
    out = []
    for _ in range(rounds):
        ix = rng.choice(np.where(eligible)[0], n, replace=False); m = clean.copy(); step = rng.uniform(low, high, n)
        m[ix] = np.where(m[ix] - step >= 0, m[ix] - step, np.minimum(1, m[ix] + step))
        hit, _ = flag(groups, m, *params)
        far = np.abs(m - (np.bincount(code, m) / size)[code]); plain = np.zeros(len(m), bool); plain[np.argsort(-far, kind="stable")[: hit.sum()]] = True
        rest = np.setdiff1d(np.where(eligible)[0], ix); out.append((hit[ix].mean(), hit[rest].mean(), plain[ix].mean(), hit.mean()))
    return np.array(out)


def saf(split):
    d = _parquet("Short-Answer-Feedback/saf_communication_networks_english", "default", split); s = d.score.astype(float)
    d = d.assign(question_id=d.question, m=s / s.groupby(d.question).transform("max") * 5, text=d.provided_answer.str.strip())
    return d[d.groupby("question_id").text.transform("size") >= 5].reset_index(drop=True)


if __name__ == "__main__":
    base = CACHE / "base_onnx"
    S = saf("train"); sets = {"saf": (S, prepare(S, embed(base, S.text.tolist(), "saf_base")), np.ones(len(S), bool))}
    M = mohler(); keep = M.exercise.isin(VALID_EXERCISES).to_numpy(); v = embed(base, M.text.tolist(), "off_the_shelf")[keep]; M = M[keep].reset_index(drop=True); M["m"] = (M.mark_1 + M.mark_2) / 2
    sets["mohler"] = (M, prepare(M, v), ((M.mark_1 - M.mark_2).abs() < 0.01).to_numpy())
    rows = []
    for p in itertools.product((8, 12, 20), (0.25, 0.3, 0.35), (0, 1.5, 2, 2.5), (1, 3, 4)):
        r = {k: slip_test(*x, p, 5, 1).mean(0) for k, x in sets.items()}
        rows.append((np.mean([r[k][0] - 3 * r[k][1] for k in r]), p, *(x for k in r for x in (r[k][0], r[k][1], r[k][2]))))
    rows.sort(key=lambda r: -r[0]); print("score = slips found minus 3 x good marks flagged\n score  (sharp gap z support)   SAF found wrong no-text | Mohler found wrong no-text")
    for r in rows[:12]: print(f"{r[0]:6.3f}  {str(r[1]):24s} {r[2]:.2f} {r[3]:.3f} {r[4]:.2f} | {r[5]:.2f} {r[6]:.3f} {r[7]:.2f}")
    old = [r for r in rows if r[1] == (8, 0.25, 0, 1)][0]; print("before:", f"{old[0]:6.3f}  {str(old[1]):24s} {old[2]:.2f} {old[3]:.3f} {old[4]:.2f} | {old[5]:.2f} {old[6]:.3f} {old[7]:.2f}")
