import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { loginPath } from '../../shared/navigation'
import { event, query } from '../../shared/api'
import { useEntries, useResource, useSession } from '../../shared/hooks'
import { categoryOrder, type Category, type Entry, type Me } from '../../shared/model'
import { isDate, shanghaiDay } from '../following/filters'
import { Failure } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { BrandMark } from '../../shared/ui/BrandMark'
import { Modal } from '../../shared/ui/Modal'
import { LocationChoice } from '../../shared/ui/SchoolFields'
import { DiscoverBar } from './DiscoverBar'
import { filterKeys } from './filterOptions'
import { FeedbackEntry } from '../feedback/FeedbackEntry'
import { DiscoverFeed } from './DiscoverFeed'
import { VerificationHelp } from './SearchResume'
import { locateCity } from './location'

const Subscribe = lazy(() => import('../following/Subscribe'))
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
  const [panel, setPanel] = useState<'location' | 'verify'>()
  const [tags, setTags] = useState<string[]>([])
  const [locatedCity, setLocatedCity] = useState<Entry | null>()
  const identity = me?.verification.verified ? me.verification.identity : undefined
  const requestedScope = params.get('scope')
  const requestedSchool = params.get('school_id')
  const campusId = identity ? params.get('campus_id') || undefined : undefined
  const selectedCityId = params.get('city_id') || undefined
  const category = params.get('category') || ''
  const seeking = category === 'COMPETITION' && params.get('seeking') === 'true'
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
  const autoLocate = !requestedScope && !selectedCityId
  const preferredCity = autoLocate ? locatedCity : null
  const locationLabel =
    scope === 'school'
      ? campusInfo?.name || schoolInfo?.name || '本校'
      : scope === 'city'
        ? cityInfo?.name || '本市'
        : preferredCity
          ? preferredCity.name + '优先'
          : '全部地区'
  const activeFilters = seeking ? [] : filterKeys.filter((key) => params.has(key))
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
    seeking: seeking ? 'true' : undefined,
    q: keyword,
    ...Object.fromEntries(activeFilters.map((key) => [key, params.get(key) || undefined])),
  })
  const feedPath = category ? feedScope + '&category=' + encodeURIComponent(category) : feedScope
  const scopeUnavailable =
    (requestedScope === 'school' &&
      (!identity ||
        (!!requestedSchool && requestedSchool !== identity.school_id) ||
        (!!campusId && !campusInfo))) ||
    (requestedScope === 'city' && (!cityId || (!!cities.data && !cityInfo)))
  const timeValue = seeking ? '' : params.get('time') || ''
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
              to={seeking ? '/publish?category=COMPETITION&seeking=true' : '/publish'}
              state={{ from: '/' + (params.size ? '?' + params.toString() : '') }}
            >
              <Icon name="plus" size={18} />
              发布
            </Link>
          </div>
        </header>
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
        {active && (
          <DiscoverBar
            categories={choices}
            params={params}
            signedIn={signedIn}
            seeking={seeking}
            tags={tags}
            update={update}
          />
        )}
        <Failure error={categories.error} retry={categories.reload} />
      </div>
      <main className="page tab-page">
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
              onClick={() => update({ [expired ? 'time' : badCategory ? 'category' : 'hide_conflicts']: '' })}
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
            key={feedPath + ':' + signedIn + ':' + (me?.account.id || '') + ':' + (identity?.school_id || '')}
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
                seeking: '',
                tag: '',
                ...Object.fromEntries(filterKeys.map((key) => [key, ''])),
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
    </div>
  )
}
