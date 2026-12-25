"""The marking engine, in Python. src/engine mirrors this file for the browser.

For every answer we ask: going by this marker's own marks on the most similar
answers to the same question, what mark would they normally give this one?
"""
import numpy as np

import re

SHARPNESS = 12.0
PRIOR = 0.05


SHORT_WORDS = 3
SMALL = {"a", "an", "the", "of", "to", "in", "is", "it"}


def stem(word):
    w = re.sub(r"'s$|'$", "", word.lower())
    if len(w) > 5:
        w = re.sub(r"(ations?|ings?|ments?|edly|ers?|ies|ed|es|ly)$", "", w)
    elif len(w) > 3:
        w = re.sub(r"s$", "", w)
    return re.sub(r"e$", "", w)


def similarities(vectors, texts):
    """Cosine similarity, except that very short answers must share a word to count as alike."""
    sim = vectors @ vectors.T
    plain = [re.sub(r"\s+", " ", re.sub(r"[^\w\s]+", " ", t.lower())).strip() for t in texts]
    short = [set(map(stem, set(re.findall(r"[\w']+", t.lower())) - SMALL)) if len(t.split()) <= SHORT_WORDS else None for t in texts]
    for i in range(len(texts)):
        for j in range(len(texts)):
            if i != j and short[i] is not None and short[j] is not None and plain[i] != plain[j] and not short[i] & short[j]:
                sim[i, j] = 0.0
    return sim


def expected_marks(sim, marks, sharpness=SHARPNESS, prior=PRIOR):
    """Leave-one-out kernel regression. Returns expected marks and evidence weight."""
    n = len(marks)
    if n < 3:
        return np.array(marks, float), np.zeros(n)
    weight = np.exp((sim - 1.0) * sharpness)
    np.fill_diagonal(weight, 0.0)
    total = weight.sum(1)
    rest = (marks.sum() - marks) / (n - 1)
    return (weight @ marks + prior * rest) / (total + prior), total
