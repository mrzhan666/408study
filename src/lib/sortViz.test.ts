import { describe, expect, it } from 'vitest'
import { SORT_ALGOS, buildSortFrames, randomArray, type SortAlgo } from './sortViz'

const samples: number[][] = [
  [5, 3, 8, 1, 9, 2, 7],
  [1],
  [2, 1],
  [4, 4, 4, 4], // 全相同
  [9, 8, 7, 6, 5, 4, 3, 2, 1], // 逆序
  [1, 2, 3, 4, 5], // 已有序
  [3, 1, 2, 1, 3, 2], // 有重复
]

const algoKeys = SORT_ALGOS.map((a) => a.key)

describe('排序可视化：帧序列', () => {
  for (const algo of algoKeys) {
    describe(algo, () => {
      it('每帧的 array 都是原始数据的一个排列（元素不增不减）', () => {
        for (const input of samples) {
          const frames = buildSortFrames(algo as SortAlgo, input)
          const sortedInput = [...input].sort((a, b) => a - b)
          for (const frame of frames) {
            expect([...frame.array].sort((a, b) => a - b), `${algo} 某帧元素集合变了`).toEqual(sortedInput)
          }
        }
      })

      it('最后一帧是升序，且所有下标都标记为已有序', () => {
        for (const input of samples) {
          const frames = buildSortFrames(algo as SortAlgo, input)
          const last = frames[frames.length - 1]
          expect(last.array, algo).toEqual([...input].sort((a, b) => a - b))
          expect(last.sorted, algo).toEqual(input.map((_, i) => i))
        }
      })

      it('第一帧是初始序列、没有交换，且每帧都有说明文字', () => {
        for (const input of samples) {
          const frames = buildSortFrames(algo as SortAlgo, input)
          expect(frames[0].array).toEqual(input)
          expect(frames[0].swap).toBeNull()
          for (const frame of frames) expect(frame.note.length).toBeGreaterThan(0)
        }
      })
    })
  }

  it('空数组不产生任何帧', () => {
    for (const algo of algoKeys) expect(buildSortFrames(algo as SortAlgo, [])).toEqual([])
  })

  it('帧数随规模增长，且不会爆炸（10 个元素每种算法都在合理范围）', () => {
    for (const algo of algoKeys) {
      const frames = buildSortFrames(algo as SortAlgo, randomArray(10))
      expect(frames.length).toBeGreaterThan(10)
      expect(frames.length).toBeLessThan(500)
    }
  })
})

describe('randomArray', () => {
  it('生成指定长度、互不重复、范围正确的数组', () => {
    const arr = randomArray(12)
    expect(arr).toHaveLength(12)
    expect(new Set(arr).size).toBe(12)
    for (const v of arr) expect(v).toBeGreaterThanOrEqual(5)
    for (const v of arr) expect(v).toBeLessThanOrEqual(99)
  })
  it('可注入随机源，结果可复现', () => {
    const seq = [0.1, 0.2, 0.3, 0.1, 0.9]
    let i = 0
    const rand = () => seq[i++ % seq.length]
    expect(randomArray(3, rand)).toEqual([14, 24, 33])
  })
})
