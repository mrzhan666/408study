import type { SubjectCode } from './types'

export interface SubjectMeta {
  code: SubjectCode
  name: string
  /** 408 中的大约分值 */
  fullScore: number
}

/** 四门课，按考试中的出题顺序排列 */
export const SUBJECTS: readonly SubjectMeta[] = [
  { code: 'DS', name: '数据结构', fullScore: 45 },
  { code: 'CO', name: '计算机组成原理', fullScore: 45 },
  { code: 'OS', name: '操作系统', fullScore: 35 },
  { code: 'CN', name: '计算机网络', fullScore: 25 },
]

export const SUBJECT_CODES: readonly SubjectCode[] = ['DS', 'CO', 'OS', 'CN']

export function isSubjectCode(value: unknown): value is SubjectCode {
  return typeof value === 'string' && (SUBJECT_CODES as readonly string[]).includes(value)
}

/** 科目全称；未知代码原样返回 */
export function subjectName(code: string): string {
  return SUBJECTS.find((s) => s.code === code)?.name ?? code
}
