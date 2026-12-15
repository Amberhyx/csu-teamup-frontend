import { Conflicts } from '../calendar/Conflicts'
import { applicationReason } from '../../shared/errorMessages'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { query } from '../../shared/api'
import { useAction, useCommand, useResource } from '../../shared/hooks'
import { startConversation } from '../chat/conversations'
import { useApplicationFilters } from '../recruitment/useApplicationFilters'
import { WaitButton } from '../waitlist/WaitButton'
import { statusNames, type Application } from '../../shared/model'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Header, Section } from '../../shared/ui/Layout'
import { Pager } from '../../shared/ui/Pager'
import { ReasonModal } from '../../shared/ui/ReasonModal'
import { When } from '../../shared/ui/When'

export function MyApplications({ reload }: { reload: () => void }) {
  const { focus, filter, offset, update, setOffset } = useApplicationFilters()
  const navigate = useNavigate()
  const action = useAction()
  const data = useResource<Application[]>(
    query('/me/applications', focus ? { focus } : { status: filter, limit: 20, offset }),
    undefined,
    60000,
  )
  const [selected, setSelected] = useState<Application>()
  const command = useCommand()
  return (
    <>
      <Header
        title="我的申请"
        back="/me"
        right={
          <Link to="/me/applications?tab=waitlist" className="link-button accent">
            候补
          </Link>
        }
      />
      <main className="page stack">
        {focus ? (
          <button className="link-button accent" onClick={() => update({})}>
            返回申请列表
          </button>
        ) : (
          <Field label="申请状态">
            <select
              value={filter}
              onChange={(e) => {
                update({ filter: e.target.value })
              }}
            >
              {[
                ['', '全部'],
                ['PENDING', '待处理'],
                ['ACCEPTED', '已通过'],
                ['REJECTED', '未通过'],
                ['WITHDRAWN', '已撤回'],
                ['INVALIDATED', '已失效'],
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Failure error={action.error} />
        <Failure error={data.error} retry={data.reload} />
        {data.loading && <Skeleton />}
        {data.data && !data.data.length && <Empty title="暂无申请记录" />}
        {data.data?.map((item) => (
          <Section key={item.id} className={focus ? 'stack highlight' : 'stack'}>
            <div className="spread">
              <h2>{item.team?.title || '招募暂不可见'}</h2>
              <span className="badge">{statusNames[item.status] || item.status}</span>
            </div>
            {item.team && (
              <>
                <p>
                  {item.team.location_type === 'ONLINE' ? '线上' : item.team.school_name} ·{' '}
                  {item.team.confirmed_count}/{item.team.capacity} 人 ·{' '}
                  {statusNames[item.team.status] || item.team.status}
                </p>
                <small>
                  招募截止 <When date={item.team.deadline} />
                </small>
                <div className="spread">
                  <small>
                    申请于 <When date={item.created_at} />
                  </small>
                  {item.intended_role && <strong>意向角色 · {item.intended_role}</strong>}
                </div>
                {item.message && <p className="article">{item.message}</p>}
                {item.status === 'ACCEPTED' && !item.current_member && <small>已离队</small>}
                {item.status === 'ACCEPTED' && item.current_member && (
                  <Conflicts team={item.recruitment_id} />
                )}
              </>
            )}
            {item.reason && <p>{applicationReason(item.status, item.reason)}</p>}
            {item.team && (
              <div className="inline wrap">
                <Link
                  className="button"
                  to={'/recruitments/' + item.recruitment_id + (item.current_member ? '?show=contacts' : '')}
                >
                  {item.current_member ? '前往队伍' : item.can_reapply ? '重新申请' : '查看招募'}
                </Link>
                {item.status === 'PENDING' && (
                  <>
                    {item.can_wait && (
                      <WaitButton
                        team={item.team}
                        convert={item.id}
                        role={item.intended_role}
                        reload={reload}
                      />
                    )}
                    {item.wait_request === 'ASKED' && item.can_wait && (
                      <>
                        <span className="muted">队长询问是否愿意候补</span>
                        <button
                          className="button"
                          disabled={action.busy}
                          onClick={() =>
                            void action.run(async () => {
                              await command('/applications/' + item.id + '/decline-waitlist')
                              data.reload()
                              reload()
                            })
                          }
                        >
                          保留原申请
                        </button>
                      </>
                    )}
                    {item.can_chat && (
                      <button
                        className="button"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            const thread = await startConversation(item.recruitment_id)
                            navigate('/messages/' + thread.id)
                          })
                        }
                      >
                        联系队长
                      </button>
                    )}
                    {item.can_nudge && (
                      <button
                        className="button"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            try {
                              await command('/applications/' + item.id + '/nudge')
                            } finally {
                              data.reload()
                            }
                          })
                        }
                      >
                        提醒队长
                      </button>
                    )}
                    {item.nudged_at && <small>已提醒</small>}
                    <button className="button danger" onClick={() => setSelected(item)}>
                      撤回申请
                    </button>
                  </>
                )}
              </div>
            )}
          </Section>
        ))}
        {!focus && <Pager offset={offset} count={data.data?.length || 0} setOffset={setOffset} />}
        {selected && (
          <ReasonModal
            title="撤回加入申请"
            caption="确认撤回"
            close={() => setSelected(undefined)}
            submit={async (reason) => {
              await command('/applications/' + selected.id + '/withdraw', { reason })
              setSelected(undefined)
              data.reload()
              reload()
            }}
          />
        )}
      </main>
    </>
  )
}
