# Research

Run these from this folder, in this order. Datasets download on first use into `.cache`.

```
pip install -r requirements.txt
python fetch_model.py       # the standard model, the same file the app ships
python train.py --epochs 4  # optional: the custom model that was later dropped
python export.py            # optional: shrink the custom model for the browser
python evaluate.py --test   # optional: standard model against custom model, needs both
python tune.py              # choose the flag rule, tuning data only
python confirm.py           # final numbers with the rule frozen
python samples.py           # build the sample classes and the engine match test
```

| Data | Role |
|---|---|
| Mohler exercises 1, 3, 5, 7 and SciEntsBank train | Training the custom model |
| Mohler exercises 9, 11 | Validation and tuning |
| SAF train | Tuning the flag rule |
| Mohler exercises 2, 4, 6, 8, 10, 12 | Model comparison, then reported again with the final rule |
| SAF unseen questions, SciEntsBank unseen questions and unseen domains | Used once, for the final numbers |

What happened, in order:

1. The custom model had better validation scores (R squared 0.298 against 0.232) and was then scored on the test exercises next to the standard model. It did worse, so it was dropped. See `results.json`.
2. The first flag rule found 81% of slips on SAF train but also flagged 21% of good marks. SAF train became tuning data and the rule was made stricter: 4 of the 5 closest answers must have got a clearly different mark.
3. The rule was frozen and scored on three sets that had not been used. See `confirm.json`.
