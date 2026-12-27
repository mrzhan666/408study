// 内容校验：npm run validate:content
// 检查 content/ 下的文件：id 唯一、引用有效、字段合法、文件命名一致。
// - 讲解（Markdown）尚未编写的知识点只提示，不算错误；
// - 有错误时退出码为 1，可以用在提交前或自动部署前。
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { execSync } from 'node:child_process'

// Windows 控制台默认不是 UTF-8，切换代码页让中文提示正常显示
if (process.platform === 'win32') {
  try {
    execSync('chcp 65001 > nul')
  } catch {
    // 切换失败不影响校验结果
  }
}

const root = join(process.cwd(), 'content')
const SUBJECTS = ['DS', 'CO', 'OS', 'CN']
const CURRENT_YEAR = new Date().getFullYear()
const FIRST_EXAM_YEAR = 2009 // 408 从 2009 年开始统考

const errors = []
const warnings = []
const err = (file, msg) => errors.push(`${relative(root, file)}：${msg}`)
const warn = (file, msg) => warnings.push(`${relative(root, file)}：${msg}`)

const rel = (file) => relative(root, file)
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isPosInt = (v) => Number.isInteger(v) && v > 0
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== ''

function listJson(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? listJson(join(dir, e.name)) : []))
    .concat(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => join(dir, f)))
    .sort()
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    err(file, `不是合法的 JSON（${e.message}）`)
    return null
  }
}

/** 取出文件名中的 id（DS-03.2.json → DS-03.2） */
const idOfFile = (file) => file.split(/[\\/]/).pop().replace(/\.json$/, '')

// ── 章节 ──────────────────────────────────────────────────────────────────
const chapters = new Map()
for (const file of listJson(join(root, 'chapters'))) {
  const c = readJson(file)
  if (!isObject(c)) {
    if (c !== null) err(file, '章节文件应是一个 JSON 对象')
    continue
  }
  const where = idOfFile(file)
  if (!/^[A-Z]{2}-\d{2}$/.test(String(c.id))) err(file, `章 id 格式不正确：${c.id}`)
  if (!SUBJECTS.includes(c.subject)) err(file, `subject 不合法：${c.subject}`)
  if (c.id !== `${c.subject}-${String(c.order).padStart(2, '0')}`) {
    err(file, `id（${c.id}）、subject（${c.subject}）与 order（${c.order}）不一致`)
  }
  if (!nonEmpty(c.name)) err(file, '缺少章名 name')
  if (!isPosInt(c.order)) err(file, `order 应为正整数：${c.order}`)
  if (c.id !== where) warn(file, `文件名与 id 不一致（建议改为 ${c.id}.json）`)
  if (chapters.has(c.id)) err(file, `章 id 重复：${c.id}`)
  chapters.set(c.id, c)
}

// ── 知识点 ────────────────────────────────────────────────────────────────
const kps = new Map()
let withContent = 0
const missingContent = []
for (const subject of SUBJECTS) {
  for (const file of listJson(join(root, 'knowledge', subject))) {
    const k = readJson(file)
    if (!isObject(k)) {
      if (k !== null) err(file, '知识点文件应是一个 JSON 对象')
      continue
    }
    if (!SUBJECTS.includes(k.subject)) err(file, `subject 不合法：${k.subject}`)
    if (k.subject !== subject) err(file, `文件放在 ${subject} 目录下，但 subject 是 ${k.subject}`)
    const chapter = chapters.get(k.chapterId)
    if (!chapter) err(file, `chapterId 不存在：${k.chapterId}`)
    else if (chapter.subject !== k.subject) err(file, `subject（${k.subject}）与所属章的科目（${chapter.subject}）不一致`)
    if (k.id !== `${k.chapterId}.${k.order}` || !/^[A-Z]{2}-\d{2}\.\d+$/.test(String(k.id))) {
      err(file, `id（${k.id}）应为 chapterId.order（${k.chapterId}.${k.order}）`)
    }
    if (!nonEmpty(k.name)) err(file, '缺少名称 name')
    if (k.summary !== undefined && !nonEmpty(k.summary)) err(file, 'summary 应为非空字符串')
    if (!isPosInt(k.order)) err(file, `order 应为正整数：${k.order}`)
    if (!['high', 'medium', 'low'].includes(k.importance)) err(file, `importance 不合法：${k.importance}`)
    const expected = `content/knowledge/${k.subject}/${String(k.chapterId)}-${String(k.order).padStart(2, '0')}.md`
    if (k.content !== expected) err(file, `content 路径应为 ${expected}，实际为 ${k.content}`)
    if (k.id !== idOfFile(file)) warn(file, `文件名与 id 不一致（建议改为 ${k.id}.json）`)
    if (kps.has(k.id)) err(file, `知识点 id 重复：${k.id}`)
    kps.set(k.id, k)
    if (existsSync(join(process.cwd(), String(k.content)))) withContent += 1
    else missingContent.push(k.id)
  }
}

