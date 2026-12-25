"""Load the two open datasets used to train and test Second Marker.

Mohler ASAG (CC BY 4.0): 2,273 open-ended answers from a data structures course,
each marked independently by two people.
SciEntsBank (CC BY 4.0): school science answers with a five-way correctness label.
"""
import io
import json
import urllib.request
from pathlib import Path

import pandas as pd

CACHE = Path(__file__).parent / ".cache"
CACHE.mkdir(exist_ok=True)

TRAIN_EXERCISES = [1, 3, 5, 7]
VALID_EXERCISES = [9, 11]
TEST_EXERCISES = [2, 4, 6, 8, 10, 12]


def _parquet(repo, config, split):
    path = CACHE / f"{repo.replace('/', '_')}_{config}_{split}.pkl"
    if path.exists():
        return pd.read_pickle(path)
    index = json.load(urllib.request.urlopen(f"https://huggingface.co/api/datasets/{repo}/parquet"))
    parts = [pd.read_parquet(io.BytesIO(urllib.request.urlopen(u).read())) for u in index[config][split]]
    frame = pd.concat(parts, ignore_index=True)
    frame.to_pickle(path)
    return frame


def mohler():
    df = _parquet("nkazi/MohlerASAG", "raw", "open_ended").copy()
    df["question_id"] = df.id.str.rsplit(".", n=1).str[0]
    df["exercise"] = df.id.str[1:3].astype(int)
    # Exercises 11 and 12 were marked out of 10, the rest out of 5.
    scale = df.exercise.isin([11, 12]).map({True: 10.0, False: 5.0})
    df["mark_1"] = df.score_grader_1 / scale * 5
    df["mark_2"] = df.score_grader_2 / scale * 5
    df["text"] = df.student_answer.str.replace(r"<[^>]+>", " ", regex=True).str.replace(r"\s+", " ", regex=True).str.strip()
    df.loc[df.text == "", "text"] = "(blank)"
    return df.reset_index(drop=True)


def scientsbank():
    df = _parquet("nkazi/SciEntsBank", "default", "train").copy()
    df["mark"] = df.label.map({0: 1.0, 1: 0.0, 2: 0.5, 3: 0.0, 4: 0.0})
    df["text"] = df.student_answer.str.strip()
    return df


if __name__ == "__main__":
    m = mohler()
    print("mohler", len(m), "questions", m.question_id.nunique())
    s = scientsbank()
    print("scientsbank", len(s), s.columns.tolist(), s.label.value_counts().to_dict())
    print(s.groupby("label").student_answer.first().to_dict())
