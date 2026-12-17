import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { loginPath } from '../../shared/navigation'
import { event, query } from '../../shared/api'
import { useEntries, useResource, useSession } from '../../shared/hooks'
import {
  categoryIcons,
  categoryOrder,
  feeNames,
  type Category,
  type Entry,
  type Me,
} from '../../shared/model'
import { isDate, shanghaiDay, timeOptions } from '../following/filters'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Icon } from '../../shared/ui/Icon'
import { BrandMark } from '../../shared/ui/BrandMark'
import { Modal } from '../../shared/ui/Modal'
import { LocationChoice } from '../../shared/ui/SchoolFields'
import { Segments } from '../../shared/ui/Segments'
import { FeedbackEntry } from '../feedback/FeedbackEntry'
import { DiscoverFeed } from './DiscoverFeed'
import { VerificationHelp } from './SearchResume'
import { locateCity } from './location'

const filters = [
  'time',
  'location_type',
  'join_mode',
  'include_full',
  'evening',
  'fee_type',
  'hide_conflicts',
  'sort',
]
const FindCards = lazy(() => import('../cards/FindCards'))
const Subscribe = lazy(() => import('../following/Subscribe'))
const moreLabels: Record<string, string> = {
  ONLINE: '线上',
  OFFLINE: '线下',
  DIRECT: '直接加入',
  APPLICATION: '申请审核',
  true: '含已招满',
}

