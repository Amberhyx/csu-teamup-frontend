import { Link, useNavigate, useSearchParams } from 'react-router'
import { event, query, student } from '../../shared/api'
import { type Resume } from '../recruitment/Resume'
import { useAction, useResource, useSession } from '../../shared/hooks'
import { type Notification, type Recruitment } from '../../shared/model'
import { loginPath } from '../../shared/navigation'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { Header, Section } from '../../shared/ui/Layout'
import { Pager } from '../../shared/ui/Pager'
import { Segments } from '../../shared/ui/Segments'
import { When } from '../../shared/ui/When'
import { ChatConversations } from '../chat/ChatConversations'

const noticeNames: Record<string, string> = {
  FAVORITE_DEADLINE: '收藏的招募即将截止',
  FAVORITE_LOW: '收藏的队伍只剩一席',
  FAVORITE_OPEN: '收藏的队伍重新开放了',
  SUBSCRIPTION_MATCH: '发现符合订阅的新招募',
  WAITLIST_OFFER: '候补名额待确认',
  WAITLIST_CHOOSE: '有空位可以挑选候补',
  WAITLIST_ASK: '队长询问你是否愿意转候补',
  WAITLIST_RECONFIRM: '招募条件已变化，请重新确认候补意向',
  WAITLIST_JOINED: '候补已确认，你已加入队伍',
  WAITLIST_ACCEPTED: '候补同学已加入队伍',
  INVITATION_PENDING: '收到组队邀请',
  INVITATION_JOINED: '已接受邀请并入队',
  INVITATION_ACCEPTED: '受邀同学已加入队伍',
  INVITATION_DECLINED: '对方已拒绝组队邀请',
  INVITATION_FULL: '名额已满，邀请已结束',
  INVITATION_WITHDRAWN: '队长已撤回邀请',
  PASSWORD_RESET: '已通过邮箱重设密码',
  PASSWORD_CHANGED: '账号密码已修改',
  APPLICATION_PENDING: '收到新的加入申请',
  APPLICATION_NUDGE: '申请人提醒你处理加入申请',
  APPLICATION_ACCEPTED: '你的申请已通过',
  APPLICATION_REJECTED: '你的申请未通过',
  APPLICATION_INVALIDATED: '你的申请已失效',
  APPLICATION_WITHDRAWN: '加入申请已撤回',
  DIRECT_JOIN: '有新成员加入',
  JOINED: '已成功加入队伍',
  ACTIVITY_RESCHEDULED: '活动时间已变更',
  ACTIVITY_START:'活动即将开始，请查看日程',
  OCCURRENCE_CHANGED:'场次已改期，请重新确认并更新日历',
  OCCURRENCE_CANCELLED:'队长取消了活动场次',
  SCHEDULE_CONFLICT:'入队成功，日程存在时间冲突',
  VERIFICATION_APPROVED: '校园身份已审核通过',
  VERIFICATION_REJECTED: '校园认证未通过',
  VERIFICATION_REVOKED: '校园认证已撤销',
  VERIFICATION_EXPIRED: '校园认证已到期',
  RECRUITMENT_CHANGED: '招募条件有更新',
  RECRUITMENT_PAUSE: '招募已暂停',
  RECRUITMENT_RESUME: '招募已恢复',
  RECRUITMENT_CLOSE: '招募已关闭',
  RECRUITMENT_END: '活动已结束',
  RECRUITMENT_CANCEL: '活动已取消',
  RECRUITMENT_HIDDEN: '招募已下架',
  RECRUITMENT_RESTORED: '招募内容已恢复',
  MEMBER_REMOVED_BY_ADMIN: '成员关系已更新',
  MEMBER_REMOVED: '你已被移出队伍',
  MEMBER_LEFT: '有成员退出队伍',
  TRANSFER_PENDING: '收到负责人转让邀请',
  TRANSFER_ACCEPTED: '负责人转让成功',
  TRANSFER_REJECTED: '负责人转让被拒绝',
  TRANSFER_WITHDRAWN: '负责人转让已撤回',
  CONTACTS_CHANGED: '队伍联系入口已更新',
  REPORT_RESOLVED: '举报已有处理结果',
  FEEDBACK_RESOLVED: '管理员回复了你的反馈',
  APPEAL_RESOLVED: '申诉已有处理结果',
  SCHOOL_SUGGESTION_RESOLVED: '学校补录已有处理结果',
}
function noticeTarget(item: Notification, resumes?: Resume[]): { path: string; caption: string } {
  if(['ACTIVITY_START','OCCURRENCE_CANCELLED','OCCURRENCE_CHANGED'].includes(item.type))return {path:query('/me/calendar',{focus:item.reference_id}),caption:'查看场次'}
  if(item.type==='SCHEDULE_CONFLICT')return {path:query('/me/applications',{focus:item.reference_id}),caption:'查看冲突'}
  if (item.type.startsWith('INVITATION_')) return {
    path: query('/me/invitations', {focus: item.reference_id, sent: ['INVITATION_ACCEPTED','INVITATION_DECLINED','INVITATION_FULL'].includes(item.type)?1:undefined}),
    caption: '查看邀请',
  }
  if (item.type === 'VERIFICATION_APPROVED' && resumes?.length)
    return {
      path:
        resumes.length === 1 ? '/recruitments/' + resumes[0].recruitment_id : '/me/verification?continue=1',
      caption: '继续查看招募',
    }
  const team =
    item.recruitment_id && item.recruitment_id !== '0' ? '/recruitments/' + item.recruitment_id : ''
  if (item.type === 'WAITLIST_ASK')
    return { path: query('/me/applications', { focus: item.reference_id }), caption: '查看申请' }
  if (item.type === 'WAITLIST_CHOOSE' && team) return { path: team + '/waitlist', caption: '挑选候补' }
  if (['WAITLIST_OFFER','WAITLIST_RECONFIRM'].includes(item.type))
    return { path: query('/me/applications', { tab:'waitlist', action:item.reference_id }), caption: '查看候补' }
  if (item.type.startsWith('PASSWORD_')) return { path: '/me/help', caption: '查看账号帮助' }
  if ((item.type === 'APPLICATION_PENDING' || item.type === 'APPLICATION_NUDGE') && team)
    return { path: query(team + '/applications', { focus: item.reference_id }), caption: '查看申请' }
  if (item.type === 'APPLICATION_ACCEPTED' && team)
    return { path: team + '?show=contacts', caption: '查看队伍状态' }
  if (item.type.startsWith('TRANSFER_'))
    return { path: '/transfers/' + item.reference_id, caption: '查看转让' }
  if (item.type === 'SCHOOL_SUGGESTION_RESOLVED')
    return { path: '/me/school-suggestions/' + item.reference_id, caption: '查看补录结果' }
  if (item.type.startsWith('VERIFICATION_')) return { path: '/me/verification', caption: '查看认证' }
  if (item.type === 'FEEDBACK_RESOLVED')
    return { path: '/me/feedback/' + item.reference_id, caption: '查看回复' }
  if (item.type.startsWith('REPORT_'))
    return { path: '/me/reports/' + item.reference_id, caption: '查看举报' }
  if (item.type.startsWith('APPEAL_')) return { path: '/me/appeals', caption: '查看申诉' }
  if (item.type.startsWith('APPLICATION_'))
    return { path: query('/me/applications', { focus: item.reference_id }), caption: '查看申请状态' }
  return { path: team || '/me/help', caption: team ? '查看招募' : '查看详情' }
}

