// Writes notes.json beside each solution that LeetHub has synced: the question's details from
// LeetCode, and an explanation of the code from an OpenAI model. Unchanged solutions are skipped.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const { OPENAI_API_KEY, OPENAI_URL = 'https://api.openai.com/v1/responses', LEETCODE_URL = 'https://leetcode.com/graphql' } = process.env
const MODEL = process.env.OPENAI_MODEL || 'gpt-6.3-astra'

const text = { type: 'string' }
const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['ask', 'insight', 'steps', 'cost', 'next'],
  properties: {
    ask: { ...text, description: 'What the question asks, in one plain sentence.' },
    insight: { ...text, description: 'The one idea that makes the solution work, in one or two short sentences.' },
    steps: { type: 'array', items: text, description: 'Three to five steps that walk through this code. Each is one or two short sentences.' },
    cost: { ...text, description: 'Time and space, such as "O(n) time, O(1) space".' },
    next: { ...text, description: 'A better approach or a bug to fix next time, in one or two sentences. Empty if there is nothing useful to say.' },
  },
}

const instructions = `You write revision notes for someone preparing for coding interviews. They read them months later to remember how they solved a question.
Explain the code they actually wrote, not the textbook answer. Use their variable names, and say why each step works.
If there are several languages and they take different approaches, start the step with the language it is about.
If the code is wrong or slow for some inputs, say so in "next". Work out the cost from the code itself.
Use plain words and no Markdown.

An example of the style:
${JSON.stringify({
  ask: 'Find the length of the longest strictly increasing subsequence.',
  insight: 'Every increasing subsequence ends somewhere, so find the best one ending at each index.',
  steps: [
    'Let dp[i] be the longest increasing subsequence that ends at i. Each starts at 1, which is the number alone.',
    'Look at every earlier j. If nums[j] < nums[i], number i can extend it: dp[i] = max(dp[i], dp[j] + 1).',
    'The best may end anywhere, so return the maximum of dp and not the last entry.',
  ],
  cost: 'O(n²) time, O(n) space',
  next: 'Keep the smallest tail for each length and binary search it, for O(n log n).',
})}`

async function request(url, options) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(180_000), ...options })
      if (response.ok) return await response.json()
      const error = new Error(`${new URL(url).host} answered ${response.status}: ${(await response.text()).slice(0, 300)}`)
      error.final = response.status < 500 && response.status !== 429
      throw error
    } catch (error) {
      if (error.final || attempt === 3) throw error
      await new Promise((resolve) => setTimeout(resolve, attempt * 5000))
    }
  }
}

/** The official title, difficulty and labels. */
async function readQuestion(slug) {
  const query = 'query($slug: String!) { question(titleSlug: $slug) { questionFrontendId title difficulty topicTags { name } } }'
  const { data } = await request(LEETCODE_URL, {
    headers: { 'content-type': 'application/json', referer: 'https://leetcode.com', 'user-agent': 'Mozilla/5.0' },
    body: JSON.stringify({ query, variables: { slug } }),
  })
  const question = data?.question
  if (!question) throw new Error(`LeetCode has no question called ${slug}`)
  return { id: Number(question.questionFrontendId), title: question.title, difficulty: question.difficulty, tags: question.topicTags.map(({ name }) => name) }
}

async function explain(question, statement, files) {
  const code = files.map(({ name, content }) => `File ${name}:\n${content}`).join('\n\n')
  const response = await request(OPENAI_URL, {
    headers: { 'content-type': 'application/json', authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      instructions,
      input: `${question.title}\n\n${statement}\n\nMy solution:\n\n${code}`,
      text: { format: { type: 'json_schema', name: 'notes', strict: true, schema } },
    }),
  })
  const answer = response.output?.flatMap(({ content }) => content ?? []).find(({ type }) => type === 'output_text')?.text
  if (response.status !== 'completed' || !answer) throw new Error(`The model gave no answer (${response.status})`)
  const notes = JSON.parse(answer)
  if (!notes.insight || notes.steps.length === 0) throw new Error('The model gave an empty explanation')
  return notes
}

const plainText = (html) =>
  html.replace(/<sup>/g, '^').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim()

const synced = Object.keys(JSON.parse(readFileSync('stats.json', 'utf8')).leetcode.shas).filter((name) => /^\d+-/.test(name) && existsSync(name))
let failed = false

for (const folder of synced) {
  const names = readdirSync(folder).filter((name) => /\.(cpp|py)$/.test(name)).sort()
  if (names.length === 0) continue
  const files = names.map((name) => ({ name, content: readFileSync(join(folder, name), 'utf8') }))
  // The page works this out in the same way, to tell whether the explanation still fits the code.
  const codeHash = createHash('sha256').update(files.map(({ content }) => content).join('\n')).digest('hex')

  const path = join(folder, 'notes.json')
  const saved = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  if (saved.codeHash === codeHash) continue

  try {
    const notes = { ...saved, ...(await readQuestion(folder.replace(/^\d+-/, ''))) }
    notes.updatedAt = execFileSync('git', ['log', '-1', '--format=%cI', '--', ...names.map((name) => join(folder, name))], { encoding: 'utf8' }).trim()
    if (OPENAI_API_KEY) {
      const readme = join(folder, 'README.md')
      Object.assign(notes, await explain(notes, existsSync(readme) ? plainText(readFileSync(readme, 'utf8')) : '', files), { codeHash })
    } else {
      console.log(`::warning::Add the OPENAI_API_KEY secret to get an explanation for ${folder}`)
    }
    writeFileSync(path, `${JSON.stringify(notes, null, 2)}\n`)
    console.log(`Updated ${folder}`)
  } catch (error) {
    failed = true
    console.log(`::error::${folder}: ${error.message}`)
  }
}
if (failed) process.exitCode = 1
