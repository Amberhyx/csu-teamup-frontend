import assert from 'node:assert/strict'
import test from 'node:test'
import { readFeed } from '../src/features/discover/feed.ts'
import { extraFacts, timeLabel } from '../src/shared/model.ts'

test('招募只展示当前分类的非空字段，按表单顺序排列', () => {
  const extra = { skills: ' Python ', role: '数据分析', goal: ' ', level: '新手' }
  assert.deepEqual(extraFacts({ category: 'COMPETITION', extra }), [
    { key: 'role', label: '角色', value: '数据分析' },
    { key: 'skills', label: '技能', value: 'Python' },
  ])
  assert.deepEqual(extraFacts({ category: 'SPORT', extra }), [
    { key: 'level', label: '水平', value: '新手' },
  ])
  assert.deepEqual(extraFacts({ category: 'OTHER', extra: null }), [])
  assert.deepEqual(extraFacts({ category: 'UNKNOWN', extra }), [])
})

const fixed = (start_at, end_at) => timeLabel({ time_type: 'FIXED', start_at, end_at })

test('按北京时间判断同一天，只显示一次日期', () => {
  const label = fixed('2026-12-19T17:30:00Z', '2026-12-20T01:40:00Z')
  assert.match(label, /^12月20日\s*01:30–09:40$/)
})

test('跨日或跨年保留两端日期，协商时间沿用说明', () => {
  const label = fixed('2026-12-31T15:30:00Z', '2026-12-31T16:30:00Z')
  assert.match(label, /2026年12月31日\s*23:30 至 2027年1月1日\s*00:30/)
  assert.equal(timeLabel({ time_type: 'FLEXIBLE', time_note: '周末商量' }), '周末商量')
  assert.equal(fixed(null, null), '')
})

test('加载下一页时沿用游标，更新重复的招募且不重复显示', async () => {
  const first = await readFeed(async () => ({ items: [{ id: '1' }], next_cursor: 'next' }), 1)
  const second = await readFeed(async (cursor) => {
    assert.equal(cursor, 'next')
    return { items: [{ id: '1', remaining_count: 3 }, { id: '2' }] }
  }, 1, first)
  assert.deepEqual(second.items, [{ id: '1', remaining_count: 3 }, { id: '2' }])
  assert.equal(second.pages, 2)
  assert.deepEqual(first.items, [{ id: '1' }])
})

test('返回发现页时从第一页刷新至原深度，移除失效条目并使用最新游标', async () => {
  const cursors = []
  const fetchPage = async (cursor) => {
    cursors.push(cursor)
    if (!cursor) return { items: [{ id: 'new' }], next_cursor: 'changed' }
    return { items: [{ id: '2', remaining_count: 1 }], next_cursor: 'more' }
  }
  const refreshed = await readFeed(fetchPage, 2)
  assert.deepEqual(cursors, [undefined, 'changed'])
  assert.deepEqual(refreshed.items, [{ id: 'new' }, { id: '2', remaining_count: 1 }])
  assert.equal(refreshed.next_cursor, 'more')
  assert.equal(refreshed.pages, 2)
})

test('队伍减少到一页时提前结束刷新，不沿用旧游标', async () => {
  let calls = 0
  const refreshed = await readFeed(async () => {
    calls++
    return { items: [] }
  }, 3)
  assert.equal(calls, 1)
  assert.equal(refreshed.pages, 1)
  assert.equal(refreshed.next_cursor, undefined)
  assert.deepEqual(refreshed.items, [])
})
