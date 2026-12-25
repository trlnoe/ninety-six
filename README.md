<div align="center">

<img src="docs/assets/logo.svg" width="88" alt="Ninety-Six logo" />

# Ninety-Six

**5,000 words. 96% of spoken English.**
<br/>
**5.000 từ. Nói được 96% tiếng Anh giao tiếp.**

Free, open, no-login speaking practice for the 5,000 most frequent words of spoken American English,<br/>
built for Vietnamese learners.

**A fully non-profit project:** free, no ads, no accounts, no data collection.<br/>
**Dự án phi lợi nhuận hoàn toàn:** miễn phí, không quảng cáo, không tài khoản, không thu thập dữ liệu.

[![Live site](https://img.shields.io/badge/học_ngay-ninety--six--speak.vercel.app-4f46e5?style=for-the-badge&logo=vercel&logoColor=white)](https://ninety-six-speak.vercel.app)

[![CI](https://github.com/trlnoe/ninety-six/actions/workflows/ci.yml/badge.svg)](https://github.com/trlnoe/ninety-six/actions/workflows/ci.yml)
![L1 lessons](https://img.shields.io/badge/L1_lessons-53%2F53-10b981)
![Words](https://img.shields.io/badge/lemmas-5%2C062-6366f1)
![No login](https://img.shields.io/badge/login-none-0ea5e9)
[![Next.js](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs)](https://nextjs.org)
[![Python](https://img.shields.io/badge/Python-3.12-3776ab?logo=python&logoColor=white)](https://www.python.org)
[![Code licence: MIT](https://img.shields.io/badge/code-MIT-yellow)](LICENSE)

</div>

---

<p align="center">
  <img src="docs/assets/home.png" width="66%" alt="Home: all units by level" />
  &nbsp;
  <img src="docs/assets/review.png" width="27%" alt="Review: two-way multiple choice" />
</p>

## 🇻🇳 Dành cho người học

Mở **[ninety-six-speak.vercel.app](https://ninety-six-speak.vercel.app)** và học ngay. Không cần tài khoản: tiến độ, bản ghi âm và điểm XP lưu trong trình duyệt của bạn, có thể tải về bất cứ lúc nào.

Mỗi bài học là một tập trong câu chuyện của **Boy**, sinh viên Việt Nam ở Chicago, cùng bạn cùng phòng Jake, chú chó Captain, ông hàng xóm Walter và cả nhóm bạn. Một bài đi qua 5 bước:

| | Bước | Bạn làm gì |
|---|---|---|
| 📖 | **Từ vựng** | Nghe, đọc câu ví dụ, đoán nghĩa rồi lật thẻ. Mỗi từ có IPA, trọng âm, nghĩa tiếng Việt và cụm từ hay đi kèm. |
| ⚡ | **Luyện nhanh** | Trò chơi chọn nghĩa, điền chỗ trống, nghe và chọn từ. |
| 🎭 | **Hội thoại & đóng vai** | Hội thoại đời thường có dùng mọi từ của bài. Bạn nhập vai một nhân vật và nói phần của mình. |
| 🎯 | **Nhiệm vụ nói** | Tự nói câu của mình với các từ mục tiêu. Máy nghe và đánh dấu từ bạn đã nói được. |
| 🌍 | **Ra thế giới thật** | Video, podcast, bài đọc thật, kèm nhiệm vụ cụ thể: nghe gì, nói gì sau đó. |

Ngoài bài học còn có:

- **Ôn tập**: trắc nghiệm ngẫu nhiên, dịch xuôi ngược Anh ↔ Việt từ chính các từ bạn đã học. Từ lâu chưa gặp được ưu tiên; từ sai sẽ quay lại cuối vòng.
- **Phát âm IPA**: luyện từng âm, ưu tiên các âm người Việt hay nhầm (/θ/, /ð/, /æ/, /ʃ/, /z/…).
- **Bản đồ 5.062 từ**: xem mình đã gặp, nói được và thuộc bao nhiêu từ.

> Một từ chỉ được tính là **thuộc** khi bạn tự nói nó trong câu của chính mình vào **2 ngày khác nhau**.

## Why "Ninety-Six"?

In a frequency list of spoken American English, the top 2,000 lemmas cover **96.3%** of all tokens, and the top 5,000 cover nearly everything you hear day to day:

| Top N words | 100 | 500 | 1,000 | 2,000 | 3,000 |
|---|---|---|---|---|---|
| Share of spoken tokens | 67.9% | 86.9% | 92.3% | **96.3%** | 98.2% |

So the course teaches exactly those words, in frequency order, in three levels:

| Level | Ranks | Units | Status |
|---|---|---|---|
| **L1 · Sống sót** (survival) | 1–1,000 | 53 | ✅ All authored, awaiting teacher review |
| **L2 · Tự tin** (confident) | 1,001–2,500 | 75 | Words, examples & games; lessons in progress |
| **L3 · Tinh tế** (nuanced) | 2,501–5,062 | 135 | Words, examples & games; lessons in progress |

## What makes it different

- **Speaking first.** Every lesson ends with the learner producing the words out loud. Speech recognition runs in the browser.
- **Every word is in a dialogue.** A lesson does not pass review until each target word appears in a natural conversation line.
- **Vocabulary-constrained examples.** An example for word #N may only use words ranked ≤ N (plus names and numbers), so learners never trip over a harder word inside an example. This is checked automatically.
- **Private by design.** No accounts, no database, no tracking. Progress lives in IndexedDB and can be exported as `progress.json` or a `.zip` with recordings.
- **Plain-text content.** Lessons are YAML files that teachers can review and fix through pull requests.

<p align="center">
  <img src="docs/assets/lesson.png" width="80%" alt="A lesson: vocabulary step" />
</p>

## How it works

```mermaid
flowchart LR
    A[Frequency list<br/>local only, not in git] --> B[01 clean<br/>5,062 IDs]
    B --> C[02 enrich<br/>IPA, gloss, example]
    C --> D[04 cluster<br/>topic units]
    D --> E[05 units]
    L[content/lessons/*.yaml<br/>authored lessons] --> G{Quality gate}
    G -->|pass| E
    E --> F[07 drills] --> X[09 export<br/>JSON bundles]
    X --> W[Next.js static site<br/>on Vercel]
    W --> U[(Learner's browser<br/>IndexedDB)]
```

| Path | What lives there |
|---|---|
| [`pipeline/`](pipeline) | Python 3.12 steps that turn the frequency list into lessons and JSON bundles |
| [`content/lessons/`](content/lessons) | One hand-written YAML file per lesson: glosses, examples, dialogues, missions, resources |
| [`app/web/`](app/web) | Next.js 15 + Tailwind 4 learner app (static pages + JSON bundles) |
| [`tests/`](tests) | pytest suite: all 5,062 lemma IDs survive every step, rank budget, lesson schema |
| [`docs/`](docs) | [Lesson authoring guide](docs/lesson-authoring.md), [decisions](docs/decisions.md), [progress log](docs/progress.md) |

### The lesson quality gate

`make check-lessons` rejects a lesson unless:

- every example is 4–20 words and contains its target word;
- every target word appears in a dialogue line (crude words may be exempted only with a register note);
- every word stays inside the level's rank budget, or is declared as a name or extra vocabulary;
- it has 1–4 dialogues of 6–16 lines, at least 3 speaking missions and at least 3 real-world resources.

Machine-generated content is always `reviewed: false`. Only a human teacher flips it to `true`.

## Run it locally

```bash
# Web app
cd app/web
npm install
npm run dev            # http://localhost:3000
npm test               # web logic tests (Vitest)

# Pipeline & tests (Python 3.12)
pip install -e ".[dev]"
make test PYTHON=python
```

The lesson quality gate (`make check-lessons`) and the full test suite need `data/processed/lexicon.jsonl`, which is built locally from the frequency list and is **not** in this repo (it copies the list's ranks and counts). Without it, those tests skip. See [`data/raw/README.md`](data/raw/README.md) for where to get it, and [`docs/setup.md`](docs/setup.md) for the full pipeline.

## Contributing

Teachers and learners are the most valuable contributors.

- **Spotted a wrong meaning or an awkward sentence?** [Open a lesson feedback issue](https://github.com/trlnoe/ninety-six/issues/new?template=lesson-feedback.yml).
- **Want to write or review a lesson?** Read the [lesson authoring guide](docs/lesson-authoring.md), edit the YAML, run `make check-lessons`, and open a pull request.
- **Found a bug?** [Report it](https://github.com/trlnoe/ninety-six/issues/new?template=bug.yml) with your device and browser.

## Licence & credits

Ninety-Six is **non-profit**: it charges nothing, shows no ads, sells nothing and collects no learner data. It will stay that way.

- **Code** is released under the [MIT licence](LICENSE).
- **Word frequency data** comes from the *Frequency List* by Fabien Snauwaert ([frequencylist.com](https://frequencylist.com)), licensed CC BY-NC-ND 4.0. The raw list is not included in this repository.
- The published web data carries no ranks or frequency counts from the list, and word forms are generated by our own rules ([`pipeline/lib/inflect.py`](pipeline/lib/inflect.py)).
- The licence status of the **derived data and lesson content** (`data/processed/`, `content/`) is still an open question for the maintainer; see [`docs/decisions.md`](docs/decisions.md).
- Pronunciations are derived from the [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict).

<div align="center">
<sub>Made for Vietnamese learners who want to <b>speak</b>, not just recognise.</sub>
</div>
