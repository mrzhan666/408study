# content/ 目录：内容编写规范

这里存放网站的全部**内置内容**：章节、知识点、讲解、题目、试卷、速查条目、背诵卡片。内容与代码分离，**改内容不需要改代码**——增删改本目录下的文件后重新构建（线上就是 `git push`）即可生效。

| 目录 | 放什么 | 文件组织 |
|---|---|---|
| `chapters/` | 章 | 每章一个 JSON，文件名就是章 id，如 `DS-03.json` |
| `knowledge/DS/` `CO/` `OS/` `CN/` | 知识点 | 每个知识点两个文件：元数据 `DS-03.2.json` + 讲解正文 `DS-03-02.md` |
| `questions/DS/` … | 原创题（已在用） | 每道题一个 JSON，如 `DS-03-007.json`；目前是数据结构第 1–3 章 |
| `papers/` | 内置试卷（原创题组成的单元测验） | 每套试卷一个 JSON，如 `DS-unit-01.json` |
| `cheatsheet/<科目>/` | 速查条目（公式 / 结论 / 易错点） | 每条一个 JSON，如 `CS-DS-003.json` |
| `flashcards/<科目>/` | 背诵卡片（正面问题、背面答案） | 每张一个 JSON，如 `FC-DS-001.json` |

编号规则：`科目代码-章号.知识点序号`，例如 `DS-03.2`。科目代码：`DS` 数据结构、`CO` 计算机组成原理、`OS` 操作系统、`CN` 计算机网络。

## 两条硬规则

1. **真题只能由你在网站的"内容管理"页导入**，不要写进 `questions/` 或 `papers/`。校验脚本发现 `source: "exam"` 的内置题目、或 `year` 有值的内置试卷，都会直接报错。
2. 改完内容先跑校验，没有错误再提交：

   ```bash
   npm run validate:content
   ```

## 章：`chapters/<章id>.json`

```json
{
  "id": "DS-03",
  "subject": "DS",
  "name": "栈、队列和数组",
  "order": 3
}
```

| 字段 | 说明 |
|---|---|
| `id` | `科目代码-两位章号` |
| `subject` | `DS` / `CO` / `OS` / `CN` |
| `name` | 章名，显示在知识树上 |
| `order` | 章序号，与 id 中的章号一致 |

## 知识点：`knowledge/<科目>/<知识点id>.json`

```json
{
  "id": "DS-03.2",
  "subject": "DS",
  "chapterId": "DS-03",
  "name": "队列",
  "summary": "循环队列（判空判满）、链队列、双端队列",
  "order": 2,
  "importance": "medium",
  "content": "content/knowledge/DS/DS-03-02.md"
}
```

| 字段 | 说明 |
|---|---|
| `id` | `章id.序号`，序号从 1 开始，每章内连续 |
| `subject` / `chapterId` | 必须与所属章一致 |
| `name` | 简短名称，显示在知识树上 |
| `summary` | 可选。一句话考点范围，显示在知识点页标题下方 |
| `order` | 知识点序号，与 id 中的序号一致 |
| `importance` | 重要程度：`high` 高频 / `medium` 常考 / `low` 一般。**可以直接改**，这是按大纲要求和备考共识给的判断，不是统计数据 |
| `content` | 讲解正文路径，固定为 `content/knowledge/<科目>/<章id>-<两位序号>.md` |

**新增知识点**：建好 JSON，再写对应路径的 Markdown，重新构建即可。知识树、上一篇/下一篇、搜索都会自动收录。

## 讲解正文：Markdown

每个知识点的讲解**固定包含七个板块**，按下面的顺序写（测试会检查这七个二级标题）：

```markdown
## 一句话概述

用一两句话说明这个知识点是什么、考试考什么。

## 核心概念与原理

……

## 考点与常见考法

**选择题怎么考**
- ……

**综合题怎么考**
- ……

## 必背公式与结论

……

## 易错点

- ……

## 典型例题

### 例题 1（选择题）

题干。

- A. ……
- B. ……
- C. ……
- D. ……

**答案**：B

**解析**：……（写清推导过程，以及另外三个选项错在哪里）

## 关联知识点

- [DS-02.3 链表](kp://DS-02.3)：一句话说明为什么相关。
```

写作要点：

- **公式**：行内用 `$...$`，独立成行用 `$$...$$`（前后各空一行）。公式里不要写中文，中文说明放到公式外面。
- **代码**：用三个反引号加 `c` 开头的代码块，会自动做 C 语言语法高亮并带"复制"按钮。也支持 `cpp`、`x86asm`、`armasm`。
- **表格**：标准 Markdown 表格（GFM）。单元格里的内容如需换行，写成两句话，不要用 HTML 的 `<br>`（不会被渲染）。表头和单元格里的公式不会断行，太宽时整张表可以横向滚动。
- **链接到其他知识点**：`[显示文字](kp://DS-02.3)`。链接文字留空时自动显示知识点名称。
- **例题**：每篇 3–4 题，都要有详细解析。选择题用"答案 + 解析"，算法设计题用"设计思想 + 代码 + 复杂度"。答案必须自己验算过。
- **教材有差异的地方要注明**（例如循环队列的 `rear` 指向哪里：严蔚敏教材与王道不同）。
- 不写 HTML 标签，渲染器不解析 HTML。
- 一个知识点一个文件，文件名 `DS-03-02.md`（序号补足两位）。

## 题目：`questions/<科目>/<题目id>.json`