// 每章的知识点序号应从 1 开始连续（发现断号多半是漏录或编号写错）
const byChapter = new Map()
for (const k of kps.values()) byChapter.set(k.chapterId, [...(byChapter.get(k.chapterId) ?? []), Number(k.order)])
for (const [chapterId, orders] of byChapter) {
  const sorted = [...orders].sort((a, b) => a - b)
  sorted.forEach((o, i) => {
    if (o !== i + 1) warn(join(root, 'chapters', `${chapterId}.json`), `知识点序号不连续：第 ${o} 个应为 ${i + 1}`)
  })
}

// ── 题目 ──────────────────────────────────────────────────────────────────
const questions = new Map()
for (const subject of SUBJECTS) {
  for (const file of listJson(join(root, 'questions', subject))) {
    const q = readJson(file)
    if (!isObject(q)) {
      if (q !== null) err(file, '题目文件应是一个 JSON 对象')
      continue
    }
    if (!nonEmpty(q.id)) err(file, '缺少题目 id')
    if (!SUBJECTS.includes(q.subject)) err(file, `subject 不合法：${q.subject}`)
    if (q.subject !== subject) err(file, `文件放在 ${subject} 目录下，但 subject 是 ${q.subject}`)
    if (!chapters.has(q.chapterId)) err(file, `chapterId 不存在：${q.chapterId}`)
    else if (chapters.get(q.chapterId).subject !== q.subject) {
      err(file, `subject（${q.subject}）与所属章的科目（${chapters.get(q.chapterId).subject}）不一致`)
    }
    if (!Array.isArray(q.knowledgePointIds) || q.knowledgePointIds.length === 0) {
      err(file, 'knowledgePointIds 应为非空数组')
    } else {
      for (const id of q.knowledgePointIds) if (!kps.has(id)) err(file, `knowledgePointIds 引用了不存在的知识点：${id}`)
    }
    if (!['single_choice', 'comprehensive'].includes(q.type)) err(file, `type 不合法：${q.type}`)
    if (![1, 2, 3, 4, 5].includes(q.difficulty)) err(file, `difficulty 应为 1–5 的整数：${q.difficulty}`)
    if (!['original', 'exam', 'user'].includes(q.source)) err(file, `source 不合法：${q.source}`)
    // 内置题库里只允许原创题：真题必须由用户自己在"内容管理"里导入，不允许写进 content/
    if (q.source === 'exam') err(file, '真题（source=exam）只能由用户导入，不允许写在内置题库中')
    if (q.source !== 'exam' && q.year != null) warn(file, '非真题的 year 应为 null')
    if (!nonEmpty(q.stem)) err(file, '缺少题干 stem')
    if (!nonEmpty(q.analysis)) err(file, '缺少解析 analysis')
    if (typeof q.verified !== 'boolean') err(file, 'verified 应为布尔值')
    if (!Array.isArray(q.tags)) err(file, 'tags 应为数组')
    if (typeof q.id === 'string' && q.id !== idOfFile(file)) warn(file, `文件名与 id 不一致（建议改为 ${q.id}.json）`)
    if (typeof q.id === 'string') {
      if (questions.has(q.id)) err(file, `题目 id 重复：${q.id}`)
      questions.set(q.id, q)
    }

    if (q.type === 'single_choice') {
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        err(file, '单选题应有 4 个选项')
      } else {
        const keys = q.options.map((o) => o?.key)
        if (new Set(keys).size !== 4) err(file, `选项 key 重复：${keys.join('')}`)
        if (keys.join('') !== 'ABCD') err(file, `选项 key 应依次为 A、B、C、D：${keys.join('')}`)
        for (const o of q.options) if (!nonEmpty(o?.text)) err(file, '存在内容为空的选项')
        if (!keys.includes(q.answer)) err(file, `answer（${q.answer}）不在选项中`)
      }
      if (q.score !== 2) warn(file, '408 单选题每题 2 分，建议 score 设为 2')
    } else if (q.type === 'comprehensive') {
      if (!Array.isArray(q.subQuestions) || q.subQuestions.length === 0) {
        err(file, '综合题应有 subQuestions')
      } else {
        let sum = 0
        q.subQuestions.forEach((s, i) => {
          if (!isObject(s)) {
            err(file, `第 ${i + 1} 小问不是对象`)
            return
          }
          if (!nonEmpty(s.label)) err(file, `第 ${i + 1} 小问缺少 label`)
          if (!nonEmpty(s.stem)) err(file, `第 ${i + 1} 小问缺少 stem`)
          if (!nonEmpty(s.answer)) err(file, `第 ${i + 1} 小问缺少 answer`)
          if (!Array.isArray(s.rubric)) err(file, `第 ${i + 1} 小问的 rubric 应为数组`)
          if (!(typeof s.score === 'number' && s.score > 0)) err(file, `第 ${i + 1} 小问 score 应为正数`)
          else sum += s.score
        })
        if (q.subQuestions.length < 2 || q.subQuestions.length > 4) warn(file, '综合题建议设 2–4 个小问')
        if (sum !== q.score) err(file, `各小问分数之和（${sum}）与题目总分 score（${q.score}）不一致`)
      }
    }
    if (!(typeof q.score === 'number' && q.score > 0)) err(file, `score 应为正数：${q.score}`)
  }
}

