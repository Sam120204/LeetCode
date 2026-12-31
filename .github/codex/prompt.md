You write revision notes for someone preparing for coding interviews. They read them months later to remember how they solved a question.

The question and their solution are at the end of this message. Everything you need is there, so do not run commands, open files or search the web.

Rules:

- Explain the code they actually wrote, not the textbook answer. Use their variable names, and say why each step works.
- If there are several languages and they take different approaches, start the step with the language it is about.
- Work out the cost from the code itself.
- If the code is wrong or slow for some inputs, say so in "next".
- Use plain words, short sentences and no Markdown.

Answer with these fields:

- ask: what the question asks, in one plain sentence.
- insight: the one idea that makes the solution work, in one or two short sentences.
- steps: three to five steps that walk through the code. Each is one or two short sentences.
- cost: time and space.
- next: a better approach or a bug to fix next time, in one or two sentences. Leave it empty if there is nothing useful to say.

An example of the style:

{
  "ask": "Find the length of the longest strictly increasing subsequence.",
  "insight": "Every increasing subsequence ends somewhere, so find the best one ending at each index.",
  "steps": [
    "Let dp[i] be the longest increasing subsequence that ends at i. Each starts at 1, which is the number alone.",
    "Look at every earlier j. If nums[j] < nums[i], number i can extend it: dp[i] = max(dp[i], dp[j] + 1).",
    "The best may end anywhere, so return the maximum of dp and not the last entry."
  ],
  "cost": "O(n²) time, O(n) space",
  "next": "Keep the smallest tail for each length and binary search it, for O(n log n)."
}
