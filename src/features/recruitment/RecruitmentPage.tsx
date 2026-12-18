import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { ApiError, event, query, student } from '../../shared/api'
import { SharePanel } from './SharePanel'
import { ContinueAfterVerification, UnavailableTeam } from './Resume'
import { useAction, useCommand, useResource, useSession } from '../../shared/hooks'
import { slotLabel, statusNames, type Application, type Me, type Recruitment } from '../../shared/model'
import { Conflicts } from '../calendar/Conflicts'
import { loginPath } from '../../shared/navigation'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Icon } from '../../shared/ui/Icon'
import { Header, Section } from '../../shared/ui/Layout'
import { Avatar, SecureImage } from '../../shared/ui/Media'
import { Modal } from '../../shared/ui/Modal'
import { ProfileDetails } from '../../shared/ui/ProfileDetails'
import { ReasonModal } from '../../shared/ui/ReasonModal'
import { startConversation } from '../chat/conversations'
import { ContactsPanel, type ContactPhase } from './ContactsPanel'
import { Manage } from './Manage'
import { TeamFacts } from './TeamFacts'
import { JoinRoles, RoleSummary } from './RoleChoices'
import { RespondRole } from './RoleOffers'
import { WaitButton } from '../waitlist/WaitButton'
import { FavoriteButton } from '../following/FavoriteButton'

export default function RecruitmentPage({
  reloadMe,
  discovery,
  me,
}: {
  reloadMe: () => void
  discovery: string
  me?: Me
}) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const route = useLocation()
  const session = useSession()
  const resource = useResource<Recruitment>('/recruitments/' + id, student, 30000)
  const unavailable = resource.error instanceof ApiError && [403, 404].includes(resource.error.status)
  const visibleId = resource.data?.id
  useEffect(() => {
    if (visibleId) event('recruitment_view', visibleId)
  }, [visibleId])
  return (
    <>
      <Header title="招募详情" back={discovery} />
      <main className="page stack recruitment-page">
        {resource.loading && <Skeleton />}
        {unavailable && id ? (
          <UnavailableTeam id={id} me={me} guest={!session} />
        ) : (
          <Failure error={resource.error} retry={resource.reload} />
        )}
        {resource.data && !resource.error && (
          <TeamView
            key={resource.data.id}
            source={resource}
            team={resource.data}
            me={me}
            changed={() => {
              resource.reload()
              reloadMe()
            }}
            startContacts={params.get('show') === 'contacts'}
            success={route.state?.success}
          />
        )}
        {!unavailable && !resource.loading && !resource.data && (
          <Link className="button" to={discovery}>
            返回发现
          </Link>
        )}
      </main>
    </>
  )
}

