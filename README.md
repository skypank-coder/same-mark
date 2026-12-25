<p align="center"><a href="https://same-mark.vercel.app"><img src="docs/banner.png" alt="Two answers to the same exam question say the same thing. One got 5 marks, the other got 2." width="100%"></a></p>

<h1 align="center">Same Mark</h1>

<p align="center"><b>Two students write the same answer. One gets 5, the other gets 2.<br>Same Mark finds that before the marks go back.</b></p>

<p align="center"><a href="https://same-mark.vercel.app"><b>Open the app</b></a> &nbsp;·&nbsp; <a href="https://youtu.be/z7RtAZ1oBmg"><b>Watch the demo</b></a> &nbsp;·&nbsp; <a href="#how-well-it-works"><b>See the test results</b></a></p>

<p align="center"><a href="https://github.com/skypank-coder/same-mark/actions/workflows/check.yml"><img src="https://github.com/skypank-coder/same-mark/actions/workflows/check.yml/badge.svg?branch=main" alt="Automatic checks"></a></p>

Most AI tools for teachers mark the student. This one checks the marking, for a teacher who works alone and has nobody to compare with. The AI runs inside the browser, so student work is never uploaded.

![A pair of answers is judged with the marks hidden. Then the marks 5 and 3 appear, and one fair mark is chosen for both.](docs/demo.gif)

## Try it in one minute

1. Open [same-mark.vercel.app](https://same-mark.vercel.app) and answer the question on the first screen. The two answers and their marks are real.
2. Choose **Check this whole class**. It compares 182 real answers and rings 9 marks in green.
3. Choose a ringed mark and judge the pair before you see what they got.

There is no account and no key. The first visit downloads a 23 MB model, so it can take about 10 seconds. To test your own upload, use [this example file](public/samples/example.csv).

## The problem

A [draft study of more than 30 million grades](https://hechingerreport.org/proof-points-last-name-skew-grades/) at one university found that students with surnames from U to Z got about 0.6 points less out of 100 than students from A to E. Work is usually sorted by name, so theirs is marked last.

For big exams, a second person often checks the marking. A teacher with one class usually has nobody.

## What it does

| Step | What happens |
|---|---|
| **Reads the marks you already have** | Drop in a CSV, paste cells from a spreadsheet, or use a Google Forms quiz export as it is. |
| **Rings the marks that look out of line** | It learns your own standard from your marks and shows where you moved away from it. |
| **Lets you judge again, blind** | You see two answers with the names and marks hidden. You decide first, then it shows what you gave. |
| **Checks if you got stricter** | It looks for a trend across the pile and compares it with 2,000 shuffled orders. |
| **Keeps a record** | Download the corrected marks, or print what you changed and why. |

It never marks a student, and it never suggests a mark by itself. You can always keep a difference and write down the reason.

| Every mark in the class, with the odd ones ringed | A simulated marker who gets stricter through the pile |
|---|---|
| ![A list of marks with three of them ringed in green](docs/mark-sheet.png) | ![A chart where marks fall as the pile goes on](docs/stricter.png) |

## How it works

```mermaid
flowchart LR
    A["Marked answers<br/>CSV, paste or Google Forms"] --> B["Language model<br/>turns each answer<br/>into 384 numbers"]
    B --> C["Hide one mark and<br/>predict it from marks on<br/>similar answers"]
    C --> D{"Far from the prediction,<br/>and 4 of the 5 closest<br/>answers disagree?"}
    D -- yes --> E["Blind second look"]
    D -- no --> F["Leave it alone"]
    E --> G["Corrected marks<br/>and a record"]
```

A small language model, all-MiniLM-L6-v2, turns each answer into a vector. It runs in a web worker on your device with Transformers.js and ONNX Runtime.

For every answer, the engine hides its mark and predicts it from your own marks on similar answers to the same question. This is leave-one-out kernel regression. A mark is ringed only when both of these are true:

- It sits at least 30% of the maximum away from the prediction.
- At least 4 of the 5 closest answers got a clearly different mark.

Similar wording can still mean something different. So the app also warns you when two answers use the same words in a different order, when only one of them says "not", and when the numbers differ.

| Part | Where |
|---|---|
| Marking engine, trend test, text checks, file reader | [`src/engine`](src/engine) |
| Model worker | [`src/model`](src/model) |
| Screens | [`src/screens`](src/screens) |
| Training, tuning and testing in Python | [`research`](research) |

## How well it works

I changed 3% of the marks in real datasets on purpose, by about half of the maximum, and counted how many the tool found. "Without reading" flags the same number of marks using only their distance from the average.

![Same Mark found 75, 49, 43 and 36 percent of the changed marks. Without reading the answers, 37, 13, 2 and 3 percent were found.](docs/results.png)

| Kind of answer | Answers | Slips found | Found without reading | Good marks flagged |
|---|---|---|---|---|
| Short computer science answers | 1,124 | 75% | 37% | 0.7% |
| Computer networking, new questions | 479 | 49% | 13% | 5% |
| School science, new subjects | 4,562 | 43% | 2% | 12% |
| School science, new questions | 733 | 36% | 3% | 15% |

**It works best on short, factual answers.** On longer answers and in school science it finds fewer than half of the slips and flags more marks that are fine.

<details>
<summary><b>How the tests were kept fair, and three more results</b></summary>

<br>

**Settings.** They were fixed before these runs. The last three sets had never been used for anything. The first was not used for tuning, but earlier versions had been scored on it.

**Compared with a second person.** Each computer science answer was marked by two people. Of the 108 marks flagged from one person's marking, the other person had moved 82% the same way by at least 1 out of 5. Picking marks at random with the same score gives 76%, so the gain is real but small.

**Trend test.** A marker who got stricter by 20% of the maximum was noticed 98% of the time, and 10% was noticed 38% of the time. With no change there was a false alarm 7% of the time.

**A model that was trained and dropped.** A custom encoder was trained on about 5,700 marked answers ([`train.py`](research/train.py)). It beat the standard model on the validation exercises and then lost to it on unseen exams, so the app ships the standard one. Both results are in [`results.json`](research/results.json).

</details>

## Limits

- It does not know the mark scheme. If every similar answer was marked wrong in the same way, it will not notice.
- It has only been tested on typed answers in English, and it cannot read handwriting.
- It needs at least 6 written answers to a question.

## Run it yourself

You need Node 22 or newer.

```
npm install
npm run dev
```

| Check | Command | What it covers |
|---|---|---|
| 45 unit tests | `npm test` | Engine, file reader, and an exact match with the Python engine |
| 9 browser tests | `npm run e2e` | Full journeys, an accessibility scan on desktop and phone, and no requests to other sites |

Run `npm run build` before the browser tests. To repeat the research, follow [`research/README.md`](research/README.md).

## Related work

This is not the first tool to compare marks on similar answers.

- [Even Hand](https://even-hand.vercel.app) measures how differently several teaching assistants marked one course. It is a desktop program and needs more than one marker.
- [How Consistent Are Humans When Grading Programming Assignments?](https://arxiv.org/abs/2409.12967) asked 28 people to grade the same student work and measured how much they differed.
- A [2013 paper](https://www.scitepress.org/Papers/2013/43856/43856.pdf) compared written feedback with marks to find uneven evaluations.

Same Mark is built for one marker. It learns that person's own standard, asks them to judge again with the marks hidden, and opens in a browser with nothing to install.

## Licence and credits

Code is under the [MIT licence](LICENSE). The answers come from Mohler ASAG, SAF and SciEntsBank, all shared under CC BY 4.0, and the model is shared under Apache 2.0. Full credits are in [NOTICES.md](NOTICES.md).
