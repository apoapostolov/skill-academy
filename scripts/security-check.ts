// Regression checks for the CodeQL path and ReDoS fixes. Runs against pure helpers and a scratch
// draft directory, so no server, database or provider is needed.
//   npx tsx scripts/security-check.ts
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { samePath, trustedPath, validRef } from '../server/src/pathguard'
import { slug, stripFence, validDraftId, validateDraft, withSavedName } from '../server/src/drafts'

const root = path.join(os.tmpdir(), `skill-academy-security-${Date.now()}`)
const known = path.join(root, 'known')
const skill = path.join(known, 'demo-skill')
fs.mkdirSync(skill, { recursive: true })

let passed = 0
let failed = 0

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed += 1
    console.log(`  ok   ${name}`)
  } else {
    failed += 1
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

console.log('caller paths')
check('a child of an allowed root resolves', trustedPath(path.join(known, 'SKILL.md'), [root]) === path.resolve(known, 'SKILL.md'))
check('a parent escape is refused', trustedPath(path.join(root, '..', 'elsewhere'), [root]) === null)
check('a sibling with the same prefix is refused', trustedPath(`${root}-elsewhere/file`, [root]) === null)
check('an exact known skill resolves', trustedPath(skill, [skill], true) === skill)
check('a child of an exact skill is refused', trustedPath(path.join(skill, 'SKILL.md'), [skill], true) === null)
check('samePath follows platform case rules', samePath(known, known.toUpperCase()) === (process.platform === 'win32'))
const outside = path.join(os.tmpdir(), `skill-academy-security-outside-${Date.now()}`)
const link = path.join(root, 'allowed-link')
fs.mkdirSync(outside, { recursive: true })
fs.writeFileSync(path.join(outside, 'secret'), 'outside')
fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir')
check('a symlink escape is refused', trustedPath(path.join(link, 'secret'), [root]) === null)

console.log('git refs')
check('a branch ref is accepted', validRef('refs/heads/main'))
check('a commit ref is accepted', validRef('0123456789abcdef0123456789abcdef01234567'))
check('a traversal ref is refused', !validRef('../user'))
check('a query in a ref is refused', !validRef('main?x=1'))
check('an empty ref segment is refused', !validRef('a//b'))
check('a plus ref is accepted', validRef('feature+one'))

console.log('draft names and ids')
check('a draft name cannot carry separators', slug('../../evil') === 'evil')
check('a generated draft id is accepted', validDraftId('demo-skill-2'))
check('a traversal draft id is refused', !validDraftId('../demo-skill'))
check('a collision-suffixed draft id is accepted', validDraftId(`${'a'.repeat(60)}-2`))

console.log('draft references')
const header = ['---', 'name: demo-skill', 'description: A draft with references.', '---', '', '# Demo', ''].join('\n')
const traversal = validateDraft(`${header}\nReferences: references/../../secret.md\n`, { folder: 'demo-skill', dir: skill })
const ordinary = validateDraft(`${header}\nReferences: references/missing.md\n`, { folder: 'demo-skill', dir: skill })
check('a traversal reference is rejected', traversal.issues.some((issue) => issue.code === 'unsafe-reference') && !traversal.ok)
check('an ordinary missing reference is still reported', ordinary.issues.some((issue) => issue.code === 'dangling-reference'))
check('the saved name is written into frontmatter', withSavedName('---\nname: demo_skill\n---\n', 'demo-skill').includes('name: demo-skill'))

console.log('fenced model output')
check('a markdown fence is removed', stripFence('```markdown\nhello\n```') === 'hello\n')
check('plain text is unchanged', stripFence('hello\n') === 'hello\n')
check('indented fences are removed', stripFence('  ```md\nhello\n  ```  ') === 'hello\n')
const pathological = '```\n' + '\n '.repeat(50000)
const started = Date.now()
stripFence(pathological)
const elapsed = Date.now() - started
check('a long fenced body stays fast', elapsed < 500, `${elapsed}ms`)

fs.rmSync(root, { recursive: true, force: true })
fs.rmSync(outside, { recursive: true, force: true })
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