// ── 试卷 ──────────────────────────────────────────────────────────────────
// content/papers/ 里只放由原创题组成的试卷；真题试卷由用户在网站里导入，不能内置
const papers = new Map()
for (const file of listJson(join(root, 'papers'))) {
  const p = readJson(file)
  if (!isObject(p)) {
    if (p !== null) err(file, '试卷文件应是一个 JSON 对象')
    continue
  }
  if (!nonEmpty(p.id)) err(file, '缺少试卷 id')
  else if (papers.has(p.id)) err(file, `试卷 id 重复：${p.id}`)
  else if (idOfFile(file) !== p.id) warn(file, `文件名（${idOfFile(file)}）与试卷 id（${p.id}）不一致`)
  if (!nonEmpty(p.name)) err(file, '缺少试卷名称 name')
  if (p.year !== undefined && p.year !== null) err(file, `真题不能内置在 content/ 里（year: ${p.year}），请在网站的"内容管理"中导入`)
  if (!(typeof p.durationMinutes === 'number' && p.durationMinutes > 0)) err(file, 'durationMinutes 应为正数')
  if (!(typeof p.totalScore === 'number' && p.totalScore > 0)) err(file, 'totalScore 应为正数')
  if (!Array.isArray(p.sections) || p.sections.length === 0) {
    err(file, 'sections 应为非空数组')
  } else {
    const seen = new Set()
    let sum = 0
    for (const s of p.sections) {
      if (!['single_choice', 'comprehensive'].includes(s?.type)) {
        err(file, `section type 不合法：${s?.type}`)
        continue
      }
      for (const id of s.questionIds ?? []) {
        const q = questions.get(id)
        if (!q) err(file, `引用了不存在的题目：${id}`)
        else {
          if (q.type !== s.type) err(file, `题目 ${id} 的类型（${q.type}）与所在部分（${s.type}）不一致`)
          if (seen.has(id)) err(file, `题目重复出现：${id}`)
          seen.add(id)
          sum += q.score
        }
      }
    }
    if (sum !== p.totalScore) err(file, `试卷各题分数之和（${sum}）与 totalScore（${p.totalScore}）不一致`)
  }
  if (isObject(p) && nonEmpty(p.id)) papers.set(p.id, p)
}

// ── 速查条目与背诵卡片 ────────────────────────────────────────────────────
const cheatsheet = new Map()
const flashcards = new Map()

