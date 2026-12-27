import type { CheatEntry, Flashcard } from './types'
import { collectModules } from './content'
import { parseCheatEntry, parseFlashcard } from './validate'

// 速查表与背诵卡片是内置内容，构建时打包进来，随网站发布。

const cheatModules = import.meta.glob<unknown>('/content/cheatsheet/*/*.json', {
  eager: true,
  import: 'default',
})

const cardModules = import.meta.glob<unknown>('/content/flashcards/*/*.json', {
  eager: true,
  import: 'default',
})

/** 速查条目，按科目、order 排序 */
export const cheatEntries: readonly CheatEntry[] = collectModules(cheatModules, parseCheatEntry, '速查条目').sort(
  (a, b) => a.subject.localeCompare(b.subject) || a.order - b.order || a.id.localeCompare(b.id),
)

/** 背诵卡片，按科目、order 排序 */
export const flashcards: readonly Flashcard[] = collectModules(cardModules, parseFlashcard, '背诵卡片').sort(
  (a, b) => a.subject.localeCompare(b.subject) || a.order - b.order || a.id.localeCompare(b.id),
)
