import { Link } from 'react-router'
import { useCampusLabel, useResource, useSession } from '../../shared/hooks'
import { statusNames, type Application, type Draft, type Me } from '../../shared/model'
import { loginPath } from '../../shared/navigation'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { Header, Section } from '../../shared/ui/Layout'
import { Avatar } from '../../shared/ui/Media'
import { MenuRow } from '../../shared/ui/MenuRow'
import { When } from '../../shared/ui/When'

export function MyHome({ me, error, reload }: { me?: Me; error?: Error; reload: () => void }) {
  const session = useSession()
  const school = useCampusLabel(me)
  const drafts = useResource<Draft[]>(session ? '/me/drafts' : null)
  const applications = useResource<Application[]>(session ? '/me/applications?status=PENDING&limit=50' : null)
  const status = me?.verification.status
  const badge = status === 'PENDING' ? '审核中' : statusNames[status || 'UNVERIFIED'] || '校园认证'
  const entries = [
    ['owned', '我发起的', me?.owned_count],
    ['joined', '我参与的', me?.joined_count],
    ['applications', '我的申请', applications.data?.length === 50 ? '50+' : applications.data?.length],
    ['drafts', '草稿箱', drafts.data?.length],
  ]
  return (
    <>
      <Header
        title="我的"
        right={
          session && (
            <Link className="icon-button" aria-label="账号与隐私" to="/me/settings">
              <Icon name="settings" />
            </Link>
          )
        }
      />
      <main className="page tab-page stack">
        {!session ? (
          <Empty
            title="我的组队空间"
            icon="user"
            text="登录后管理招募、加入申请与草稿。"
            action={
              <Link className="button primary" to={loginPath('/me')}>
                登录 / 注册
              </Link>
            }
          />
        ) : (
          <>
            <Failure
              error={error || drafts.error || applications.error}
              retry={() => {
                reload()
                drafts.reload()
                applications.reload()
              }}
            />
            {!me && !error && <Skeleton count={2} />}
            {me && (
              <>
                <Link className="panel profile-head" to="/me/profile">
                  <Avatar person={me.account} className="large" />
                  <div>
                    <h2>{me.account.nickname}</h2>
                    <span
                      className={
                        'badge ' + (me.verification.verified ? 'green' : status === 'PENDING' ? 'orange' : '')
                      }
                    >
                      {badge}
                    </span>
                    {school && <small>{school}</small>}
                    {!!me.account.skills?.length && (
                      <span className="profile-skills">{me.account.skills.slice(0, 3).join(' · ')}</span>
                    )}
                    {me.verification.verified && (
                      <small>
                        有效期至 <When date={me.verification.identity?.valid_until} full />
                      </small>
                    )}
                  </div>
                  <Icon name="chevron" size={17} />
                </Link>
                <div className="panel stat-grid">
                  {entries.map(([key, label, count]) => (
                    <Link key={key} to={'/me/' + key}>
                      <strong>{count ?? '—'}</strong>
                      <small>{label}</small>
                    </Link>
                  ))}
                </div>
                {me.pending_applications + me.pending_transfers + me.pending_invitations + me.pending_waitlist > 0 && (
                  <Link className="banner spread" to="/messages?filter=pending">
                    <span className="inline">
                      <Icon name="user" size={18} />
                      {[
                        me.pending_applications ? me.pending_applications + ' 条加入申请待处理' : '',
                        me.pending_transfers ? me.pending_transfers + ' 条转让待处理' : '',
                        me.pending_invitations ? me.pending_invitations + ' 条邀请待处理' : '',
                        me.pending_waitlist ? me.pending_waitlist + ' 条候补待处理' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <Icon name="chevron" size={16} />
                  </Link>
                )}
              </>
            )}
            <h2 className="group-label">管理与设置</h2>
            <Section className="menu-panel">
              <MenuRow
                icon="shield"
                label="校园认证"
                hint={me?.verification.verified ? '已通过' : badge}
                to="/me/verification"
              />
              <MenuRow icon="edit" label="个人资料" hint="昵称、兴趣与技能" to="/me/profile" />
              <MenuRow icon="calendar" label="我的日程" hint="按场次确认、请假和导出" to="/me/calendar" />
              <MenuRow icon="users" label="组队名片" hint="主动开启后，队长可邀请你" to="/me/card" />
              <MenuRow icon="flag" label="组队邀请" hint="收到和发出的邀请" to="/me/invitations" />
              <MenuRow icon="star" label="我的收藏" hint="关注队伍与开放名额" to="/me/favorites" />
              <MenuRow icon="bell" label="我的订阅" hint="发现符合条件的新招募" to="/me/subscriptions" />
              <MenuRow icon="clipboard" label="招募模板" hint="管理常用招募内容" to="/me/templates" />
              <MenuRow
                icon="lock"
                label="账号与隐私"
                hint="用户名、邮箱、手机号、注销"
                to="/me/settings"
              />
            </Section>
          </>
        )}
        <Section className="menu-panel">
          <MenuRow icon="help" label="帮助与反馈" to="/me/help" />
          {session && <MenuRow icon="flag" label="我的举报" to="/me/reports" />}
        </Section>
      </main>
    </>
  )
}
