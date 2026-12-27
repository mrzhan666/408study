import { describe, expect, it } from 'vitest'
import {
  buildGraphFrames,
  buildTreeFrames,
  layoutTree,
  SAMPLE_GRAPH,
  SAMPLE_GRAPH_POS,
  SAMPLE_TREE,
  traverse,
  type GraphOrder,
  type TreeOrder,
} from './traversalViz'

describe('二叉树遍历内核', () => {
  // SAMPLE_TREE 是一棵满二叉树：A(1) 左 B(2){D,E} 右 C(3){F,G}
  it('四种遍历结果正确', () => {
    expect(traverse(SAMPLE_TREE, 'pre')).toEqual(['A', 'B', 'D', 'E', 'C', 'F', 'G'])
    expect(traverse(SAMPLE_TREE, 'in')).toEqual(['D', 'B', 'E', 'A', 'F', 'C', 'G'])
    expect(traverse(SAMPLE_TREE, 'post')).toEqual(['D', 'E', 'B', 'F', 'G', 'C', 'A'])
    expect(traverse(SAMPLE_TREE, 'level')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
  })

  it('帧序列的 visited 单调增长，最后一帧包含全部结点', () => {
    for (const order of ['pre', 'in', 'post', 'level'] as TreeOrder[]) {
      const frames = buildTreeFrames(SAMPLE_TREE, order)
      let prev = 0
      for (const frame of frames) {
        expect(frame.visited.length).toBeGreaterThanOrEqual(prev)
        prev = frame.visited.length
      }
      expect(frames[frames.length - 1].visited).toHaveLength(7)
    }
  })

  it('每帧都有说明', () => {
    const frames = buildTreeFrames(SAMPLE_TREE, 'in')
    for (const frame of frames) expect(frame.note.length).toBeGreaterThan(0)
  })

  it('单结点树也能遍历', () => {
    const only = { id: 'X', value: 9 }
    for (const order of ['pre', 'in', 'post', 'level'] as TreeOrder[]) expect(traverse(only, order)).toEqual(['X'])
  })

  it('layoutTree 按中序给横坐标：中序遍历的 x 递增', () => {
    const layout = layoutTree(SAMPLE_TREE)
    const inorder = traverse(SAMPLE_TREE, 'in')
    const xs = inorder.map((id) => layout.get(id)!.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    // 根 A 的深度为 0
    expect(layout.get('A')!.y).toBe(0)
    expect(layout.get('D')!.y).toBe(2)
  })
})

describe('图遍历内核', () => {
  const orders: GraphOrder[] = ['bfs', 'dfs']

  it('BFS / DFS 都恰好访问每个顶点一次', () => {
    for (const order of orders) {
      const frames = buildGraphFrames(SAMPLE_GRAPH, order, 0)
      const last = frames[frames.length - 1]
      expect(new Set(last.visited).size, order).toBe(SAMPLE_GRAPH.vertices.length)
      expect(last.visited.length, order).toBe(SAMPLE_GRAPH.vertices.length)
    }
  })

  it('BFS 从 A 出发的访问顺序', () => {
    // A 的邻接 B,C；B→D,F；C→E,G（按升序）
    const visited = buildGraphFrames(SAMPLE_GRAPH, 'bfs', 0).reduce<number[]>((a, f) => (f.visited.length > a.length ? f.visited : a), [])
    expect(visited.map((i) => SAMPLE_GRAPH.vertices[i])).toEqual(['A', 'B', 'C', 'D', 'F', 'E', 'G'])
  })

  it('DFS 从 A 出发的访问顺序（沿最小邻接深入）', () => {
    const visited = buildGraphFrames(SAMPLE_GRAPH, 'dfs', 0).reduce<number[]>((a, f) => (f.visited.length > a.length ? f.visited : a), [])
    // A→B→D→E→C→F? 逐步：A, B, D, E, C, G, F
    expect(visited.map((i) => SAMPLE_GRAPH.vertices[i])).toEqual(['A', 'B', 'D', 'E', 'C', 'G', 'F'])
  })

  it('邻接表是对称的（无向图）', () => {
    for (let u = 0; u < SAMPLE_GRAPH.adj.length; u++) {
      for (const v of SAMPLE_GRAPH.adj[u]) {
        expect(SAMPLE_GRAPH.adj[v], `${SAMPLE_GRAPH.vertices[u]}-${SAMPLE_GRAPH.vertices[v]} 反向缺失`).toContain(u)
      }
    }
  })

  it('每个顶点都有画布坐标', () => {
    for (const vertex of SAMPLE_GRAPH.vertices) expect(SAMPLE_GRAPH_POS[vertex]).toBeDefined()
  })

  it('每帧都有说明', () => {
    for (const order of orders) for (const frame of buildGraphFrames(SAMPLE_GRAPH, order, 0)) expect(frame.note.length).toBeGreaterThan(0)
  })
})
