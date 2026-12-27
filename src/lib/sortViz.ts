/**
 * 排序可视化的算法内核（纯函数）。
 * 每种排序都被展开成一串"帧"，每帧记录数组快照、这一帧在做的事（比较 / 交换 / 归并 / 已有序区间），
 * 界面只需按顺序播放这些帧即可。与界面完全解耦，便于单元测试。
 */

export type SortAlgo = 'bubble' | 'selection' | 'insertion' | 'merge' | 'quick' | 'heap'

export interface SortFrame {
  /** 当前数组快照 */
  array: number[]
  /** 本帧正在比较的两个下标 */
  compare: [number, number] | null
  /** 本帧发生的交换 / 写入的两个下标 */
  swap: [number, number] | null
  /** 已经确定在最终位置的元素下标 */
  sorted: number[]
  /** 快排的枢轴下标 */
  pivot: number | null
  /** 一句话说明本帧在做什么 */
  note: string
}

/** 记录帧序列：持有当前数组，push 时快照 */
class FrameRecorder {
  readonly frames: SortFrame[] = []
  readonly sorted = new Set<number>()
  private arr: number[]

  constructor(initial: readonly number[]) {
    this.arr = initial.slice()
  }

  /** 同步算法内部正在原地修改的数组 */
  sync(a: readonly number[]): void {
    this.arr = a.slice()
  }

  push(partial: { compare?: [number, number] | null; swap?: [number, number] | null; pivot?: number | null; note: string }): void {
    this.frames.push({
      array: this.arr.slice(),
      compare: partial.compare ?? null,
      swap: partial.swap ?? null,
      sorted: [...this.sorted].sort((x, y) => x - y),
      pivot: partial.pivot ?? null,
      note: partial.note,
    })
  }
}

function bubbleSort(rec: FrameRecorder, input: readonly number[]): void {
  const a = input.slice()
  const n = a.length
  rec.sync(a)
  rec.push({ note: '初始序列' })
  for (let i = 0; i < n - 1; i++) {
    let swapped = false
    for (let j = 0; j < n - 1 - i; j++) {
      rec.sync(a)
      rec.push({ compare: [j, j + 1], note: `比较 a[${j}]=${a[j]} 与 a[${j + 1}]=${a[j + 1]}` })
      if (a[j] > a[j + 1]) {
        ;[a[j], a[j + 1]] = [a[j + 1], a[j]]
        swapped = true
        rec.sync(a)
        rec.push({ swap: [j, j + 1], note: '交换，把较大值后移' })
      }
    }
    rec.sorted.add(n - 1 - i)
    rec.sync(a)
    rec.push({ note: `第 ${i + 1} 趟结束，a[${n - 1 - i}] 就位` })
    if (!swapped) {
      for (let k = 0; k < n; k++) rec.sorted.add(k)
      rec.sync(a)
      rec.push({ note: '本趟无交换，已经有序，提前结束' })
      return
    }
  }
  for (let k = 0; k < n; k++) rec.sorted.add(k)
  rec.sync(a)
  rec.push({ note: '排序完成' })
}

function selectionSort(rec: FrameRecorder, input: readonly number[]): void {
  const a = input.slice()
  const n = a.length
  rec.sync(a)
  rec.push({ note: '初始序列' })
  for (let i = 0; i < n - 1; i++) {
    let min = i
    for (let j = i + 1; j < n; j++) {
      rec.sync(a)
      rec.push({ compare: [min, j], note: `在未排序部分找最小：比较 a[${min}]=${a[min]} 与 a[${j}]=${a[j]}` })
      if (a[j] < a[min]) min = j
    }
    if (min !== i) {
      ;[a[i], a[min]] = [a[min], a[i]]
      rec.sync(a)
      rec.push({ swap: [i, min], note: `把最小值换到位置 ${i}` })
    }
    rec.sorted.add(i)
    rec.sync(a)
    rec.push({ note: `a[${i}] 就位` })
  }
  for (let k = 0; k < n; k++) rec.sorted.add(k)
  rec.sync(a)
  rec.push({ note: '排序完成' })
}

function insertionSort(rec: FrameRecorder, input: readonly number[]): void {
  const a = input.slice()
  const n = a.length
  rec.sync(a)
  rec.push({ note: '初始序列' })
  for (let i = 1; i < n; i++) {
    rec.sync(a)
    rec.push({ compare: [i, i], note: `把 a[${i}]=${a[i]} 向左插入到已排好的部分` })
    let j = i
    while (j > 0 && a[j - 1] > a[j]) {
      ;[a[j - 1], a[j]] = [a[j], a[j - 1]]
      rec.sync(a)
      rec.push({ swap: [j - 1, j], note: `a[${j - 1}] > a[${j}]，交换，元素继续左移` })
      j--
    }
    rec.sync(a)
    rec.push({ note: `${a[j]} 插入到位置 ${j}` })
  }
  for (let k = 0; k < n; k++) rec.sorted.add(k)
  rec.sync(a)
  rec.push({ note: '排序完成' })
}

