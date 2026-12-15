import { useState } from 'react'
import { Link } from 'react-router'
import { student } from '../../shared/api'
import { useResource, useAction } from '../../shared/hooks'
import {
  categoryNames,
  categoryOrder,
  type Category,
  type RecruitInput,
  type RecruitTemplate,
} from '../../shared/model'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { Modal } from '../../shared/ui/Modal'

const path = '/me/templates'
const prompts: Record<string, string> = {
  COMPETITION: '写明赛事名称、所缺角色、技能、目标和可投入时间。',
  SPORT: '写明运动项目、水平、装备、公共场地和费用。',
  GAME: '写明游戏、平台、段位、玩法和语音要求。',
  INTEREST: '介绍活动方向、经验和所需装备。',
  STUDY: '写明学科、学习目标和见面频率。',
  OTHER: '介绍你想做的事、补充要求和具体安排。',
}

function SaveTemplate({
  payload,
  initial,
  close,
  done,
}: {
  payload: Partial<RecruitInput>
  initial?: RecruitTemplate
  close: () => void
  done: () => void
}) {
  const list = useResource<RecruitTemplate[]>(path)
  const action = useAction()
  return (
    <Modal title="保存为模板" onClose={close}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name') || '').trim()
          void action.run(async () => {
            if (!name) throw new Error('请输入模板名称')
            const existing = initial?.name === name ? initial : list.data?.find((t) => t.name === name)
            if (existing && !window.confirm('已有同名模板「' + name + '」，确认用当前内容覆盖？')) return
            await student.getJson(path + (existing ? '/' + existing.id : ''), {
              method: existing ? 'PATCH' : 'POST',
              body: { name, version: existing?.version || 0, payload },
            })
            done()
          })
        }}
      >
        <Field label="模板名称（1 至 30 字）" required>
          <input
            name="name"
            required
            maxLength={30}
            defaultValue={initial?.name || payload.title?.slice(0, 30)}
          />
        </Field>
        <div className="panel stack">
          <strong>{payload.title || '未填写标题'}</strong>
          <small>
            {categoryNames[payload.category || ''] || '未选分类'} · {payload.capacity || 2} 人 ·{' '}
            {payload.location || '地点待填'}
          </small>
          <p>{payload.description}</p>
          <p>
            {[payload.requirements, ...Object.values(payload.extra || {}), ...(payload.tags || [])]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <small>
            保留上面的内容、时间类型和说明、加入方式、费用。具体日期、截止时间、联系方式、图片、成员和队伍记录都会清空。再次发布时默认本校，平台外人数为
            0。
          </small>
        </div>
        <Failure error={list.error} retry={list.reload} />
        <Failure error={action.error} />
        <button className="button primary" disabled={!list.data || action.busy}>
          确认保存模板
        </button>
      </form>
    </Modal>
  )
}

export function HistoryActions({ id }: { id: string }) {
  const [fields, setFields] = useState<Partial<RecruitInput>>()
  const [saved, setSaved] = useState(false)
  const action = useAction()
  return (
    <>
      <div className="inline wrap">
        <Link className="button" to={'/publish?reuse=' + id}>
          再次发布
        </Link>
        <button
          className="button"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => setFields(await student.getJson('/recruitments/' + id + '/reuse')))
          }
        >
          保存为模板
        </button>
        {saved && <small role="status">模板已保存</small>}
      </div>
      <Failure error={action.error} />
      {fields && (
        <SaveTemplate
          payload={fields}
          close={() => setFields(undefined)}
          done={() => {
            setSaved(true)
            setFields(undefined)
          }}
        />
      )}
    </>
  )
}

export function TemplateTools({
  payload,
  categories,
  origin,
  initial,
}: {
  payload: RecruitInput
  categories?: Category[]
  origin?: string
  initial?: RecruitTemplate
}) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [open, setOpen] = useState(false)
  const list = useResource<RecruitTemplate[]>(open ? path : null)
  return (
    <Section className="stack">
      <div className="inline wrap">
        <button className="button" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          选择模板
        </button>
        <button type="button" className="link-button accent" onClick={() => setSaving(true)}>
          保存为模板
        </button>
        <Link className="link-button" to="/me/templates">
          管理模板
        </Link>
      </div>
      {origin && (
        <div className="banner stack">
          <strong>{origin}</strong>
          <small>
            已重新使用当前校园身份，默认本校可见，平台外人数归零。请重新核对时间、截止、人数和范围，填写新的联系入口。原图、成员及候补均未带入。
          </small>
        </div>
      )}
      {saved && <small role="status">模板已保存</small>}
      {open && (
        <>
          <div className="inline wrap">
            <Link className="button" to="/publish?blank=1">
              空白发布
            </Link>
            {list.data?.map((t) => (
              <Link key={t.id} className="button" to={'/publish?template=' + t.id}>
                {t.name}
              </Link>
            ))}
          </div>
          <Failure error={list.error} retry={list.reload} />
          <strong>内置示例</strong>
          {categoryOrder
            .filter((code) => categories?.some((c) => c.enabled && c.code === code))
            .map((code) => (
              <Link className="panel stack" key={code} to={'/publish?example=' + code}>
                <strong>{categoryNames[code]}示例</strong>
                <small>{prompts[code]}</small>
              </Link>
            ))}
        </>
      )}
      {payload.category && <small>{prompts[payload.category]}</small>}
      {saving && (
        <SaveTemplate
          payload={payload}
          initial={initial}
          close={() => setSaving(false)}
          done={() => {
            setSaved(true)
            setSaving(false)
            list.reload()
          }}
        />
      )}
    </Section>
  )
}
