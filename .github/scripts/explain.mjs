// Writes notes.json beside each solution that LeetHub has synced: the question's details from
// LeetCode, and an explanation of the code from Codex. Unchanged solutions are skipped.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const { CODEX_API_KEY, LEETCODE_URL = 'https://leetcode.com/graphql' } = process.env
const settings = resolve('.github/codex')

async function request(url, options) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(30_000), ...options })
      if (response.ok) return await response.json()
      const error = new Error(`${new URL(url).host} answered ${response.status}: ${(await response.text()).slice(0, 300)}`)
      error.final = response.status < 500 && response.status !== 429
      throw error
    } catch (error) {
      if (error.final || attempt === 3) throw error
      await new Promise((done) => setTimeout(done, attempt * 5000))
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

/** Runs Codex once, in an empty folder where it can only read. */
function explain(question, statement, files) {
  const code = files.map(({ name, content }) => `File ${name}:\n${content}`).join('\n\n')
  const folder = mkdtempSync(join(tmpdir(), 'explain-'))
  const answer = join(folder, 'answer.json')
  execFileSync(
    'codex',
    ['exec', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only', '--cd', folder, '--output-schema', join(settings, 'schema.json'), '--output-last-message', answer, '-'],
    {
      input: `${readFileSync(join(settings, 'prompt.md'), 'utf8')}\n# Question: ${question.title}\n\n${statement}\n\n# Their solution\n\n${code}\n`,
      stdio: ['pipe', 'inherit', 'inherit'],
      timeout: 10 * 60_000,
    },
  )
  const { ask, insight, steps, cost, next } = JSON.parse(readFileSync(answer, 'utf8'))
  const isText = (value) => typeof value === 'string'
  if (![ask, insight, cost, next].every(isText) || !insight || !Array.isArray(steps) || steps.length === 0 || !steps.every(isText)) throw new Error('Codex gave an incomplete explanation')
  return { ask, insight, steps, cost, next }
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
    if (CODEX_API_KEY) {
      const readme = join(folder, 'README.md')
      Object.assign(notes, explain(notes, existsSync(readme) ? plainText(readFileSync(readme, 'utf8')) : '', files), { codeHash })
    } else {
      console.log(`::warning::Add the CODEX_API_KEY secret to get an explanation for ${folder}`)
    }
    writeFileSync(path, `${JSON.stringify(notes, null, 2)}\n`)
    console.log(`Updated ${folder}`)
  } catch (error) {
    failed = true
    console.log(`::error::${folder}: ${error.message}`)
  }
}
if (failed) process.exitCode = 1
