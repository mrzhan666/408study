import { describe, expect, it } from 'vitest'
import { countdownLabel, daysUntil, formatDateCN } from './countdown'
import { formatDuration, isValidIsoDate, toDateKey } from './time'

describe('daysUntil：按自然日计算倒计时', () => {
  it('2026-12-27 距离 2027-12-25 还有 363 天', () => {
    expect(daysUntil('2027-12-25', new Date(2026, 11, 27))).toBe(363)
  })

  it('当天为 0，已过为负数', () => {
    expect(daysUntil('2027-12-25', new Date(2027, 11, 25))).toBe(0)
    expect(daysUntil('2027-12-25', new Date(2027, 11, 26))).toBe(-1)
    expect(daysUntil('2027-12-25', new Date(2028, 0, 24))).toBe(-30)
  })

  it('时刻不同不影响天数：当天夜里 23:59 仍然算同一天', () => {
    expect(daysUntil('2027-12-25', new Date(2027, 11, 24, 23, 59, 59))).toBe(1)
    expect(daysUntil('2027-12-25', new Date(2027, 11, 25, 0, 0, 1))).toBe(0)
  })

  it('跨闰年与跨月都正确', () => {
    expect(daysUntil('2024-03-01', new Date(2024, 1, 28))).toBe(2)
    expect(daysUntil('2027-01-01', new Date(2026, 11, 31))).toBe(1)
    expect(daysUntil('2028-12-25', new Date(2026, 11, 27))).toBe(364 + 365)
  })

  it('日期非法时返回 NaN', () => {
    expect(daysUntil('2027-02-30', new Date(2027, 0, 1))).toBeNaN()
    expect(daysUntil('', new Date())).toBeNaN()
  })
})

describe('倒计时文案', () => {
  it(' countdownLabel ', () => {
    expect(countdownLabel(363)).toBe('距离考试还有 363 天')
    expect(countdownLabel(1)).toBe('距离考试还有 1 天')
    expect(countdownLabel(0)).toBe('今天考试，加油！')
    expect(countdownLabel(-3)).toBe('考试已结束 3 天')
    expect(countdownLabel(Number.NaN)).toBe('请在设置中填写考试日期')
  })

  it('formatDateCN', () => {
    expect(formatDateCN('2027-12-25')).toBe('2027 年 12 月 25 日')
    expect(formatDateCN('bad')).toBe('bad')
  })
})

describe('日期工具', () => {
  it('toDateKey 输出本地日期', () => {
    expect(toDateKey(new Date(2027, 0, 5))).toBe('2027-01-05')
    expect(toDateKey(new Date(2027, 11, 31))).toBe('2027-12-31')
  })

  it('isValidIsoDate 拒绝不存在的日期与错误格式', () => {
    expect(isValidIsoDate('2027-12-25')).toBe(true)
    expect(isValidIsoDate('2024-02-29')).toBe(true)
    expect(isValidIsoDate('2027-02-29')).toBe(false)
    expect(isValidIsoDate('2027-2-5')).toBe(false)
    expect(isValidIsoDate('2027/12/25')).toBe(false)
  })

  it('formatDuration', () => {
    expect(formatDuration(0)).toBe('00:00')
    expect(formatDuration(65)).toBe('01:05')
    expect(formatDuration(3_661)).toBe('1:01:01')
    expect(formatDuration(179.9)).toBe('02:59')
  })
})
