import { useContext } from 'react'
import { Link } from 'react-router'
import { query, student } from '../../shared/api'
import { Categories } from '../../shared/categories'
import { loginPath } from '../../shared/navigation'
import { useResource, useSession } from '../../shared/hooks'
import { type Me } from '../../shared/model'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Pager } from '../../shared/ui/Pager'
import { CardPreview, type PublicCard } from './CardPreview'

const keys = ['q', 'category', 'skill', 'role', 'college', 'grade', 'hours']
export default function FindCards({
  me,
  params,
  update,
}: {
  me?: Me
  params: URLSearchParams
  update: (values: Record<string, string>) => void
}) {
  const categories = useContext(Categories)
  const signedIn = useSession()
  const values = Object.fromEntries(keys.map((k) => [k, params.get('card_' + k) || '']))
  const offset = Number(params.get('card_offset')) || 0
  const path = query('/team-cards', { ...values, offset })
  const rows = useResource<PublicCard[]>(me?.verification.verified ? path : null, student, 30000)
  function apply(form?: FormData) {
    update({
      ...Object.fromEntries(keys.map((k) => ['card_' + k, String(form?.get(k) || '').trim()])),
      card_offset: '',
    })
  }
  const field = (name: string, label: string) => (
    <Field label={label}>
      <input name={name} defaultValue={values[name]} maxLength={60} />
    </Field>
  )
  return (
    <main className="page tab-page stack">
      <div className="spread">
        <p className="muted">只展示同学主动开启的名片</p>
        <Link to="/me/card" className="link-button accent">
          我的名片
        </Link>
      </div>
      {!me?.verification.verified ? (
        <Empty
          title="校园认证后可找队友"
          text="可以先准备你的组队名片。"
          action={
            <Link to={signedIn ? '/me/verification' : loginPath('/?' + params)} className="button primary">
              {signedIn ? '去认证' : '登录后认证'}
            </Link>
          }
        />
      ) : (
        <>
          <form
            className="panel stack"
            key={path}
            onSubmit={(e) => {
              e.preventDefault()
              apply(new FormData(e.currentTarget))
            }}
          >
            <div className="card-filters">
              {field('q', '搜索队友或项目')}
              <Field label="意向分类">
                <select name="category" defaultValue={values.category}>
                  <option value="">全部分类</option>
                  {categories
                    .filter((c) => c.enabled)
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </Field>
              {field('skill', '技能')}
              {field('role', '角色')}
              {field('college', '学院')}
              {field('grade', '年级')}
              <Field label="每周至少投入（小时）">
                <input name="hours" type="number" min={1} max={168} defaultValue={values.hours} />
              </Field>
            </div>
            <div className="inline">
              <button className="button primary">筛选队友</button>
              <button type="reset" className="link-button" onClick={() => apply()}>
                清空条件
              </button>
            </div>
          </form>
          <Failure error={rows.error} retry={rows.reload} />
          {rows.loading && <Skeleton />}
          {rows.data?.length === 0 && (
            <Empty title="没有符合条件的队友" text="试试减少筛选条件，或稍后再来。" />
          )}
          <div className="card-list">
            {rows.data?.map((card) => (
              <Link
                className="panel stack"
                key={card.user_id}
                to={'/team-cards/' + card.user_id}
                state={{ from: '/?' + params }}
              >
                <CardPreview card={card} compact />
                <span className="link-button accent">查看名片</span>
              </Link>
            ))}
          </div>
          <Pager
            offset={offset}
            count={rows.data?.length || 0}
            setOffset={(next) => update({ card_offset: String(next) })}
          />
        </>
      )}
    </main>
  )
}
