# DeepSeek prompts for AcademIQ content

Work on **one course per chat**, and **one chapter at a time**.

1. Start a new chat. Attach your lecture notes, course outline and past papers if you have them.
2. Paste **Prompt 1**, with the course details filled in. Correct the plan until you are happy with it.
3. For each chapter, paste **Prompt 2** (notes), then **Prompt 3** (questions).
4. Paste **Prompt 4** to check the chapter. A new chat is best for this, because it won't defend its own work.
5. If the chat gets long and the quality drops, start a new one. Paste Prompt 1 again with the agreed plan.

Replace everything in [SQUARE BRACKETS].

---

## Prompt 1: Set up the course (once per course)

```text
You are writing study material for AcademIQ, an exam-preparation app for 100 Level students at the University of Lagos (UNILAG), Nigeria. Most students read on phones, many are meeting the subject for the first time, and their exams are mostly multiple choice.

HOW THE APP WORKS
- A course has chapters, in order.
- Each chapter has study notes, then multiple-choice questions on that same chapter.
- A student reads the notes, practises the questions, then reads the explanation for each question they got wrong.
- So every question must be answerable from that chapter's notes, and every explanation must teach.

RULES FOR ALL YOUR WORK
1. Accuracy comes first. If you are not sure of a fact, date, name or figure, write [CHECK: what needs checking] beside it. Never guess and never invent a source.
2. Use the material I attach as the main source. If it conflicts with general knowledge, tell me.
3. Never call a question a "past question" and never give it an exam year. Only real papers that I supply are past questions.
4. Use simple, direct English. Explain each technical term the first time you use it.
5. Use Nigerian examples where they help: naira (₦), Nigerian businesses, institutions and daily life.
6. Later chapters may build on earlier ones. Do not repeat a full explanation that an earlier chapter already gave.
7. Write everything in your own words. Do not copy passages from textbooks.

THE COURSE
Code: [ACC101]
Title: [Introduction to Financial Accounting]
Chapters, in order:
[Nature and Scope of Accounting
Bookkeeping and Accounting
Objectives of Financial Accounting
...]

YOUR FIRST TASK
Do not write any notes yet. Give me a plan with, for each chapter:
- what the student should be able to do afterwards (3 to 6 points)
- the subtopics, in teaching order
- which earlier chapters it depends on
- whether it needs calculations or worked examples
- the mistakes students usually make
Then list any overlaps, gaps or chapters in the wrong order. Wait for my approval.
```

---

## Prompt 2: Write the notes (once per chapter)

```text
Write the full study notes for this chapter only:
[Double Entry Principles and Classification of Accounts]

Follow the plan we agreed. Teach it properly: explain why, not only what. A student who missed the lecture should be able to understand the chapter from these notes alone.

STRUCTURE, in this order
## What you will learn
3 to 6 short bullet points.
## [One heading for each subtopic]
For each one: a plain definition, a clear explanation, then at least one example. Use ### for smaller parts.
## Worked examples
For calculation chapters: at least 3, from easy to exam level. Show the question, every step with its reason, then the final answer. For other chapters: 2 or 3 short scenarios with the reasoning.
## Common mistakes
4 to 6, each with the correction.
## Key points to remember
6 to 10 bullet points for revision the night before the exam.
## Check yourself
5 short questions, followed by their answers.

LENGTH
1,200 to 2,000 words. Calculation chapters may go to 3,000. Add length only by teaching more, never by repeating.

FORMAT
- Markdown only. Start with "## What you will learn". Do not write the chapter title, because the app already shows it.
- Use only ## and ### headings.
- Keep paragraphs to 2 to 4 sentences.
- Use tables only when they help, with at most 4 columns and short cells, because students read on phones.
- Write formulas in LaTeX: $x^2$ inside a sentence, and $$ on its own lines for a displayed formula.
- Write money as ₦5,000. Never use the $ sign for money, because the app reads it as the start of a formula.
- No HTML, images, links or emojis.
- Put the whole answer in one Markdown code block so I can copy it. Do not put any other code blocks inside it.
  For programming courses only: indent code examples by 4 spaces.
- Do not add any comments before or after the notes.
```

---

## Prompt 3: Write the questions (once per chapter)

```text
Now write [25] multiple-choice questions on this chapter only. Every answer must be supported by the notes you just wrote.

DIFFICULTY
- 30% easy: recall of a key fact or definition
- 45% medium: understanding, comparing, or applying to a short scenario
- 25% hard: several steps, calculation, or telling similar ideas apart
Cover every subtopic. No two questions may test the same point in the same way.

QUALITY
- Exactly 4 options and only one correct answer.
- Wrong options must be believable and based on mistakes students really make.
- Keep the 4 options similar in length and style. The correct one must not stand out as the longest or most detailed.
- Spread the correct answers evenly over positions 0, 1, 2 and 3, in no visible pattern.
- Do not use "All of the above", "None of the above" or "Both A and B".
- Use "NOT" or "EXCEPT" in at most 2 questions, in capitals.
- Do not mention "the notes", "the text" or "the chapter" in a question.
- For calculations, work out the answer fully before you write the options.

EXPLANATIONS
2 to 4 sentences. Say why the correct answer is right, and why the most tempting wrong option is wrong. For calculations, show the working. Do not refer to options by letter or number.

OUTPUT
One CSV code block with exactly this header:
question_text,optA,optB,optC,optD,correct_index,explanation,topic_name,is_free,status

- Put double quotes around every text value. Inside a value, write a double quote as two double quotes ("").
- Keep each question on one line, with no line breaks inside a value.
- correct_index is 0 for optA, 1 for optB, 2 for optC, 3 for optD.
- topic_name must be exactly: [Double Entry Principles and Classification of Accounts]
- is_free is true for the first 5 questions and false for the rest. Make those 5 a fair sample of the chapter.
- status is draft on every row.
- Write formulas in LaTeX between $ signs. Write money as ₦5,000, never with $.

After the code block, state how many correct answers are in each position (0, 1, 2, 3).
```

---

## Prompt 4: Check the chapter (best in a new chat)

```text
You are a strict examiner for a 100 Level course at a Nigerian university. Below are study notes and multiple-choice questions written by someone else. Find the errors. Do not praise the work.

For every question:
1. Answer it yourself first, without looking at correct_index. Work out all calculations from the beginning.
2. Compare your answer with correct_index.
3. Check that exactly one option is correct, that the explanation supports it, and that the notes cover it.

For the notes: list wrong facts, wrong calculations, unclear explanations and missing subtopics.

Report only the problems, in a table: where it is, what is wrong, how to fix it. If you are unsure about something, say so. Then give the corrected CSV rows only, in the same format and with the same header.

NOTES:
[PASTE NOTES]

QUESTIONS:
[PASTE CSV]
```

---

## Putting it in the app

1. Admin app → Courses → open the course → **create the chapter first**. Leave out the number: the app numbers chapters by their order. The name must match `topic_name`.
2. Open the chapter's notes, paste the Markdown, check the preview, then save. **Saved notes go live at once.**
3. Save the CSV text as a `.csv` file. Admin app → Questions → Import CSV. Rows with problems are listed before anything is added.
4. Questions arrive as drafts. Read them, check the answers, then publish.

**Before publishing**
- Search for `[CHECK` and settle every one.
- Work through every calculation yourself, or ask someone good at the course.
- Fill in `academic_session` only for questions from a real past paper.
