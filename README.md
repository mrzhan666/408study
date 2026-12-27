# 408 学习平台

只给一个人用的 408 考研专业课学习网站：**学知识点 → 刷题 → 真题模考 → 错题复习 → 看数据**，全部在浏览器里完成。不需要注册登录，学习数据保存在浏览器本地。

- **在线地址**：<https://mrzhan666.github.io/408study/>
- **源码仓库**：<https://github.com/mrzhan666/408study>（公开）
- **当前进度**：里程碑 **M1（骨架 + 知识体系）** 已完成并上线，其余模块按里程碑陆续上线，见文末"开发进度"。

## 现在能做什么

| 模块 | 状态 | 说明 |
|---|---|---|
| 知识体系 | ✅ 可用 | 四门课完整的"科目 → 章 → 知识点"三级树（23 章、124 个知识点），每章显示学习进度 |
| 知识点讲解 | 🟡 分批补全 | 数据结构第 1–3 章共 11 篇已完成（每篇含 7 个板块和典型例题），其余陆续编写 |
| 掌握状态 | ✅ 可用 | 未开始 / 学习中 / 已掌握 / 需复习，可手动切换；首次阅读自动变为"学习中" |
| 阅读记忆 | ✅ 可用 | 记住上次读到的位置；知识点页有上一篇 / 下一篇 |
| 深浅色 | ✅ 可用 | 浅色 / 深色 / 跟随系统，侧栏或顶栏一键切换 |
| 手机适配 | ✅ 可用 | 底部标签栏（首页 / 学习 / 刷题 / 模考 / 我的），全屏目录抽屉 |
| 数据备份 | ✅ 可用 | 设置页导出 / 导入 JSON 备份，支持"合并"和"替换"两种导入方式 |
| 考试倒计时 | ✅ 可用 | 默认 2027-12-25，目标 135 分，可在设置里修改 |
| 刷题、内容管理 | ⏳ M2 | |
| 真题模考、错题本 | ⏳ M3 | |
| 学习数据、学习计划、速查与背诵 | ⏳ M4 | |
| 可视化 | ⏳ M6 | |
| AI 助手 | ⏳ M7 | 架构已预留，确认后再做 |

未上线的模块在导航中带有里程碑标记，点进去是说明页。

## 本地运行

需要 Node.js 24 或更新版本。

```bash
npm install        # 首次运行前安装依赖
npm run dev        # 启动开发服务器，按提示打开地址（默认 http://localhost:5173）
```

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器，改代码和内容后自动刷新 |
| `npm run build` | 类型检查 + 打包到 `dist/`，并生成 `404.html` |
| `npm run preview` | 本地预览打包后的网站 |
| `npm test` | 运行全部测试（核心算法、内容完整性、本地存储） |
| `npm run validate:content` | 校验 `content/` 下的内容文件 |

本机没有把 Node.js 加进 PATH 时，Windows 上可以用绝对路径调用，例如 `"D:\app\nodejs\npm.cmd" run dev`。

## 目录结构

```
├─ content/               内置内容（与代码分离，改内容不需要改代码）→ 写法见 content/README.md
│  ├─ chapters/           每章一个 JSON
│  ├─ knowledge/<科目>/    每个知识点一个 JSON + 一个 Markdown 讲解
│  ├─ questions/<科目>/    每道题一个 JSON（M2 起使用）
│  └─ papers/             每套试卷一个 JSON（M3 起使用）
├─ scripts/
│  ├─ validate-content.mjs 内容校验脚本
│  └─ postbuild.mjs       构建后生成 404.html（GitHub Pages 的路由回退）
├─ src/
│  ├─ pages/              页面：首页、知识体系、设置、占位页……
│  ├─ components/         组件：ui/ 基础组件、learn/ 知识体系、md/ Markdown 渲染、subject/ 科目标签
│  ├─ layouts/            布局：桌面侧边栏、手机顶部栏与底部标签栏
│  ├─ data/               内容加载（构建时收集 content/）、类型定义
│  ├─ db/                 本地数据库（IndexedDB / Dexie）的表定义、读写、备份
│  ├─ lib/                纯函数算法：倒计时、进度、记录合并、内容排序……（含测试）
│  │  └─ ai/              AI 助手预留接口
│  ├─ hooks/              React hooks：主题、阅读计时、页面标题……
│  ├─ store/              界面状态（Zustand）
│  └─ styles/             全局样式（Tailwind、四科主题色、代码高亮配色）
├─ .github/workflows/     自动部署到 GitHub Pages 的工作流
└─ index.html
```

## 内容怎么改

知识点、讲解、题目、试卷的文件格式和写法全部写在 [content/README.md](content/README.md)。要点：

- 每个**章节**、每个**知识点**、每道**题**各是一个 JSON 文件，讲解正文是一个 Markdown 文件。
- 改完先运行 `npm run validate:content`，没有错误再提交。
- **真题只能在网站的"内容管理"页导入**（M2 上线），不要写进 `content/`。
- 知识点的"高频 / 常考 / 一般"标签可以直接改 JSON 里的 `importance` 字段。

