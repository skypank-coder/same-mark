# Same Mark

**Two students write the same answer. One gets 5, the other gets 2. Same Mark finds that before the marks go back.**

Most AI tools for teachers mark the student. This one checks the marking, for a teacher who works alone and has nobody to compare with. A teacher loads the answers they have already marked, and Same Mark points to answers that read alike but got clearly different marks. The teacher compares each pair with the marks hidden, then decides what is fair.

[Open the app](https://skypank-coder.github.io/same-mark/)

![The opening screen shows two real answers that got 5 and 2](docs/opening.png)

## Why it matters

A [draft study of more than 30 million grades](https://hechingerreport.org/proof-points-last-name-skew-grades/) at one university found that students with surnames from U to Z got about 0.6 points less out of 100 than students from A to E. Work is usually sorted by name, so theirs is marked last. For big exams a second person often checks the marking. A teacher with one class usually has nobody.

## What it does

1. **Reads your marks.** Drop in a CSV, paste cells from a spreadsheet, or use a Google Forms quiz export as it is.
2. **Rings the marks that look out of line.** A mark is ringed when it sits at least 30% of the maximum away from your own usual standard, and at least 4 of the 5 most similar answers got a clearly different mark.
3. **Asks you to judge blind.** You see two answers without marks or names and say if they deserve the same mark. Then your marks are shown.
4. **Checks if you got stricter.** It looks for a trend across the pile and tests it against shuffled orders.
5. **Gives you a record.** Download the corrected marks, or print what you changed and why.

It never marks a student and never suggests a mark by itself. Everything runs in the browser, so student work is not uploaded anywhere.

## How it works

A small language model (all-MiniLM-L6-v2, 23 MB) turns each answer into a vector, inside a web worker on your device. For every answer, the engine hides its mark and predicts it from your own marks on similar answers to the same question. This is leave-one-out kernel regression. A large miss with enough support from close answers becomes a flag.

Simple text checks sit next to the model, because similar wording can still mean something different. The app warns you when two answers use the same words in a different order, when only one of them says "not", and when the numbers differ.

| Part | Where |
|---|---|
| Marking engine, trend test, text checks, file reader | [`src/engine`](src/engine) |
| Model worker | [`src/model`](src/model) |
| Screens | [`src/screens`](src/screens) |
| Training, tuning and testing in Python | [`research`](research) |

The Python engine produced the results below, and a test checks that the browser engine flags exactly the same marks.

## How well it works

3% of the marks in real datasets were changed on purpose by about half of the maximum. "Without reading" flags the same number of marks using only their distance from the average.

| Kind of answer | Answers | Slips found | Found without reading | Good marks flagged |
|---|---|---|---|---|
| Short computer science answers | 1,124 | 75% | 37% | 0.7% |
| Computer networking, new questions | 479 | 49% | 13% | 5% |
| School science, new questions | 733 | 36% | 3% | 15% |
| School science, new subjects | 4,562 | 43% | 2% | 12% |

Settings were fixed before these runs. The last three sets had never been used for anything. The first was not used for tuning, but earlier versions had been scored on it.

**It works best on short, factual answers.** On longer answers and in school science it finds fewer than half of the slips and flags more marks that are fine.

**Compared with a second person.** Each computer science answer was marked by two people. Of the 108 marks flagged from one person's marking, the other person had moved 82% the same way by at least 1 out of 5. Picking marks at random with the same score gives 76%, so the gain is real but small.

**Trend test.** A marker who got stricter by 20% of the maximum was noticed 98% of the time, and 10% was noticed 38% of the time. With no change there was a false alarm 7% of the time.

### A model that was trained and dropped

A custom encoder was trained on about 5,700 marked answers ([`train.py`](research/train.py)). It beat the standard model on the validation exercises and then lost to it on unseen exams, so the app ships the standard one. Both results are in [`results.json`](research/results.json).

## Related work

This is not the first tool to compare marks on similar answers.

- [Even Hand](https://even-hand.vercel.app) measures how differently several teaching assistants marked one course. It is a desktop program and needs more than one marker.
- The University of Zurich has a [grading platform](https://www.df.uzh.ch/static/ai-assisted-grading/features/automation/text-similarity-analysis) that groups similar answers.
- A [2013 paper](https://www.scitepress.org/Papers/2013/43856/43856.pdf) compared written feedback with marks to find uneven evaluations.

Same Mark is built for one marker. It learns that person's own standard, asks them to judge again with the marks hidden, and opens in a browser with nothing to install.

## Limits

- It does not know the mark scheme. If every similar answer was marked wrong in the same way, it will not notice.
- It has only been tested on typed answers in English, and it cannot read handwriting.
- It needs at least 6 written answers to a question.

## Run it

You need Node 22 or newer.

```
npm install
npm run dev
```

```
npm test          # engine, file reader, and match with the Python engine
npm run build
npm run e2e       # full journeys, accessibility scan, no outside requests
```

To repeat the research, install `research/requirements.txt`, download the base model as shown in [`research/README.md`](research/README.md), and run the scripts in the order listed there.

## Licence

Code is under the [MIT licence](LICENSE). Datasets, model and fonts are credited in [NOTICES.md](NOTICES.md).