export function Messages({
  unread,
  pending,
  chatUnread,
  reload,
}: {
  unread?: number
  pending?: number
  chatUnread?: number
  reload: () => void
}) {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'chat' ? 'chat' : 'notifications'
  const filter = ['unread', 'pending'].includes(params.get('filter') || '') ? params.get('filter')! : 'all'
  const requestedOffset = Number(params.get('offset'))
  const offset = Number.isSafeInteger(requestedOffset) ? Math.max(0, requestedOffset) : 0
  const notices = useResource<Notification[]>(
    session && tab === 'notifications' ? query('/notifications', { filter, offset, limit: 20 }) : null,
    student,
    30000,
  )
  const resumes = useResource<Resume[]>(
    notices.data?.some((n) => n.type === 'VERIFICATION_APPROVED') ? '/me/resumes' : null,
  )
  const navigate = useNavigate()
  const action = useAction()
  return (
    <>
      <Header
        title="消息"
        right={
          session &&
          tab === 'notifications' && (
            <button
              className="link-button accent"
              disabled={action.busy || unread === 0}
              onClick={() =>
                void action.run(async () => {
                  await student.getJson('/notifications/read-all', { method: 'POST' })
                  notices.reload()
                  reload()
                })
              }
            >
              全部已读
            </button>
          )
        }
      />
      <main className="page tab-page stack">
        {!session ? (
          <Empty
            title="登录后查看消息"
            text="申请进度、队伍通知和私聊都在这里。"
            icon="message"
            action={
              <Link className="button primary" to={loginPath('/messages')}>
                登录 / 注册
              </Link>
            }
          />
        ) : (
          <>
            <Segments
              label="消息类型"
              value={tab}
              options={[
                ['notifications', '通知' + (unread ? ' ' + unread : '')],
                ['chat', '私聊' + (chatUnread ? ' ' + chatUnread : '')],
              ]}
              onChange={(value) => setParams(value === 'chat' ? { tab: 'chat' } : {}, { replace: true })}
            />
            {tab === 'chat' ? (
              <ChatConversations />
            ) : (
              <>
                <Segments
                  label="消息筛选"
                  value={filter}
                  options={[
                    ['all', '全部'],
                    ['unread', '未读' + (unread ? ' ' + unread : '')],
                    ['pending', '待处理' + (pending ? ' ' + pending : '')],
                  ]}
                  onChange={(value) => setParams({ filter: value }, { replace: true })}
                />
                <div className="inline wrap">
                  <Link className="link-button accent" to="/me/invitations">收到的邀请</Link>
                  <Link className="link-button" to="/me/invitations?sent=1">发出的邀请</Link>
                </div>
                <Failure error={notices.error} retry={notices.reload} />
                <Failure error={action.error} />
                {notices.loading && <Skeleton />}
                {notices.data && !notices.data.length && (
                  <Empty
                    title={
                      filter === 'pending'
                        ? '暂无待处理事项'
                        : filter === 'unread'
                          ? '没有未读消息'
                          : '暂无消息'
                    }
                    action={
                      <Link className="button" to="/">
                        去发现看看
                      </Link>
                    }
                  />
                )}
                {notices.data?.map((item) => {
                  const kind = item.type.toUpperCase()
                  const target = noticeTarget({ ...item, type: kind }, resumes.data)
                  return (
                    <Section key={item.id}>
                      <div className="spread notice-title">
                        <div className="inline">
                          <span
                            className={
                              'avatar ' + (kind.startsWith('VERIFICATION') ? 'verification-icon' : '')
                            }
                          >
                            <Icon
                              name={
                                kind.startsWith('VERIFICATION')
                                  ? 'shield'
                                  : kind.includes('ACCEPTED')
                                    ? 'check'
                                    : kind.startsWith('APPLICATION')
                                      ? 'user'
                                      : 'bell'
                              }
                              size={18}
                            />
                          </span>
                          <div>
                            <h2>{noticeNames[kind] || '收到一条站内通知'}</h2>
                            <small>
                              <When date={item.created_at} />
                            </small>
                          </div>
                        </div>
                        {item.action_pending && <span className="badge orange">待处理</span>}
                      </div>
                      {!kind.startsWith('INVITATION_') && item.recruitment_id && item.recruitment_id !== '0' && (
                        <NoticeTeam id={item.recruitment_id} />
                      )}
                      <div className="spread notice-body">
                        <small>
                          {!item.read_at && (
                            <>
                              <i className="unread-dot" /> 未读
                            </>
                          )}
                        </small>
                        <button
                          className="button"
                          disabled={action.busy}
                          onClick={() =>
                            void action.run(async () => {
                              if (!item.read_at)
                                await student.getJson('/notifications/' + item.id + '/read', {
                                  method: 'POST',
                                })
                              reload()
                              notices.reload()
                              event('notification_opened', item.id)
                              navigate(target.path)
                            })
                          }
                        >
                          {target.caption}
                        </button>
                      </div>
                    </Section>
                  )
                })}
                <Pager
                  offset={offset}
                  count={notices.data?.length || 0}
                  setOffset={(value) => setParams({ filter, offset: String(value) }, { replace: true })}
                />
              </>
            )}
          </>
        )}
      </main>
    </>
  )
}

function NoticeTeam({ id }: { id: string }) {
  const team = useResource<Recruitment>('/recruitments/' + id)
  return team.data && !team.error ? <p className="notice-team muted">{team.data.title}</p> : null
}