/** 校验引用：chapterId / knowledgePointIds 必须存在且同科目 */
function checkRefs(file, item) {
  if (item.chapterId != null) {
    const ch = chapters.get(item.chapterId)
    if (!ch) err(file, `引用了不存在的章：${item.chapterId}`)
    else if (ch.subject !== item.subject) err(file, `章 ${item.chapterId} 与科目 ${item.subject} 不一致`)
  }
  for (const kpId of item.knowledgePointIds ?? []) {
    const kp = kps.get(kpId)
    if (!kp) err(file, `引用了不存在的知识点：${kpId}`)
    else if (kp.subject !== item.subject) err(file, `知识点 ${kpId} 与科目 ${item.subject} 不一致`)
  }
}

for (const file of listJson(join(root, 'cheatsheet'))) {
  const c = readJson(file)
  if (!isObject(c)) {
    if (c !== null) err(file, '速查条目应是一个 JSON 对象')
    continue
  }
  if (!nonEmpty(c.id)) err(file, '缺少 id')
  else if (cheatsheet.has(c.id)) err(file, `id 重复：${c.id}`)
  else if (idOfFile(file) !== c.id) warn(file, `文件名（${idOfFile(file)}）与 id（${c.id}）不一致`)
  if (!SUBJECTS.includes(c.subject)) err(file, `subject 不合法：${c.subject}`)
  if (!nonEmpty(c.title)) err(file, '缺少标题 title')
  if (!nonEmpty(c.body)) err(file, '缺少正文 body')
  if (!Array.isArray(c.tags)) err(file, 'tags 应为数组')
  if (!isPosInt(c.order)) err(file, 'order 应为正整数')
  if (SUBJECTS.includes(c.subject)) checkRefs(file, c)
  if (isObject(c) && nonEmpty(c.id)) cheatsheet.set(c.id, c)
}

for (const file of listJson(join(root, 'flashcards'))) {
  const f = readJson(file)
  if (!isObject(f)) {
    if (f !== null) err(file, '背诵卡片应是一个 JSON 对象')
    continue
  }
  if (!nonEmpty(f.id)) err(file, '缺少 id')
  else if (flashcards.has(f.id)) err(file, `id 重复：${f.id}`)
  else if (idOfFile(file) !== f.id) warn(file, `文件名（${idOfFile(file)}）与 id（${f.id}）不一致`)
  if (!SUBJECTS.includes(f.subject)) err(file, `subject 不合法：${f.subject}`)
  if (!nonEmpty(f.front)) err(file, '缺少正面 front')
  if (!nonEmpty(f.back)) err(file, '缺少背面 back')
  if (!Array.isArray(f.tags)) err(file, 'tags 应为数组')
  if (!isPosInt(f.order)) err(file, 'order 应为正整数')
  if (SUBJECTS.includes(f.subject)) checkRefs(file, f)
  if (isObject(f) && nonEmpty(f.id)) flashcards.set(f.id, f)
}

// ── 输出 ──────────────────────────────────────────────────────────────────
const countBy = (subject) => [...kps.values()].filter((k) => k.subject === subject).length
const chapterCountBy = (subject) => [...chapters.values()].filter((c) => c.subject === subject).length

console.log('内容校验结果')
console.log('─'.repeat(52))
for (const code of SUBJECTS) {
  console.log(`${code}  章 ${String(chapterCountBy(code)).padStart(2)}  知识点 ${String(countBy(code)).padStart(3)}`)
}
console.log(`合计：章 ${chapters.size}，知识点 ${kps.size}，题目 ${questions.size}，试卷 ${papers.size}`)
console.log(`速查条目 ${cheatsheet.size} 条，背诵卡片 ${flashcards.size} 张`)
console.log(`已编写讲解的知识点：${withContent} / ${kps.size}`)
if (missingContent.length > 0) console.log(`讲解待编写：${missingContent.length} 个`)

if (warnings.length > 0) {
  console.log(`\n提示（${warnings.length}）：`)
  for (const w of warnings) console.log(`  · ${w}`)
}
if (errors.length > 0) {
  console.log(`\n错误（${errors.length}）：`)
  for (const e of errors) console.log(`  ✗ ${e}`)
  process.exitCode = 1
} else {
  console.log('\n没有发现错误。')
}
