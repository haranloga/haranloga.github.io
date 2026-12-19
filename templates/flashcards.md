# Writing flashcards that make you recall

Flashcards are built from the notes: `## Revise` questions, commented commands, code blocks with a sentence above them, table rows and bold terms. Cards made by hand in the app (Make card, Card on ink, Rewrite) follow the same standard. The card editor shows these rules as Card tips and checks each card as you type; Browse > Needs work lists the cards that fall short and why.

## The standard

1. **One idea per card.** If the answer has several parts, make several cards.
2. **Recall, not recognition.** Ask for the answer: "Write the command that counts the keys in the cache" beats "What does `redis-cli DBSIZE` do?".
3. **Ask why, how and what if.** Apply the idea to a new case, an edge case, a trade-off, "what breaks if...", how two ideas differ, or spot the bug. No bare "What is X?" unless the definition itself is subtle. No yes or no questions.
4. **Short, exact answers.** Two or three sentences, or a few lines of code, so you can check yourself at a glance. The app flags answers over 60 words and lists over 4 items.
5. **Enough context, no giveaways.** Name the subject so only one answer fits. Never write "it" or "that" for something named only in the card before, and never put the answer's words in the question.
6. **Format code, add pictures.** Code between ``` lines (```python on the first line colours it), `inline code` in backticks. Add or paste a picture when a diagram says it better.

| Weak | Better |
|---|---|
| What is proofing? | Why does dough left to prove in the fridge overnight taste stronger than dough proved for an hour? |
| Why does that method use less flour? | Why does chilling the dough before shaping mean less flour on the bench? |
| Is a warm oven good for proving? | What goes wrong when dough proves in an oven that is still warm from baking? |

## How each part of the notes becomes a card

- **Revise:** each `<details>` is a card, the `<summary>` its question and the rest its answer. Write 8 or more per chapter. A summary that is only a label (Hint, Solution, Show code, Mind map, Example, Output) makes no card, and neither does a folded mind map.
- **Commands:** always put a `# comment` with the task above or after the command. The card gives the task and asks for the command, with the tool's name as a hint when the task does not name it. A long command, or a comment that explains every flag, asks what the command does instead.
- **Code:** put the purpose in a sentence right above the block. If it ends with a colon ("To cache a function's last results:") and the code is 8 lines or fewer, the card asks you to write the code from it; otherwise it asks you to explain the code, with that sentence as the answer.
- **Tables:** keep a header row; the first column is the question and the others the answer.
- **Fill in:** one **bold term** of up to 4 words in a sentence, not repeated elsewhere in that sentence.

## Revise example

```html
<details>
<summary>What goes wrong when dough proves in an oven that is still warm from baking?</summary>

The surface dries into a skin and the yeast near it over-ferments, so the loaf collapses in the bake. Let the oven cool, or prove with only the light on.

</details>
```
