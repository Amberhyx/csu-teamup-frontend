import { useState } from 'react'
import { Conflicts } from '../calendar/Conflicts'
import { Link, useSearchParams } from 'react-router'
import { query, student } from '../../shared/api'
import { useAction, useResource, useCommand } from '../../shared/hooks'
import { dateLabel, type TeamSummary } from '../../shared/model'
import { Failure, Empty, Skeleton } from '../../shared/ui/Feedback'
import { Header, Section } from '../../shared/ui/Layout'
import { Modal } from '../../shared/ui/Modal'
import { Pager } from '../../shared/ui/Pager'
import { Segments } from '../../shared/ui/Segments'

type Invitation = {
  id: string
  owner_id: string
  user_id: string
  team?: TeamSummary
  role: string
  message: string
  status: string
  peer?: string
  expires_at: string
}
const labels: Record<string, string> = {
  PENDING: '待确认',
  WITHDRAWN: '已撤回',
  DECLINED: '已拒绝',
  ACCEPTED: '已加入',
  INVALIDATED: '邀请已失效',
  FULL: '名额已满',
}
export default function Invitations({ reload }: { reload: () => void }) {
  const [params, setParams] = useSearchParams()
  const sent = params.get('sent') === '1'
  const focus = params.get('focus') || ''
  const offset = Number(params.get('offset')) || 0
  const list = useResource<Invitation[]>(
    query('/me/invitations', { sent: sent ? 1 : undefined, focus, offset }),
    student,
    15000,
  )
  const action = useAction()
  const command = useCommand()
  const [blocking, setBlocking] = useState('')
  function decide(id: string, operation: string, confirm = false) {
    void action.run(async () => {
      await command('/invitations/' + id + '/' + operation, { confirm_conflict: confirm })
      list.reload()
      reload()
    })
  }
  return (
    <>
      <Header
        title="组队邀请"
        back="/messages"
        right={
          <Link className="link-button" to="/?view=cards">
            找队友
          </Link>
        }
      />
      <main className="page stack">
        <Segments
          label="邀请类型"
          value={sent ? '1' : '0'}
          options={[
            ['0', '收到的邀请'],
            ['1', '发出的邀请'],
          ]}
          onChange={(v) => setParams({ sent: v })}
        />
        {focus && (
          <button className="link-button" onClick={() => setParams({ sent: sent ? '1' : '0' })}>
            查看全部邀请
          </button>
        )}
        <Failure error={list.error} retry={list.reload} />
        {!blocking && <Failure error={action.error} retry={list.reload} />}
        {list.loading && <Skeleton />}
        {list.data?.length === 0 && (
          <Empty
            title="暂无组队邀请"
            text={sent ? '从「发现 → 找队友」发出邀请。' : '可主动开启名片，让队长找到你。'}
            action={
              <Link className="button" to={sent ? '/?view=cards' : '/me/card'}>
                {sent ? '找队友' : '我的名片'}
              </Link>
            }
          />
        )}
        {list.data?.map((item) => {
          const team = item.team
          const pending = item.status === 'PENDING'
          const paused = team?.status === 'PAUSED'
          const full = team?.status === 'FULL'
          const canAct = team && pending
          return (
            <Section className="stack" key={item.id}>
              <div className="spread">
                <h2>{team?.title || '组队邀请'}</h2>
                <span className="badge">{labels[item.status]}</span>
              </div>
              {item.peer && (
                <p>
                  {sent ? '受邀人' : '邀请人'} · {item.peer} · {item.role}
                </p>
              )}
              {item.message && <p>{item.message}</p>}
              {canAct && (
                <>
                  <small>有效期至 {dateLabel(item.expires_at, true)} · 普通邀请不保留名额</small>
                  {paused && <p className="banner">招募已暂停，恢复招募后可在原有效期内处理。</p>}
                  {full && <p className="banner">名额已满，确认时将再次检查是否有空位。</p>}
                </>
              )}
              <div className="inline wrap">
                {canAct && !sent && (
                  <>
                    <Conflicts team={team.id}>
                      {(ready, confirm) => (
                        <button
                          className="button primary"
                          disabled={action.busy || paused || !ready}
                          onClick={() => decide(item.id, 'accept', confirm)}
                        >
                          接受并加入
                        </button>
                      )}
                    </Conflicts>
                    <button
                      className="button"
                      disabled={action.busy}
                      onClick={() => decide(item.id, 'decline')}
                    >
                      拒绝
                    </button>
                  </>
                )}
                {canAct && sent && (
                  <button
                    className="button"
                    disabled={action.busy}
                    onClick={() => decide(item.id, 'withdraw')}
                  >
                    撤回邀请
                  </button>
                )}
                {team && (
                  <Link className="link-button accent" to={'/recruitments/' + team.id}>
                    {item.status === 'ACCEPTED'
                      ? '进入队伍'
                      : item.status === 'FULL' && !sent
                        ? '前往查看候补'
                        : '查看招募'}
                  </Link>
                )}
                {canAct && !sent && (
                  <button
                    className="link-button"
                    onClick={() => {
                      action.clear()
                      setBlocking(item.owner_id)
                    }}
                  >
                    拉黑邀请人
                  </button>
                )}
              </div>
            </Section>
          )
        })}
        <Pager
          offset={offset}
          count={list.data?.length || 0}
          setOffset={(v) => setParams({ sent: sent ? '1' : '0', offset: String(v) })}
        />
        {blocking && (
          <Modal title="拉黑邀请人" onClose={() => setBlocking('')}>
            <div className="stack">
              <p>拉黑后双方未决邀请将失效，名片将对对方隐藏。</p>
              <Failure error={action.error} />
              <button
                className="button danger"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await student.getJson('/me/blocked-users/' + blocking, { method: 'PUT' })
                    setBlocking('')
                    list.reload()
                    reload()
                  })
                }
              >
                确认拉黑
              </button>
            </div>
          </Modal>
        )}
      </main>
    </>
  )
}
