import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { student, event } from '../../shared/api'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { TeamCard } from '../recruitment/TeamCard'
import { CampusScene } from './CampusScene'
import { VerificationGuide } from './SearchResume'
import type { Me } from '../../shared/model'
import { query } from '../../shared/api'
import { readFilters, timeOptions } from '../following/filters'
import { readFeed, type Feed, type Results } from './feed'

type FeedProps = {
  explain: () => void
  me?: Me
  onSubscribe: (source: 'RESULTS' | 'EMPTY') => void
  path: string
  active: boolean
  scope: string
  keyword: string
  filtered: boolean
  tag: string
  onTags: (tags: string[]) => void
  clear: () => void
  showAll: () => void
}

export function DiscoverFeed({
  explain,
  me,
  path,
  active,
  scope,
  keyword,
  filtered,
  tag,
  onTags,
  clear,
  showAll,
  onSubscribe,
}: FeedProps) {
  const [data, setData] = useState<Results>()
  const [error, setError] = useState<Error>()
  const [busy, setBusy] = useState(false)
  const depth = useRef(1)
  const request = useRef<AbortController | null>(null)

  const load = useCallback(
    async (previous?: Results) => {
      request.current?.abort()
      const controller = new AbortController()
      request.current = controller
      setBusy(true)
      setError(undefined)
      try {
        const result = await readFeed(
          (cursor) =>
            student.getJson<Feed>(path + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), {
              signal: controller.signal,
            }),
          depth.current,
          previous,
        )
        if (controller.signal.aborted) return
        depth.current = result.pages
        setData(result)
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err : new Error('加载失败，请重试'))
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    },
    [path],
  )

  useEffect(() => {
    if (!active) return
    function refresh() {
      if (!document.hidden) void load()
    }
    const timer = window.setTimeout(refresh, 0)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      request.current?.abort()
    }
  }, [active, load])

  const tags = useMemo(() => {
    const list: string[] = []
    for (const item of data?.items || []) {
      for (const value of item.tags || []) if (!list.includes(value)) list.push(value)
    }
    return list
  }, [data])
  useEffect(() => {
    onTags(tags)
  }, [onTags, tags])
  const items = data?.items ?? []
  const visible = tag ? items.filter((item) => item.tags?.includes(tag)) : items
  const entry = visible.length ? 'RESULTS' : 'EMPTY'
  const subscribeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const node = subscribeRef.current
    if (!node || !active || !data || !student.get()) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        event('subscription_view', '0', entry)
        observer.disconnect()
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [entry, active, data, busy, error])
  const scoped = scope !== 'all'
  const f = readFilters(path)
  const relax = (
    [
      ['time', f.time && (timeOptions[f.time] || f.time)],
      ['evening', f.evening && '晚上'],
      ['fee_type', f.fee_type && '费用限制'],
      ['location_type', f.location_type && '地点限制'],
      ['join_mode', f.join_mode && '加入方式限制'],
      ['hide_conflicts', f.hide_conflicts && '隐藏冲突'],
      ['category', f.category && '分类限制'],
      ['q', f.q && '关键词'],
    ] as const
  ).find(([, label]) => label)
  const undated = (team: Results['items'][number]) =>
    f.hide_conflicts && ['FLEXIBLE', 'RECURRING'].includes(team.time_type)
  const subscribe = active && (
    <button
      ref={subscribeRef}
      type="button"
      className="link-button accent"
      onClick={() => onSubscribe(entry)}
    >
      <Icon name="bell" size={16} />
      订阅此类招募
    </button>
  )
  const emptyTitle = tag
    ? '没有找到「' + tag + '」相关的招募'
    : keyword
      ? '没有找到“' + keyword + '”相关的招募'
      : filtered
        ? '暂时没有符合条件的招募'
        : scoped
          ? (scope === 'school' ? '本校' : '该城市') + '暂时没有招募'
          : me?.verification.verified
            ? '暂时没有可参与的招募'
            : '暂时没有公开招募'

  return (
    <div className="discover-feed">
      <div className="feed-heading spread">
        <h2>{scoped ? (scope === 'school' ? '本校招募' : '同城招募') : '最新招募'}</h2>
        {!!visible.length && subscribe}
        <button
          className="link-button refresh-feed"
          type="button"
          disabled={busy}
          onClick={() => void load()}
        >
          <Icon name="refresh" size={15} />
          {busy ? '更新中' : '刷新'}
        </button>
      </div>
      <Failure error={error} retry={() => void load()} />
      {!data && !error && (
        <div className="discover-feed-loading">
          <Skeleton />
        </div>
      )}
      {data && !visible.length && !error && !busy && !data.next_cursor && (
        <div className="feed-empty" role="status">
          <CampusScene />
          <h2>{emptyTitle}</h2>
          {!me?.verification.verified ? (
            active && <VerificationGuide me={me} path={path} browse={() => void load()} explain={explain} />
          ) : (
            <>
              {relax && (
                <Link
                  className="button primary"
                  to={(() => {
                    const params = new URLSearchParams(path.split('?')[1])
                    params.delete(relax[0])
                    params.delete('preferred_city_id')
                    return '/?' + params.toString()
                  })()}
                >
                  取消{relax[1]}
                </Link>
              )}
              {scoped && !relax && (
                <button className="button" onClick={showAll}>
                  查看全部地区
                </button>
              )}
              <Link className="button" to={query('/publish', { category: f.category, keyword: f.q })}>
                <Icon name="plus" size={17} />
                发起招募
              </Link>
            </>
          )}
          {subscribe}
          {filtered && (
            <button className="link-button" onClick={clear}>
              清除筛选
            </button>
          )}
        </div>
      )}
      {data && (
        <div className="stack discover-feed-results" aria-busy={busy}>
          {visible
            .filter((team) => !undated(team))
            .map((team) => (
              <TeamCard key={team.id} team={team} />
            ))}
          {visible.some(undated) && (
            <>
              <h3>时间待定 · 无法判断冲突</h3>
              {visible.filter(undated).map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
            </>
          )}
          {data.next_cursor && (
            <button className="button" disabled={busy} onClick={() => void load(data)}>
              {busy ? '加载中…' : '加载更多'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