/** 归并排序：自顶向下分治，记录合并过程 */
function mergeSort(rec: FrameRecorder, input: readonly number[]): void {
  const a = input.slice()
  const n = a.length
  rec.sync(a)
  rec.push({ note: '初始序列' })
  function merge(lo: number, mid: number, hi: number) {
    const tmp: number[] = []
    let i = lo, j = mid + 1
    while (i <= mid && j <= hi) {
      rec.sync(a)
      rec.push({ compare: [i, j], note: `合并 a[${lo}..${mid}] 与 a[${mid + 1}..${hi}]：比较 ${a[i]} 与 ${a[j]}` })
      if (a[i] <= a[j]) tmp.push(a[i++])
      else tmp.push(a[j++])
    }
    while (i <= mid) tmp.push(a[i++])
    while (j <= hi) tmp.push(a[j++])
    for (let k = 0; k < tmp.length; k++) a[lo + k] = tmp[k]
    rec.sync(a)
    rec.push({ swap: [lo, hi], note: `合并结果写回 a[${lo}..${hi}]` })
  }
  function sort(lo: number, hi: number) {
    if (lo >= hi) return
    const mid = (lo + hi) >> 1
    sort(lo, mid)
    sort(mid + 1, hi)
    merge(lo, mid, hi)
  }
  sort(0, n - 1)
  for (let k = 0; k < n; k++) rec.sorted.add(k)
  rec.sync(a)
  rec.push({ note: '排序完成' })
}

/** 快速排序：记录分区过程 */
function quickSort(rec: FrameRecorder, input: readonly number[]): void {
  const a = input.slice()
  const n = a.length
  rec.sync(a)
  rec.push({ note: '初始序列' })
  function partition(lo: number, hi: number): number {
    const pivot = a[hi]
    rec.sync(a)
    rec.push({ pivot: hi, note: `取 a[${hi}]=${pivot} 为枢轴` })
    let i = lo - 1
    for (let j = lo; j < hi; j++) {
      rec.sync(a)
      rec.push({ compare: [j, hi], pivot: hi, note: `比较 a[${j}]=${a[j]} 与枢轴 ${pivot}` })
      if (a[j] < pivot) {
        i++
        ;[a[i], a[j]] = [a[j], a[i]]
        rec.sync(a)
        rec.push({ swap: [i, j], pivot: hi, note: '小于枢轴，换到左侧' })
      }
    }
    ;[a[i + 1], a[hi]] = [a[hi], a[i + 1]]
    rec.sync(a)
    rec.push({ swap: [i + 1, hi], note: `枢轴落到最终位置 ${i + 1}` })
    rec.sorted.add(i + 1)
    return i + 1
  }
  function sort(lo: number, hi: number) {
    if (lo > hi) return
    const p = partition(lo, hi)
    sort(lo, p - 1)
    sort(p + 1, hi)
  }
  sort(0, n - 1)
  for (let k = 0; k < n; k++) rec.sorted.add(k)
  rec.sync(a)
  rec.push({ note: '排序完成' })
}

/** 堆排序：建堆 + 反复取堆顶 */
function heapSort(rec: FrameRecorder, input: readonly number[]): void {
  const a = input.slice()
  const n = a.length
  rec.sync(a)
  rec.push({ note: '初始序列' })
  function siftDown(i: number, size: number) {
    for (;;) {
      let largest = i
      const l = 2 * i + 1, r = 2 * i + 2
      if (l < size && a[l] > a[largest]) largest = l
      if (r < size && a[r] > a[largest]) largest = r
      if (largest === i) return
      ;[a[i], a[largest]] = [a[largest], a[i]]
      rec.sync(a)
      rec.push({ swap: [i, largest], note: `下沉：a[${i}] 与较大的孩子 a[${largest}] 交换` })
      i = largest
    }
  }
  for (let i = (n >> 1) - 1; i >= 0; i--) siftDown(i, n)
  rec.sync(a)
  rec.push({ note: '建成大顶堆' })
  for (let end = n - 1; end > 0; end--) {
    ;[a[0], a[end]] = [a[end], a[0]]
    rec.sync(a)
    rec.push({ swap: [0, end], note: `堆顶（最大）换到末尾 a[${end}]` })
    rec.sorted.add(end)
    siftDown(0, end)
  }
  for (let k = 0; k < n; k++) rec.sorted.add(k)
  rec.sync(a)
  rec.push({ note: '排序完成' })
}

export const SORT_ALGOS: readonly { key: SortAlgo; name: string; idea: string; complexity: string; stable: boolean }[] = [
  { key: 'bubble', name: '冒泡排序', idea: '相邻比较，把较大的逐步后移', complexity: 'O(n²)，稳定', stable: true },
  { key: 'selection', name: '简单选择排序', idea: '每趟选出未排序部分的最小值放到前面', complexity: 'O(n²)，不稳定', stable: false },
  { key: 'insertion', name: '直接插入排序', idea: '把当前元素插入前面已排好部分的位置', complexity: 'O(n²)，稳定', stable: true },
  { key: 'merge', name: '归并排序', idea: '分治：两两有序子序列合并', complexity: 'O(n log n)，稳定', stable: true },
  { key: 'quick', name: '快速排序', idea: '选枢轴分区，递归处理左右', complexity: '平均 O(n log n)，不稳定', stable: false },
  { key: 'heap', name: '堆排序', idea: '建大顶堆，反复把堆顶换到末尾', complexity: 'O(n log n)，不稳定', stable: false },
]

/** 把一组数据展开成某算法的帧序列 */
export function buildSortFrames(algo: SortAlgo, input: readonly number[]): SortFrame[] {
  if (input.length === 0) return []
  const rec = new FrameRecorder(input)
  switch (algo) {
    case 'bubble': bubbleSort(rec, input); break
    case 'selection': selectionSort(rec, input); break
    case 'insertion': insertionSort(rec, input); break
    case 'merge': mergeSort(rec, input); break
    case 'quick': quickSort(rec, input); break
    case 'heap': heapSort(rec, input); break
  }
  return rec.frames
}

/** 生成一组适合演示的随机数据（长度 size，值 5–99，互不重复） */
export function randomArray(size = 10, random: () => number = Math.random): number[] {
  const used = new Set<number>()
  const arr: number[] = []
  while (arr.length < size) {
    const v = Math.floor(random() * 95) + 5
    if (!used.has(v)) {
      used.add(v)
      arr.push(v)
    }
  }
  return arr
}