export default function Discover({
  me,
  categories,
  active,
  savedSearch,
}: {
  me?: Me
  categories: ReturnType<typeof useResource<Category[]>>
  active: boolean
  savedSearch: string
}) {
  const [current, setSearch] = useSearchParams()
  const [entry, setEntry] = useState<'EMPTY' | 'RESULTS'>()
  const navigate = useNavigate()
  const params = active ? current : new URLSearchParams(savedSearch)
  const [panel, setPanel] = useState<'location' | 'filter' | 'verify'>()
  const [tags, setTags] = useState<string[]>([])
  const [timeChoice, setTimeChoice] = useState('')
  const [evening, setEvening] = useState(false)
  const [locatedCity, setLocatedCity] = useState<Entry | null>()
  const identity = me?.verification.verified ? me.verification.identity : undefined
  const requestedScope = params.get('scope')
  const requestedSchool = params.get('school_id')
  const campusId = identity ? params.get('campus_id') || undefined : undefined
  const selectedCityId = params.get('city_id') || undefined
  const category = params.get('category') || ''
  const cards = params.get('view') === 'cards'
  const keyword = params.get('q') || ''
  const activeTag = params.get('tag') || ''
  const signedIn = Boolean(useSession())
  const school = useEntries(
    identity && (panel === 'location' || requestedScope === 'school') ? '/schools' : null,
  )
  const campus = useResource<Entry[]>(identity ? '/schools/' + identity.school_id + '/campuses' : null)
  const cities = useEntries(
    panel === 'location' || selectedCityId || requestedScope === 'city' ? '/cities' : null,
  )
  const campusInfo = campus.data?.find((item) => item.id === campusId)
  const schoolInfo = school.data?.find((item) => item.id === identity?.school_id)
  const cityId = selectedCityId || locatedCity?.id || identity?.city_id
  const cityInfo = locatedCity?.id === cityId ? locatedCity : cities.data?.find((item) => item.id === cityId)
  const defaultScope = selectedCityId && !requestedScope ? 'city' : 'all'
  const scope =
    requestedScope === 'school' && identity
      ? 'school'
      : requestedScope === 'city' && cityId
        ? 'city'
        : defaultScope
  const autoLocate = !cards && !requestedScope && !selectedCityId
  const preferredCity = autoLocate ? locatedCity : null
  const locationLabel =
    scope === 'school'
      ? campusInfo?.name || schoolInfo?.name || '本校'
      : scope === 'city'
        ? cityInfo?.name || '本市'
        : preferredCity
          ? preferredCity.name + '优先'
          : '全部地区'
  const activeFilters = filters.filter((key) => params.has(key))
  const filtered = Boolean(category || keyword || activeTag || activeFilters.length)
  const showAll = () => update({ scope: 'all', campus_id: '', school_id: '', city_id: '' })
  const choices = categoryOrder.flatMap((code) =>
    (categories.data || []).filter((item) => item.code === code && item.enabled),
  )
  const feedScope = query('/recruitments', {
    scope,
    school_id: scope === 'school' ? identity?.school_id : undefined,
    campus_id: scope === 'school' ? campusInfo?.id : undefined,
    city_id: scope === 'city' ? cityId : undefined,
    preferred_city_id: preferredCity?.id,
    q: keyword,
    ...Object.fromEntries(filters.map((key) => [key, params.get(key) || undefined])),
  })
  const feedPath = category ? feedScope + '&category=' + encodeURIComponent(category) : feedScope
  const scopeUnavailable =
    (requestedScope === 'school' &&
      (!identity ||
        (!!requestedSchool && requestedSchool !== identity.school_id) ||
        (!!campusId && !campusInfo))) ||
    (requestedScope === 'city' && (!cityId || (!!cities.data && !cityInfo)))
  const timeValue = params.get('time') || ''
  const expired = isDate(timeValue) && timeValue < shanghaiDay()
  const badCategory = !!category && !!categories.data && !choices.some((c) => c.code === category)
  useEffect(() => {
    if (active) event('discovery_view')
  }, [active])
  useEffect(() => {
    if (!active || !autoLocate || filtered || locatedCity !== undefined) return
    let subscribed = true
    void locateCity().then((city) => {
      if (subscribed && !window.scrollY) setLocatedCity(city ?? null)
    })
    return () => {
      subscribed = false
    }
  }, [active, autoLocate, filtered, locatedCity])

  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearch(next, { replace: true })
  }

  return (
    <div hidden={!active} className="discover-page">
      <div className="discover-top discover-controls">
        <header className="heading discover-header">
          <h1>
            <span className="mobile-brand">
              <BrandMark />
            </span>
            <span className="desktop-title">发现组队</span>
          </h1>
          <div className="inline discover-actions">
            {active && <FeedbackEntry compact />}
            <Link
              className="button primary discover-publish"
              to="/publish"
              state={{ from: '/' + (params.size ? '?' + params.toString() : '') }}
            >
              <Icon name="plus" size={18} />
              发布
            </Link>
          </div>
        </header>
        {!cards && (
          <div className="discover-query">
            <button
              className="link-button school-picker"
              onClick={() => setPanel('location')}
              aria-haspopup="dialog"
            >
              <Icon name="pin" size={17} />
              <span>{locationLabel}</span>
              <Icon name="down" size={14} />
            </button>
            <form
              className="search-box"
              role="search"
              onSubmit={(e) => {
                e.preventDefault()
                update({ q: String(new FormData(e.currentTarget).get('q') || '').trim() })
              }}
            >
              <Icon name="search" size={19} />
              <input
                key={keyword}
                name="q"
                type="search"
                aria-label="搜索活动、角色或技能"
                placeholder="搜索活动、角色或技能"
                enterKeyHint="search"
                defaultValue={keyword}
                maxLength={50}
              />
              {keyword && (
                <button className="link-button" type="button" onClick={() => update({ q: '' })}>
                  清除
                </button>
              )}
              <button className="button discover-search-submit" type="submit">
                搜索
              </button>
            </form>
          </div>
        )}
        <Segments
          className="discover-modes"
          label="发现方式"
          value={cards ? 'cards' : ''}
          options={[
            ['', '找队伍'],
            ['cards', '找搭子'],
          ]}
          onChange={(view) => update({ view })}
        />
        {!cards && (
          <Segments
            className="categories"
            options={[
              ['', '全部'],
              ...choices.map((item): [string, React.ReactNode] => [
                item.code,
                <>
                  <Icon name={categoryIcons[item.code]} size={17} />
                  {item.name}
                </>,
              ]),
            ]}
            value={category}
            onChange={(value) => update({ category: value })}
            label="招募分类"
          />
        )}
        <Failure error={categories.error} retry={categories.reload} />
      </div>
      {cards ? (
        active && (
          <Suspense fallback={<main className="page">正在加载名片…</main>}>
            <FindCards me={me} params={params} update={update} />
          </Suspense>
        )
      ) : (
        <main className="page tab-page">
          <div className="browse-filters">
            <div className="quick-filters" role="group" aria-label="标签筛选">
              <button type="button" aria-pressed={!activeTag} onClick={() => update({ tag: '' })}>
                全部
              </button>
              {tags.map((tag) => (
                <button
                  key={'tag:' + tag}
                  type="button"
                  aria-pressed={activeTag === tag}
                  onClick={() => update({ tag: activeTag === tag ? '' : tag })}
                >
                  {tag}
                </button>
              ))}
              {activeFilters.map((key) => {
                const value = params.get(key) || ''
                const label =
                  key === 'evening'
                    ? '晚上'
                    : key === 'hide_conflicts'
                      ? '隐藏冲突'
                      : key === 'sort'
                        ? '最近开始'
                        : key === 'fee_type'
                          ? feeNames[value]
                          : key === 'time'
                            ? timeOptions[value] || value
                            : moreLabels[value]
                return (
                  label && (
                    <button
                      key={key}
                      type="button"
                      aria-label={'取消' + label}
                      aria-pressed="true"
                      onClick={() => update({ [key]: '' })}
                    >
                      {label}
                      <Icon name="close" size={14} />
                    </button>
                  )
                )
              })}
            </div>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setTimeChoice(isDate(timeValue) ? 'date' : timeValue)
                setEvening(timeValue !== 'undated' && params.get('evening') === 'true')
                setPanel('filter')
              }}
              aria-haspopup="dialog"
            >
              <Icon name="filter" size={17} />
              筛选{activeFilters.length > 0 && ' (' + activeFilters.length + ')'}
            </button>
          </div>
          {expired || badCategory || (params.has('hide_conflicts') && !signedIn) ? (
            <div className="banner stack">
              <p>
                {expired
                  ? '指定日期已过，请重新选择日期。'
                  : badCategory
                    ? '当前分类已不可用。'
                    : '登录后可以隐藏与自己日程冲突的场次。'}
              </p>
              <button
                className="link-button"
                onClick={() =>
                  update({ [expired ? 'time' : badCategory ? 'category' : 'hide_conflicts']: '' })
                }
              >
                移除这项条件
              </button>
            </div>
          ) : scopeUnavailable ? (
            <div className="banner stack">
              <p>
                {signedIn && (!me || campus.loading)
                  ? '正在核对校园范围…'
                  : '当前地区条件不可用，请核对校园认证或重新选择地区。'}
              </p>
              <button className="link-button" onClick={() => setPanel('location')}>
                重新选择地区
              </button>
            </div>
          ) : (
            <DiscoverFeed
              explain={() => setPanel('verify')}
              key={
                feedPath + ':' + signedIn + ':' + (me?.account.id || '') + ':' + (identity?.school_id || '')
              }
              me={me}
              path={feedPath}
              onSubscribe={(from) => {
                setEntry(from)
                if (signedIn) {
                  update({ subscribe: '1' })
                  return
                }
                const next = new URLSearchParams(params)
                next.set('subscribe', '1')
                navigate(loginPath('/?' + next))
              }}
              active={active}
              scope={scope}
              filtered={filtered}
              keyword={keyword}
              tag={activeTag}
              onTags={setTags}
              showAll={showAll}
              clear={() =>
                update({
                  q: '',
                  category: '',
                  tag: '',
                  ...Object.fromEntries(filters.map((key) => [key, ''])),
                })
              }
            />
          )}
          {active && signedIn && me && !scopeUnavailable && params.get('subscribe') === '1' && (
            <Suspense fallback={null}>
              <Subscribe path={feedPath} entry={entry} me={me} onClose={() => update({ subscribe: '' })} />
            </Suspense>
          )}
        </main>
      )}
      {active && panel === 'verify' && (
        <VerificationHelp signedIn={signedIn} path={feedPath} close={() => setPanel(undefined)} />
      )}
      {active && panel === 'location' && (
        <Modal title="选择浏览地区" onClose={() => setPanel(undefined)}>
          <LocationChoice
            cities={cities}
            campuses={campus}
            schoolName={identity ? schoolInfo?.name || '本校' : undefined}
            scope={scope}
            campusId={campusId}
            cityId={cityId}
            onPick={(nextScope, id) => {
              update({
                scope: nextScope,
                school_id: '',
                campus_id: nextScope === 'school' ? id : '',
                city_id: nextScope === 'city' ? id : '',
              })
              setPanel(undefined)
            }}
          />
        </Modal>
      )}
      {active && panel === 'filter' && (
        <Modal
          title="筛选招募"
          className="discover-filter-sheet"
          onClose={() => setPanel(undefined)}
          onBackdropClick={() => {
            if (window.matchMedia('(width < 720px)').matches) setPanel(undefined)
          }}
        >
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              if (data.get('time') === 'date') data.set('time', String(data.get('date')))
              update(Object.fromEntries(filters.map((key) => [key, String(data.get(key) || '')])))
              setPanel(undefined)
            }}
          >
            <Field label="活动时间">
              <select
                name="time"
                value={timeChoice}
                onChange={(e) => {
                  setTimeChoice(e.target.value)
                  if (e.target.value === 'undated') setEvening(false)
                }}
              >
                <option value="">不限</option>
                {Object.entries(timeOptions).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
                <option value="date">指定日期</option>
              </select>
            </Field>
            {timeChoice === 'date' && (
              <Field label="指定日期">
                <input
                  type="date"
                  name="date"
                  required
                  min={shanghaiDay()}
                  defaultValue={isDate(timeValue) ? timeValue : shanghaiDay()}
                />
              </Field>
            )}
            <label className="check-label">
              <input
                type="checkbox"
                name="evening"
                value="true"
                disabled={timeChoice === 'undated'}
                checked={evening}
                onChange={(e) => setEvening(e.target.checked)}
              />
              晚上 18:00 起
            </label>
            <Field label="活动费用">
              <select name="fee_type" defaultValue={params.get('fee_type') || ''}>
                <option value="">不限</option>
                {Object.entries(feeNames).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="排序">
              <select name="sort" defaultValue={params.get('sort') || ''}>
                <option value="">相关性优先</option>
                <option value="start">最近开始</option>
              </select>
            </Field>
            {signedIn && (
              <label className="check-label">
                <input
                  type="checkbox"
                  name="hide_conflicts"
                  value="true"
                  defaultChecked={params.has('hide_conflicts')}
                />
                隐藏与我冲突的场次
              </label>
            )}
            <Field label="活动地点">
              <select name="location_type" defaultValue={params.get('location_type') || ''}>
                <option value="">不限</option>
                <option value="ONLINE">线上</option>
                <option value="OFFLINE">线下</option>
              </select>
            </Field>
            <Field label="加入方式">
              <select name="join_mode" defaultValue={params.get('join_mode') || ''}>
                <option value="">不限</option>
                <option value="APPLICATION">申请审核</option>
                <option value="DIRECT">直接加入</option>
              </select>
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                name="include_full"
                value="true"
                defaultChecked={params.get('include_full') === 'true'}
              />
              包含已招满的队伍
            </label>
            <div className="dialog-actions">
              <button
                className="button"
                type="button"
                onClick={() => {
                  update(Object.fromEntries(filters.map((key) => [key, ''])))
                  setPanel(undefined)
                }}
              >
                重置
              </button>
              <button className="button primary">应用筛选</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
