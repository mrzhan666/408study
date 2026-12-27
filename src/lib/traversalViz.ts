/**
 * 二叉树 / 图遍历可视化的算法内核（纯函数）。
 * 把一次遍历展开成一串帧：每帧记录"访问顺序"、"当前活动结点"、"栈/队列内容"和说明，界面按序播放。
 */

export interface TreeNode {
  id: string
  value: number
  left?: TreeNode
  right?: TreeNode
}

export type TreeOrder = 'pre' | 'in' | 'post' | 'level'

export interface TreeFrame {
  /** 已按遍历顺序访问过的结点 id */
  visited: string[]
  /** 本帧正在访问 / 考察的结点 */
  current: string | null
  /** 当前递归栈（pre/in/post）或队列（level）里的结点 id，栈底在前 */
  frontier: string[]
  note: string
}

/** 演示用的固定二叉树 */
export const SAMPLE_TREE: TreeNode = {
  id: 'A',
  value: 1,
  left: { id: 'B', value: 2, left: { id: 'D', value: 4 }, right: { id: 'E', value: 5 } },
  right: { id: 'C', value: 3, left: { id: 'F', value: 6 }, right: { id: 'G', value: 7 } },
}

/** 把树画在网格上需要的坐标：按中序给 x（横向位置），按深度给 y */
export interface TreeLayout {
  x: number
  y: number
}

export function layoutTree(root: TreeNode): Map<string, TreeLayout> {
  const pos = new Map<string, TreeLayout>()
  let col = 0
  function walk(node: TreeNode, depth: number) {
    if (node.left) walk(node.left, depth + 1)
    pos.set(node.id, { x: col++, y: depth })
    if (node.right) walk(node.right, depth + 1)
  }
  walk(root, 0)
  return pos
}

function walk(root: TreeNode, order: TreeOrder): TreeFrame[] {
  const frames: TreeFrame[] = []
  const visited: string[] = []
  const stack: string[] = []
  const record = (current: string | null, note: string, frontier: readonly string[]) => {
    frames.push({ visited: [...visited], current, frontier: [...frontier], note })
  }

  function dfs(node: TreeNode | undefined): void {
    if (!node) return
    stack.push(node.id)
    if (order === 'pre') {
      visited.push(node.id)
      record(node.id, `前序：访问根 ${node.id}`, stack)
    }
    dfs(node.left)
    if (order === 'in') {
      visited.push(node.id)
      record(node.id, `中序：左子树完成，访问 ${node.id}`, stack)
    }
    dfs(node.right)
    if (order === 'post') {
      visited.push(node.id)
      record(node.id, `后序：左右子树完成，访问 ${node.id}`, stack)
    }
    stack.pop()
  }

  if (order === 'level') {
    const queue: TreeNode[] = [root]
    record(null, `层序：队列初始化为 [${root.id}]`, queue.map((q) => q.id))
    while (queue.length > 0) {
      const node = queue.shift()!
      visited.push(node.id)
      record(node.id, `出队并访问 ${node.id}`, queue.map((q) => q.id))
      if (node.left) queue.push(node.left)
      if (node.right) queue.push(node.right)
      if (node.left || node.right) record(node.id, `${node.id} 的孩子入队`, queue.map((q) => q.id))
    }
    return frames
  }

  record(null, `开始${orderName(order)}遍历`, stack)
  dfs(root)
  record(null, '遍历完成', [])
  return frames
}

function orderName(order: TreeOrder): string {
  return order === 'pre' ? '前序（根左右）' : order === 'in' ? '中序（左根右）' : order === 'post' ? '后序（左右根）' : '层序'
}

export const TREE_ORDERS: readonly { key: TreeOrder; label: string; hint: string }[] = [
  { key: 'pre', label: '前序', hint: '根 → 左 → 右' },
  { key: 'in', label: '中序', hint: '左 → 根 → 右' },
  { key: 'post', label: '后序', hint: '左 → 右 → 根' },
  { key: 'level', label: '层序', hint: '逐层，借助队列' },
]

