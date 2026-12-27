import { describe, expect, it } from 'vitest'
import {
  REVIEW_INTERVALS_DAYS,
  REVIEW_STAGE_COUNT,
  daysUntilReview,
  isReviewDue,
  reviewDueLabel,
  reviewRoundLabel,
  reviewWaitMs,
  scheduleAfterReviewPassed,
  scheduleAfterWrong,
  splitByDue,
} from './review'

const DAY = 24 * 60 * 60 * 1000
/** 2027-03-10 12:00（本地时间） */
const noon = new Date(2027, 2, 10, 12).getTime()

describe('间隔复习：轮次与间隔', () => {
  it('共 5 轮，间隔为 1 / 3 / 7 / 15 / 30 天', () => {
    expect(REVIEW_INTERVALS_DAYS).toEqual([1, 3, 7, 15, 30])
    expect(REVIEW_STAGE_COUNT).toBe(5)
    expect(REVIEW_INTERVALS_DAYS.map((_, stage) => reviewWaitMs(stage) / DAY)).toEqual([1, 3, 7, 15, 30])
    // 超出范围的轮次按边界处理
    expect(reviewWaitMs(-2) / DAY).toBe(1)
    expect(reviewWaitMs(99) / DAY).toBe(30)
  })

  it('做错后回到第 1 轮，1 天后复习', () => {
    expect(scheduleAfterWrong(noon)).toEqual({ stage: 0, nextReviewAt: noon + DAY })
  })

  it('复习答对进入下一轮；第 5 轮答对后完成（返回 null）', () => {
    expect(scheduleAfterReviewPassed(0, noon)).toEqual({ stage: 1, nextReviewAt: noon + 3 * DAY })
    expect(scheduleAfterReviewPassed(1, noon)).toEqual({ stage: 2, nextReviewAt: noon + 7 * DAY })
    expect(scheduleAfterReviewPassed(3, noon)).toEqual({ stage: 4, nextReviewAt: noon + 30 * DAY })
    expect(scheduleAfterReviewPassed(4, noon)).toBeNull()
  })

  it('轮次文字从 1 开始数', () => {
    expect(reviewRoundLabel(0)).toBe('第 1 / 5 轮')
    expect(reviewRoundLabel(4)).toBe('第 5 / 5 轮')
  })
})

describe('间隔复习：到期判断', () => {
  // 当天 23:59 定的 1 天后，其实是"明天"到期：按自然日算
  const lateEvening = new Date(2027, 2, 10, 23, 59).getTime()

  it('到期那天（不论几点）就算该复习；按本地日期比较', () => {
    const due = scheduleAfterWrong(lateEvening).nextReviewAt // 3 月 11 日 23:59
    expect(isReviewDue(due, new Date(2027, 2, 11, 0, 5).getTime())).toBe(true)
    expect(isReviewDue(due, new Date(2027, 2, 10, 23, 59).getTime())).toBe(false)
  })

  it('距离复习的天数：今天 0、明天 1、过期为负', () => {
    const at = new Date(2027, 2, 13, 9).getTime()
    expect(daysUntilReview(at, new Date(2027, 2, 13, 23).getTime())).toBe(0)
    expect(daysUntilReview(at, new Date(2027, 2, 12, 1).getTime())).toBe(1)
    expect(daysUntilReview(new Date(2027, 2, 10, 1).getTime(), at)).toBe(-3)
    // 跨月也正确
    expect(daysUntilReview(new Date(2027, 3, 2).getTime(), new Date(2027, 2, 30).getTime())).toBe(3)
  })

  it('到期文字', () => {
    const now = noon
    expect(reviewDueLabel(now, now)).toBe('今天该复习')
    expect(reviewDueLabel(now + DAY, now)).toBe('明天复习')
    expect(reviewDueLabel(now + 5 * DAY, now)).toBe('5 天后复习')
    expect(reviewDueLabel(now - 2 * DAY, now)).toBe('已过期2 天')
  })

  it('按到期分组，各组内先到期的在前', () => {
    const items = [
      { id: 'a', nextReviewAt: noon + 5 * DAY },
      { id: 'b', nextReviewAt: noon - 3 * DAY },
      { id: 'c', nextReviewAt: noon },
      { id: 'd', nextReviewAt: noon - DAY },
      { id: 'e', nextReviewAt: noon + DAY },
    ]
    const { due, upcoming } = splitByDue(items, noon)
    expect(due.map((i) => i.id)).toEqual(['b', 'd', 'c'])
    expect(upcoming.map((i) => i.id)).toEqual(['e', 'a'])
  })
})