单选题：

```json
{
  "id": "DS-03-007",
  "subject": "DS",
  "chapterId": "DS-03",
  "knowledgePointIds": ["DS-03.2"],
  "type": "single_choice",
  "difficulty": 2,
  "source": "original",
  "year": null,
  "stem": "题干，支持 Markdown 和 LaTeX 公式",
  "options": [
    { "key": "A", "text": "选项内容" },
    { "key": "B", "text": "选项内容" },
    { "key": "C", "text": "选项内容" },
    { "key": "D", "text": "选项内容" }
  ],
  "answer": "B",
  "analysis": "解析：推导过程、为什么错、易错点",
  "score": 2,
  "verified": true,
  "tags": []
}
```

综合应用题：

```json
{
  "id": "DS-05-101",
  "subject": "DS",
  "chapterId": "DS-05",
  "knowledgePointIds": ["DS-05.3"],
  "type": "comprehensive",
  "difficulty": 4,
  "source": "original",
  "year": null,
  "stem": "题干",
  "subQuestions": [
    {
      "label": "1",
      "stem": "小问题干",
      "score": 5,
      "answer": "参考答案",
      "rubric": ["评分要点 1（2 分）", "评分要点 2（3 分）"]
    }
  ],
  "analysis": "整体解析",
  "score": 13,
  "verified": true,
  "tags": []
}
```

| 字段 | 说明 |
|---|---|
| `type` | `single_choice` / `comprehensive` |
| `difficulty` | 1–5，1 最简单，5 最难 |
| `source` | `original` 原创题 / `exam` 真题（只能由用户在网站里导入）/ `user` 用户手动录入 |
| `year` | 真题年份；非真题为 `null` |
| `verified` | `false` 时网站显示"待校验"标记。没把握的题设为 `false` |
| `subQuestions` | 综合题的小问，2–4 个；各小问 `score` 之和必须等于题目 `score` |

## 内置试卷：`papers/<试卷id>.json`

这里只放**用原创题组成的试卷**（如单元测验）。`questionIds` 必须引用 `questions/` 里已有的原创题；真题试卷不能放在这里，只能在网站"内容管理 → 试卷"里由用户导入。校验脚本发现 `year` 有值（真题）会报错。

```json
{
  "id": "DS-unit-01",
  "year": null,
  "name": "数据结构 第 1–3 章 单元测验（一）",
  "durationMinutes": 60,
  "totalScore": 62,
  "sections": [
    { "type": "single_choice", "questionIds": ["DS-01-001", "…"] },
    { "type": "comprehensive", "questionIds": ["DS-02-101", "…"] }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `year` | 内置试卷一律为 `null`；真题由用户在网站里导入 |
| `sections` | 各部分按题型分组；`totalScore` 必须等于所有题目 `score` 之和（不一致会报错） |

> 用户在网站里"粘贴导入"的真题试卷是另一种写法：`{ "paper": {…}, "questions": […] }`，题目随试卷一起给出，`totalScore` 和 `sections` 由网站自动计算。详见网站"内容管理 → 试卷"页里的格式说明。

## 速查条目：`cheatsheet/<科目>/<id>.json`

```json
{
  "id": "CS-DS-003",
  "subject": "DS",
  "chapterId": "DS-03",
  "knowledgePointIds": ["DS-03.2"],
  "title": "循环队列（牺牲一个单元法）",
  "body": "Markdown + LaTeX，如判满 $(rear+1)\\%m == front$",
  "tags": ["公式", "高频", "易错点"],
  "order": 3
}
```

| 字段 | 说明 |
|---|---|
| `chapterId` | 所属章，可为 `null`（跨章的通用结论） |
| `body` | 正文，支持 Markdown 与 LaTeX 公式 |
| `tags` | 分类标签，如"公式""结论""易错点""高频" |
| `order` | 同一科目内的显示顺序（正整数） |

## 背诵卡片：`flashcards/<科目>/<id>.json`

```json
{
  "id": "FC-DS-001",
  "subject": "DS",
  "chapterId": "DS-03",
  "knowledgePointIds": ["DS-03.2"],
  "front": "循环队列的判满条件是什么？",
  "back": "容量 m：$(rear+1)\\%m == front$",
  "tags": ["循环队列"],
  "order": 1
}
```

`front` 是问题 / 提示，`back` 是答案，都支持 Markdown 与 LaTeX。复习间隔与错题本相同（1/3/7/15/30 天），自评"记住了 / 没记住"。

## 校验脚本检查什么

`npm run validate:content` 会检查并输出各科的章数、知识点数、题目数、试卷数、速查条目数、背诵卡片数：

- id 格式正确且不重复；知识点的 `chapterId` 存在，`subject` 与所属章一致，`order` 与 id 中的序号一致；
- `importance`、`content` 路径、文件名是否符合约定；
- 每章的知识点序号从 1 开始连续（断号会提示）；
- 题目的 `knowledgePointIds`、选项、答案、分值是否合法；内置题库里不允许出现真题；
- 内置试卷的 id 唯一、不引用真题（`year` 必须为 null）、引用的题目存在且类型匹配、各题分数之和等于 `totalScore`；
- 速查条目、背诵卡片的必填字段、`subject`、`order` 是否合法，引用的章 / 知识点是否存在且同科目。

讲解还没写的知识点只统计数量，不算错误。**有错误时脚本以非零状态退出，自动部署会停在发布之前。**
