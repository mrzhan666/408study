import type { KpMasteryStatus } from '../db/schema'

/**
 * 知识点掌握度算法
 * ----------------
 * 每做一次题就留下一条作答记录：作答时间 attemptedAt 和得分率 ratio（0–1）。
 * 单选题答对为 1、答错为 0；综合题按"会 = 满分、部分会 = 一半、不会 = 0"折算。
 *
 * 一个知识点的掌握度，由与它相关的全部作答记录按下面五步计算：
 *
 * 1. 时间衰减权重  w = 0.5^(距今天数 / 30)
 *    越久远的作答权重越低，30 天前的作答只算一半，用来体现遗忘。
 * 2. 证据量  evidence = Σ w
 *    相当于"考虑了时间衰减之后的作答次数"，反映这个结论有多可信。
 * 3. 加权正确率  accuracy = Σ (w × ratio) / Σ w
 * 4. 可信度  confidence = 1 − e^(−evidence / 4)
 *    作答越多越接近 1：约 1 次作答时为 22%，3 次时为 53%，6 次时为 78%，12 次时为 95%。
 * 5. 掌握度  mastery = 100 × accuracy × confidence（四舍五入取整）
 *    只做对 1 题时 mastery 只有 22，证据不足时不会被误判为"已掌握"。
 *
 * 状态的自动判定见 autoKpStatus。用户手动设置过的状态（manual = true）不会被改写，
 * 但掌握度数值照常更新，供学习数据页展示。
 */

/** 权重减半所需的天数 */
export const MASTERY_HALF_LIFE_DAYS = 30
/** 证据量的增长尺度：越大，达到同样的可信度需要的作答越多 */
export const MASTERY_EVIDENCE_SCALE = 4
/** 证据量达到这个值之前，不自动改变状态（约等于最近连续做对 6 题） */
export const MASTERY_MIN_EVIDENCE = 6
/** 掌握度达到这个值判定为"已掌握" */
export const MASTERY_MASTERED_AT = 80
/** 掌握度低于这个值判定为"需复习" */
export const MASTERY_REVIEW_AT = 50
/** 已是"已掌握"时，掌握度回落到这个值以上仍然保持，避免因为偶尔回落而频繁变动 */
export const MASTERY_KEEP_MASTERED_AT = 60

export interface MasterySample {
  /** 作答时间（毫秒时间戳） */
  at: number
  /** 得分率 0–1 */
  ratio: number
}

export interface MasteryResult {
  /** 掌握度 0–100 */
  mastery: number
  /** 加权正确率 0–1 */
  accuracy: number
  /** 证据量 */
  evidence: number
}

const DAY_MS = 24 * 60 * 60 * 1000

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0
  return Math.min(1, Math.max(0, value))
}

/** 一次作答在当前时刻的权重 */
export function timeWeight(at: number, now: number): number {
  const ageDays = Math.max(0, now - at) / DAY_MS
  return 2 ** -(ageDays / MASTERY_HALF_LIFE_DAYS)
}

export function computeMastery(samples: readonly MasterySample[], now: number = Date.now()): MasteryResult {
  let evidence = 0
  let weighted = 0
  for (const sample of samples) {
    const weight = timeWeight(sample.at, now)
    evidence += weight
    weighted += weight * clamp01(sample.ratio)
  }
  if (evidence === 0) return { mastery: 0, accuracy: 0, evidence: 0 }
  const accuracy = weighted / evidence
  const confidence = 1 - Math.exp(-evidence / MASTERY_EVIDENCE_SCALE)
  return { mastery: Math.round(100 * accuracy * confidence), accuracy, evidence }
}

/**
 * 根据掌握度计算自动状态：
 * - 证据不足（evidence < 6）：保持现状，只有"未开始"会被改为"学习中"；
 * - mastery ≥ 80：已掌握；
 * - mastery < 50：需复习；
 * - 其余：学习中（当前是"已掌握"且 mastery ≥ 60 时保持"已掌握"）。
 */
export function autoKpStatus(result: MasteryResult, current: KpMasteryStatus): KpMasteryStatus {
  if (result.evidence < MASTERY_MIN_EVIDENCE) return current === 'not_started' ? 'learning' : current
  if (result.mastery >= MASTERY_MASTERED_AT) return 'mastered'
  if (result.mastery < MASTERY_REVIEW_AT) return 'review'
  if (current === 'mastered' && result.mastery >= MASTERY_KEEP_MASTERED_AT) return 'mastered'
  return 'learning'
}