function TeamView({
  source,
  team,
  me,
  startContacts,
  changed,
  success,
}: {
  team: Recruitment
  source: ReturnType<typeof useResource<Recruitment>>
  me?: Me
  startContacts: boolean
  changed: () => void
  success?: string
}) {
  const session = useSession()
  const here = useLocation()
  const navigate = useNavigate()
  const teamPath = '/recruitments/' + team.id
  const cap = team.capabilities
  const [dialog, setDialog] = useState<'join' | 'leave' | 'share' | 'manage'>()
  const [contactPhase, setContactPhase] = useState<ContactPhase>(startContacts ? 'open' : 'closed')
  const [result, setResult] = useState(success || '')
  const action = useAction()
  const chat = useAction()
  const command = useCommand()
  const active = team.activity_status === 'ACTIVE'
  const member = cap.reason === 'already_member' || cap.can_manage || cap.can_leave
  const pending = cap.reason === 'PENDING'

  return (
    <>
      {result && (
        <p className="banner" role="status">
          {result}
          {result === '招募已发布' && active && (
            <button className="link-button accent" onClick={() => setDialog('share')}>
              分享招募
            </button>
          )}
        </p>
      )}
      <div className="recruitment-layout stack">
        <Section title={team.title} className="team-summary">
          <span className={'badge ' + (team.status === 'OPEN' ? 'green' : '')}>
            {team.status === 'OPEN'
              ? '招募中 · 缺 ' + team.remaining_count + ' 人'
              : statusNames[team.status] || team.status}
          </span>
          {active ? (
            <>
              <TeamFacts team={team} confirmed={team.confirmed_count} showIcons />
              <RoleSummary team={team} skills />
              {team.role_offer && (
                <RespondRole
                  source={source}
                  key={team.role_offer.id}
                  team={team}
                  offer={team.role_offer}
                  reload={changed}
                />
              )}
              {team.time_type === 'WEEKLY' && (
                <details>
                  <summary>查看后续 {team.sessions?.length || 0} 场 · 北京时间</summary>
                  {team.sessions?.map((slot) => (
                    <p key={slot.start_at}>
                      {slotLabel(slot, true)}
                      {slot.location && ' · ' + slot.location}
                    </p>
                  ))}
                </details>
              )}
              {member && (
                <Link
                  className="button"
                  to={
                    team.contact_mode === 'IN_APP' && team.sessions?.[0]?.id
                      ? '/me/calendar?focus=' + team.sessions[0].id
                      : '/me/calendar?team_id=' + team.id
                  }
                >
                  <Icon name="calendar" size={17} />
                  {team.contact_mode === 'IN_APP' && team.sessions?.length ? '查看下次安排' : '队伍日程'}
                </Link>
              )}
              {team.reserved_count > 0 && (
                <p className="muted">
                  {team.reserved_count} 席待候补确认，剩余可加入 {team.remaining_count} 席。
                </p>
              )}
            </>
          ) : (
            <>
              <p>{team.activity_reason || '本次活动已结束，历史记录仅保留活动摘要。'}</p>
              <Link className="button" to={query('/', { category: team.category })}>
                查看同类招募
              </Link>
            </>
          )}
          {active && Boolean(team.asset_ids?.length) && (
            <div className="photo-grid">
              {team.asset_ids.map((id, index) => (
                <SecureImage
                  key={id}
                  previewable
                  path={'/assets/' + id + '/content'}
                  alt={'活动图片 ' + (index + 1)}
                  className="asset-photo"
                />
              ))}
            </div>
          )}
        </Section>
        <div className="stack recruitment-sidebar">
          <Section title="发起人">
            <div className="spread">
              <div className="inline wrap">
                <Avatar person={team.owner} context={team.id} />
                {team.owner.nickname}
                {team.owner.verified && <span className="badge green">已认证</span>}
              </div>
              {!!team.owner.id && active && (
                <Link
                  className="link-button accent"
                  to={query('/users/' + team.owner.id, { context: team.id })}
                >
                  查看资料
                </Link>
              )}
            </div>
            {active && <small>{[team.school_name, team.campus_name].filter(Boolean).join(' · ')}</small>}
            {active && <ProfileDetails person={team.owner} compact />}
          </Section>
          {active && (
            <Section title="队伍操作" className="team-controls">
              <Failure error={chat.error} />
              <div className="join-actions">
                {session && me?.account.id && team.owner.id !== me.account.id && (
                  <button
                    className="button"
                    type="button"
                    aria-busy={chat.busy}
                    disabled={chat.busy}
                    onClick={() =>
                      void chat.run(async () => {
                        const conversation = await startConversation(team.id)
                        if (!conversation.can_send) throw new Error('暂时无法私聊，可查看队伍日程和通知。')
                        navigate('/messages/' + conversation.id)
                      })
                    }
                  >
                    <Icon name="message" size={17} />
                    {chat.busy ? '正在打开私聊…' : member && team.contact_mode === 'IN_APP' ? '联系队长' : '私聊发起人'}
                  </button>
                )}
                {cap.can_manage && (
                  <button className="button primary" onClick={() => setDialog('manage')}>
                    管理招募
                  </button>
                )}
                {(team.status === 'OPEN' || team.status === 'FULL') && !session && (
                  <Link className="button primary" to={loginPath(here.pathname + here.search)}>
                    {team.status === 'FULL' ? '登录后候补' : '登录后加入'}
                  </Link>
                )}
                {active && session && me && cap.reason === 'campus_verification_required' && (
                  <ContinueAfterVerification id={team.id} me={me} />
                )}
                {(cap.can_apply || cap.can_join) && (
                  <button className="button primary" disabled={chat.busy} onClick={() => setDialog('join')}>
                    {cap.can_join ? '直接加入' : '申请加入'}
                  </button>
                )}
                {cap.can_manage && active && team.recruit_status !== 'CLOSED' && (
                  <Link className="button" to={teamPath + '/waitlist'}>
                    管理候补
                  </Link>
                )}
                {cap.invitation_id && (
                  <Link className="button primary" to={'/me/invitations?focus=' + cap.invitation_id}>
                    处理已有邀请
                  </Link>
                )}
                {cap.can_wait && <WaitButton team={team} convert={cap.convert_id} reload={changed} />}
                {cap.wait_id && (
                  <Link className="button primary" to={'/me/applications?tab=waitlist&focus=' + cap.wait_id}>
                    查看我的候补
                  </Link>
                )}
                {pending && (
                  <Link
                    className="button recruitment-action-wide"
                    to={
                      team.role_offer?.status === 'PENDING'
                        ? '/me/applications?focus=' + team.role_offer.application_id
                        : '/me/applications?filter=PENDING'
                    }
                  >
                    {team.role_offer?.status === 'PENDING' ? '查看调剂与原申请' : '申请待审核 · 查看或撤回'}
                  </Link>
                )}
              </div>
              <div className="recruitment-action-grid">
                {cap.reason === 'REJECTED' && (
                  <span className="badge recruitment-action-wide">申请未通过</span>
                )}
                {cap.can_view_contacts && (
                  <ContactsPanel
                    team={team}
                    changed={changed}
                    phase={contactPhase}
                    setPhase={setContactPhase}
                  />
                )}
                {member && (
                  <Link className="button" to={teamPath + '/members'}>
                    成员名单
                  </Link>
                )}
                {cap.can_leave && (
                  <button className="button danger" onClick={() => setDialog('leave')}>
                    退出队伍
                  </button>
                )}
              </div>
              <div className="recruitment-action-tools">
                <FavoriteButton key={team.id} team={team} changed={changed} />
                <button type="button" className="link-button" disabled={chat.busy} onClick={() => setDialog('share')}>
                  <Icon name="share" size={17} />
                  分享
                </button>
                {session && (
                  <Link
                    className="link-button"
                    to={query('/reports/new', { object_type: 'RECRUITMENT', object_id: team.id })}
                  >
                    <Icon name="flag" size={17} />
                    举报招募
                  </Link>
                )}
              </div>
            </Section>
          )}
        </div>
      </div>
      {dialog === 'join' && (
        <Modal
          title={cap.can_join ? '确认加入队伍' : '申请加入队伍'}
          closeDisabled={action.busy}
          onClose={() => {
            action.clear()
            setDialog(undefined)
          }}
        >
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              const message = String(fields.get('message') || '').trim()
              const intended_role = String(fields.get('intended_role') || '').trim()
              void action.run(async () => {
                if (!cap.can_join && !message) throw new Error('请填写 1 至 300 字申请留言，不能只有空格。')
                const response = await command<Application>(
                  teamPath + (cap.can_join ? '/join' : '/applications'),
                  {
                    version: team.version,
                    message,
                    intended_role,
                    role_id: fields.get('role_id') || undefined,
                    flexible: fields.has('flexible'),
                    confirm_conflict: fields.has('confirm_conflict'),
                  },
                )
                setDialog(undefined)
                changed()
                setResult(
                  response.status === 'PENDING'
                    ? '申请已提交，等待发起人处理。'
                    : team.contact_mode === 'IN_APP'
                      ? '已加入队伍，点击「联系队长」发起站内私聊。'
                      : '已加入队伍，可以查看联系方式。',
                )
                if (cap.can_join && team.contact_mode !== 'IN_APP') {
                  setContactPhase('open')
                  event('contact_opened', team.id)
                }
              })
            }}
          >
            <p>确认活动条件后提交，队伍当前剩余 {team.remaining_count} 个名额。</p>
            <JoinRoles team={team} />
            <Field label={cap.can_join ? '加入留言（选填）' : '申请留言（必填）'} required={!cap.can_join}>
              <textarea
                name="message"
                required={!cap.can_join}
                maxLength={300}
                rows={4}
                placeholder="介绍你自己或说明能参与的时间"
              />
            </Field>
            <Failure error={action.error} />
            <Conflicts team={team.id}>
              {(ready) => (
                <button type="submit" className="button primary" aria-busy={action.busy} disabled={action.busy || !ready}>
                  {action.busy ? '提交中…' : cap.can_join ? '确认加入' : '确认申请'}
                </button>
              )}
            </Conflicts>
          </form>
        </Modal>
      )}
      {dialog === 'leave' && (
        <ReasonModal
          title="退出队伍"
          caption="确认退出"
          close={() => setDialog(undefined)}
          submit={async (reason) => {
            await command(teamPath + '/leave', { reason })
            setDialog(undefined)
            setContactPhase('closed')
            setResult('已退出队伍')
            changed()
          }}
        />
      )}
      {dialog === 'share' && active && <SharePanel id={team.id} close={() => setDialog(undefined)} />}
      {dialog === 'manage' && <Manage team={team} close={() => setDialog(undefined)} changed={changed} />}
    </>
  )
}
