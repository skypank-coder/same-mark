"""Final numbers, with every setting already frozen in tune.py.

Slip test: take real marked answers, move 3% of the marks by about half of the maximum,
and count how many of those the tool finds. "No reading" flags the same number of marks
by distance from the question's average, without looking at the answers.
Drift test: make a marker steadily stricter through the pile and see how often it is noticed.
"""
import json

import numpy as np

from data import CACHE, TEST_EXERCISES, _parquet, mohler
from evaluate import HERE, embed
from kernel import expected_marks
from tune import flag, prepare, saf, slip_test

FROZEN = dict(sharpness=8, min_gap=0.3, usual_misses=0, support=4)
PARAMS = tuple(FROZEN.values())


def report(df, vec, eligible, low=0.4, high=0.6, rounds=40):
    r = slip_test(df, prepare(df, vec), eligible, PARAMS, rounds, 11, low, high); mean = r.mean(0).round(3).tolist()
    return dict(answers=len(df), questions=int(df.question_id.nunique()), found=mean[0], found_range=np.percentile(r[:, 0], [2.5, 97.5]).round(3).tolist(), good_marks_flagged=mean[1], found_without_reading=mean[2])


def scientsbank(split):
    d = _parquet("nkazi/SciEntsBank", "default", split); d = d.assign(question_id=d.question, m=d.label.map({0: 5.0, 1: 0.0, 2: 2.5, 3: 0.0, 4: 0.0}), text=d.student_answer.str.strip())
    return d[d.groupby("question_id").text.transform("size") >= 5].reset_index(drop=True)


def human_check(df, vec, rng):
    groups = prepare(df, vec); B, S = [], []
    for mine, other in (("mark_1", "mark_2"), ("mark_2", "mark_1")):
        a, b = df[mine].to_numpy(), df[other].to_numpy(); hit, _ = flag(groups, a / 5, *PARAMS); e = np.zeros(len(a))
        for ix, sim in groups: e[ix] = expected_marks(sim, a[ix], PARAMS[0])[0]
        d = np.sign(e - a); B.append((d * (b - a) >= 1)[hit]); S.append(np.array([(d[i] * (b[a == a[i]] - a[i]) >= 1).mean() for i in np.where(hit)[0]]))
    b, s = np.concatenate(B).astype(float), np.concatenate(S); boot = [np.mean((b - s)[rng.integers(0, len(b), len(b))]) for _ in range(4000)]
    return dict(flagged=len(b), backed=round(b.mean(), 3), by_chance=round(s.mean(), 3), difference_95=np.percentile(boot, [2.5, 97.5]).round(3).tolist(), by_marker=[dict(flagged=len(x), backed=round(float(x.mean()), 3), by_chance=round(float(y.mean()), 3)) for x, y in zip(B, S)])


def drift_test(df, vec, rng, runs=60, shuffles=400):
    groups = prepare(df, vec); clean = ((df.mark_1 + df.mark_2) / 2).to_numpy() / 5; seat = df.id.str[-2:].astype(int).to_numpy(); seats = np.unique(seat); ex = df.exercise.to_numpy(); out = {}
    for strength in (0.0, 0.1, 0.2, 0.3):
        seen = total = 0
        for run in range(runs):
            e0 = TEST_EXERCISES[run % len(TEST_EXERCISES)]; keep = ex == e0; order = rng.permutation(len(seats)); place = order[np.searchsorted(seats, seat)] / (len(seats) - 1)
            m = np.clip(clean - strength * place, 0, 1); r = np.full(len(m), np.nan)
            for ix, sim in groups:
                if keep[ix[0]]: r[ix] = m[ix] - expected_marks(sim, m[ix], PARAMS[0])[0]
            k = keep & ~np.isnan(r); x = np.unique(place[k]); y = np.array([r[k & (place == p)].mean() for p in x]); xc = x - x.mean(); slope = xc @ y / (xc @ xc)
            null = np.array([xc @ rng.permutation(y) for _ in range(shuffles)]) / (xc @ xc); p = (np.sum(np.abs(null) >= abs(slope)) + 1) / (shuffles + 1)
            total += 1; seen += p < 0.05 and abs(slope) * (x[-1] - x[0]) >= 0.05
        out[f"{strength:.1f}"] = round(seen / total, 3)
    return out


if __name__ == "__main__":
    base = CACHE / "base_onnx"; out = dict(settings=FROZEN, untouched={}, seen_before={})
    for name, d, lo, hi in (("saf_unseen_questions", saf("test_unseen_questions"), 0.4, 0.6), ("scientsbank_unseen_questions", scientsbank("test_uq"), 0.5, 0.5), ("scientsbank_unseen_domains", scientsbank("test_ud"), 0.5, 0.5)):
        out["untouched"][name] = report(d, embed(base, d.text.tolist(), name), np.ones(len(d), bool), lo, hi, 20); print(name, out["untouched"][name], flush=True)
    m = mohler(); keep = m.exercise.isin(TEST_EXERCISES).to_numpy(); v = embed(base, m.text.tolist(), "off_the_shelf")[keep]; t = m[keep].reset_index(drop=True); t["m"] = (t.mark_1 + t.mark_2) / 2
    out["seen_before"]["mohler_slips"] = report(t, v, ((t.mark_1 - t.mark_2).abs() < 0.01).to_numpy()); print("mohler", out["seen_before"]["mohler_slips"], flush=True)
    out["seen_before"]["mohler_second_human"] = human_check(t, v, np.random.default_rng(5)); print("human", out["seen_before"]["mohler_second_human"], flush=True)
    out["drift_noticed"] = drift_test(t, v, np.random.default_rng(6)); print("drift", out["drift_noticed"], flush=True)
    (HERE / "confirm.json").write_text(json.dumps(out, indent=1))
