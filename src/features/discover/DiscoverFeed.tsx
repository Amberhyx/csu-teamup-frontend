import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { student, event } from '../../shared/api'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { TeamCard } from '../recruitment/TeamCard'
import { CampusScene } from './CampusScene'
import { readFeed, type Feed, type Results } from './feed'

type FeedProps = {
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
  const visible = data ? (tag ? data.items.filter((item) => (item.tags || []).includes(tag)) : data.items) : undefined
  const entry = visible?.length ? 'RESULTS' : 'EMPTY'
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
        : '暂时没有公开招募'

  return (
    <div className="discover-feed">
      <div className="feed-heading spread">
        <h2>{scoped ? (scope === 'school' ? '本校招募' : '同城招募') : '最新招募'}</h2>
        {!!visible?.length && subscribe}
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
      {data && !visible?.length && !error && !busy && !data.next_cursor && (
        <div className="feed-empty" role="status">
          <CampusScene />
          <h2>{emptyTitle}</h2>
          {subscribe}
          <p>
            {filtered
              ? '换个关键词，或试试更宽松的条件。'
              : scoped
                ? '扩大浏览范围，看看其他地方的队伍。'
                : '从一次约球、一次自习，或一场比赛开始。'}
          </p>
          {filtered ? (
            <button className="button" onClick={clear}>
              清除筛选
            </button>
          ) : scoped ? (
            <button className="button" onClick={showAll}>
              查看全部地区
            </button>
          ) : (
            <Link className="button primary" to="/publish">
              <Icon name="plus" size={17} />
              发起招募
            </Link>
          )}
        </div>
      )}
      {data && (
        <div className="stack discover-feed-results" aria-busy={busy}>
          {visible?.map((team) => (
            <TeamCard key={team.id} team={team} />
          ))}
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
