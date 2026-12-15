import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAction, useCommand } from '../../shared/hooks'
import { dateLabel, type TeamSummary } from '../../shared/model'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Modal } from '../../shared/ui/Modal'

export function WaitButton({
  team,
  convert,
  role,
  reload,
}: {
  team: TeamSummary
  convert?: string
  role?: string
  reload: () => void
}) {
  const [open, setOpen] = useState(false)
  const act = useAction()
  const command = useCommand()
  const navigate = useNavigate()
  const direct = team.join_mode === 'DIRECT'
  return (
    <>
      <button
        className="button primary"
        onClick={() => {
          act.clear()
          setOpen(true)
        }}
      >
        {convert ? '转为候补' : '加入候补'}
      </button>
      {open && (
        <Modal title="登记候补" onClose={() => setOpen(false)} closeDisabled={act.busy}>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              void act.run(async () => {
                const result = await command<{ id: string }>('/recruitments/' + team.id + '/waitlist', {
                  version: team.version,
                  convert_id: convert,
                  role: fields.get('role') || '',
                  skills: String(fields.get('skills') || '')
                    .split(/[,，、]/)
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
                reload()
                navigate('/me/applications?tab=waitlist&focus=' + result.id)
              })
            }}
          >
            <strong>{team.title}</strong>
            <p>
              {direct ? '有空位时按登记顺序通知。' : '有空位时由队长挑选。'}收到补位邀约后需在 30
              分钟内确认，最晚不超过招募截止时间。
            </p>
            <p>招募截止 · 北京时间 {dateLabel(team.deadline, true)}</p>
            {convert && (
              <p className="banner">转候补将结束本次申请，暂时保留的标记也会清除。关闭此窗口可保留原申请。</p>
            )}
            {!direct && (
              <>
                <small>以下内容仅向现任队长展示，可留空。</small>
                <Field label="候补角色">
                  <input name="role" defaultValue={role} maxLength={30} />
                </Field>
                <Field label="候补技能（逗号分隔）">
                  <input name="skills" maxLength={210} />
                </Field>
              </>
            )}
            <Failure error={act.error} />
            <button className="button primary" disabled={act.busy}>
              确认登记候补
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
