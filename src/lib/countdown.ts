import { isValidIsoDate } from './time'

/**
 * 距目标日期还有多少个自然日（按本地日历计算，目标日当天为 0，已过为负数）。
 * 用"年月日"而不是"毫秒差"来算，避免夏令时/时区造成的 23 小时或 25 小时误差。
 */
export function daysUntil(targetIso: string, now: Date = new Date()): number {
  if (!isValidIsoDate(targetIso)) return Number.NaN
  const [y, m, d] = targetIso.split('-').map(Number)
  const targetUtc = Date.UTC(y, m - 1, d)
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((targetUtc - nowUtc) / 86_400_000)
}

/** 2027-12-25 → 2027 年 12 月 25 日 */
export function formatDateCN(iso: string): string {
  if (!isValidIsoDate(iso)) return iso
  const [y, m, d] = iso.split('-').map(Number)
  return `${y} 年 ${m} 月 ${d} 日`
}

/** 首页倒计时的文案 */
export function countdownLabel(days: number): string {
  if (Number.isNaN(days)) return '请在设置中填写考试日期'
  if (days > 0) return `距离考试还有 ${days} 天`
  if (days === 0) return '今天考试，加油！'
  return `考试已结束 ${-days} 天`
}