export function buildTreeFrames(root: TreeNode, order: TreeOrder): TreeFrame[] {
  return walk(root, order)
}

/** 校验：给定树的四种遍历结果（供测试与说明） */
export function traverse(root: TreeNode, order: TreeOrder): string[] {
  return buildTreeFrames(root, order)
    .reduce((acc, f) => (f.visited.length > acc.length ? f.visited : acc), [] as string[])
}

// ── 图的遍历 ──────────────────────────────────────────────────────────────

export interface Graph {
  /** 顶点标签，按顺序 */
  vertices: string[]
  /** 邻接表：顶点下标 → 相邻顶点下标数组（已升序） */
  adj: number[][]
}

export type GraphOrder = 'bfs' | 'dfs'

export interface GraphFrame {
  visited: number[]
  current: number | null
  /** 当前栈（DFS）或队列（BFS）里的顶点下标 */
  frontier: number[]
  /** 本帧正在考察的边 [u, v] */
  edge: [number, number] | null
  note: string
}

/** 演示用的无向图（7 个顶点） */
export const SAMPLE_GRAPH: Graph = {
  vertices: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  adj: [
    [1, 2], // A
    [0, 3, 5], // B
    [0, 4, 6], // C
    [1, 4], // D
    [2, 3, 6], // E
    [1], // F
    [2, 4], // G
  ],
}

/** 顶点在画布上的固定坐标（0–100 相对值），便于 SVG 连线 */
export const SAMPLE_GRAPH_POS: Record<string, { x: number; y: number }> = {
  A: { x: 20, y: 15 },
  B: { x: 8, y: 55 },
  C: { x: 50, y: 45 },
  D: { x: 30, y: 85 },
  E: { x: 72, y: 78 },
  F: { x: 8, y: 92 },
  G: { x: 92, y: 55 },
}

export function buildGraphFrames(graph: Graph, order: GraphOrder, start = 0): GraphFrame[] {
  const n = graph.vertices.length
  const frames: GraphFrame[] = []
  const visited: number[] = []
  const seen = new Array<boolean>(n).fill(false)
  const record = (current: number | null, frontier: readonly number[], edge: [number, number] | null, note: string) => {
    frames.push({ visited: [...visited], current, frontier: [...frontier], edge, note })
  }

  if (order === 'bfs') {
    const queue = [start]
    seen[start] = true
    record(start, queue, null, `从 ${graph.vertices[start]} 开始，入队并标记`)
    while (queue.length > 0) {
      const u = queue.shift()!
      visited.push(u)
      record(u, queue, null, `出队访问 ${graph.vertices[u]}`)
      for (const v of graph.adj[u]) {
        record(u, queue, [u, v], `考察边 ${graph.vertices[u]}—${graph.vertices[v]}`)
        if (!seen[v]) {
          seen[v] = true
          queue.push(v)
          record(u, queue, [u, v], `${graph.vertices[v]} 未访问，入队`)
        }
      }
    }
    record(null, [], null, '队列为空，遍历完成')
    return frames
  }

  // DFS（用显式栈，模拟递归）
  const stack: number[] = []
  function dfs(u: number) {
    seen[u] = true
    visited.push(u)
    stack.push(u)
    record(u, stack, null, `访问 ${graph.vertices[u]}（压栈）`)
    for (const v of graph.adj[u]) {
      record(u, stack, [u, v], `考察边 ${graph.vertices[u]}—${graph.vertices[v]}`)
      if (!seen[v]) dfs(v)
    }
    stack.pop()
    record(null, stack, null, `${graph.vertices[u]} 的所有邻接点处理完，回溯`)
  }
  record(null, [], null, `从 ${graph.vertices[start]} 开始深度优先`)
  dfs(start)
  record(null, [], null, '遍历完成')
  return frames
}

export const GRAPH_ORDERS: readonly { key: GraphOrder; label: string; hint: string }[] = [
  { key: 'bfs', label: '广度优先 BFS', hint: '借助队列，一层层扩散' },
  { key: 'dfs', label: '深度优先 DFS', hint: '借助栈 / 递归，一条路走到底' },
]
