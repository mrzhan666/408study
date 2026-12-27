import { describe, expect, it } from 'vitest'
import { resolveSpaRedirect } from './spaRedirect'

describe('resolveSpaRedirect：还原 GitHub Pages 404 回退留下的路径', () => {
  it('地址里没有 redirect 参数时不需要处理', () => {
    expect(resolveSpaRedirect('/', { search: '' })).toBeNull()
    expect(resolveSpaRedirect('/', { search: '?foo=1' })).toBeNull()
  })

  it('根路径部署：还原为真实路径', () => {
    expect(resolveSpaRedirect('/', { search: '?redirect=%2Flearn%2FDS-03.2' })).toBe('/learn/DS-03.2')
  })

  it('子路径部署：结果带上部署前缀', () => {
    expect(resolveSpaRedirect('/kaoyan-408/', { search: '?redirect=%2Flearn%2FDS-03.2' })).toBe(
      '/kaoyan-408/learn/DS-03.2',
    )
    // base 不带尾斜杠也能正确处理
    expect(resolveSpaRedirect('/kaoyan-408', { search: '?redirect=%2Fsettings' })).toBe('/kaoyan-408/settings')
  })

  it('redirect 值里多余的斜杠会被去掉，查询串与锚点原样保留', () => {
    expect(
      resolveSpaRedirect('/', { search: '?redirect=%2F%2Fpractice%3Ftab%3D1%23top' }),
    ).toBe('/practice?tab=1#top')
  })
})