## 学习数据

- 所有学习数据（知识点状态、阅读位置、学习时长、做题记录等）保存在**当前浏览器**的 IndexedDB 中，不上传到任何服务器。
- **数据与网址绑定**：换浏览器、换设备、清除浏览数据，或网站换了域名，数据都不会跟着走。迁移前先在"设置 → 数据备份与恢复"导出备份文件，再到新环境导入。
- 导入有两种方式：
  - **与现有数据合并**：两边的记录都保留，同一条以更新时间较新的为准，已删除的记录保持删除。适合在两台设备间同步。
  - **清空后替换**：先删除本机全部数据，再写入备份内容。
- 表结构从第一版就带有更新时间戳和删除标记，多设备自动同步（GitHub Gist，M3 之后交付）会直接复用这套合并规则。

## 部署到 GitHub Pages

网站是纯静态站点，每次 `git push` 到 `main` 分支后，GitHub 会自动：校验内容 → 运行测试 → 构建 → 发布。任何一步失败都不会发布新版本。

### 之后的每次更新

```bash
git add .
git commit -m "说明改了什么"
git push
```

一两分钟后线上就更新了。网站内容有缓存时，刷新一下页面即可。

如果 `git push` 很慢或提示连接失败（无法连接 github.com），需要让 Git 使用代理软件的端口：

```bash
git config --global http.https://github.com.proxy http://127.0.0.1:端口
```

### 首次部署（已完成，留作备查）

1. **安装 Git**：<https://git-scm.com/downloads>（Windows 版自带 Git Credential Manager，第一次推送时会弹出浏览器让你登录 GitHub，之后不用再登录）。
2. **在 GitHub 新建一个空仓库**：不要勾选 README、.gitignore、License。名字随意（本项目的仓库叫 `408study`）。免费账号需要把仓库设为 **Public**。
3. **在项目目录执行**（把 `<用户名>` 换成你的 GitHub 用户名）：

   ```bash
   git init
   git add .
   git commit -m "M1：骨架 + 知识体系"
   git branch -M main
   git remote add origin https://github.com/<用户名>/408study.git
   git push -u origin main
   ```

4. **确认 Pages 已开启**：打开仓库的 **Settings → Pages**，"Build and deployment" 下的 **Source** 应为 **GitHub Actions**。部署工作流会尝试自动开启；如果没有，在这里手动选一次即可。
5. 打开仓库的 **Actions** 页面，等"Deploy to GitHub Pages"工作流跑完（约 1–2 分钟），在页面顶部可以看到站点地址：`https://<用户名>.github.io/<仓库名>/`。

### 之后的每次更新

```bash
git add .
git commit -m "说明改了什么"
git push
```

一两分钟后线上就更新了。网站内容有缓存时，刷新一下页面即可。

### 说明

- **网址**：`https://<用户名>.github.io/<仓库名>/`。工作流会按仓库名自动设置子路径。如果仓库名就是 `<用户名>.github.io`（网站部署在根路径），需要把 `.github/workflows/deploy.yml` 里的 `BASE_PATH` 改成 `'/'`。
- **直接打开深层网址**（例如把某个知识点的链接发给自己）也能正常显示：构建时生成的 `404.html` 会把路径交还给应用处理。
- **仓库是公开的**：代码和 `content/` 下的内容（讲解、原创题及答案）任何人都能看到。你的学习数据不在仓库里，不会泄露。

## 技术栈

| 部分 | 选型 |
|---|---|
| 框架 | React 19 + TypeScript（严格模式）+ Vite 8 |
| 样式 | Tailwind CSS 4 + @tailwindcss/typography；四门课各有主题色 |
| 路由 / 状态 | React Router 8 / Zustand |
| 本地数据 | IndexedDB（Dexie 4） |
| Markdown 与公式 | react-markdown + remark-gfm / remark-math + KaTeX；代码高亮 rehype-highlight |
| 测试 | Vitest（本地存储的测试使用 fake-indexeddb） |

图表（ECharts）会在学习数据页（M4）引入。

## 开发进度

| 里程碑 | 内容 | 状态 |
|---|---|---|
| M0 | 方案确认 | ✅ |
| M1 | 项目骨架、布局与导航、深浅色、本地存储层、完整知识树、知识点页、公式 / 代码 / 表格渲染、备份导入导出 | ✅ |
| M2 | 题库与刷题：筛选、答题、作答记录、收藏、内容管理（录入 / 粘贴导入 / 导出） | ⏳ |
| M3 | 真题模考、错题本与间隔复习 | ⏳ |
| M3+ | 多设备同步（GitHub Gist） | ⏳ |
| M4 | 学习数据、学习计划、速查表、背诵卡片 | ⏳ |
| M5 | 补全四门课的全部讲解、扩充题库 | ⏳ |
| M6 | 算法与过程可视化 | ⏳ |
| M7 | AI 答疑助手 | ⏳ |
