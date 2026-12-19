import { PublishDate } from './PublishDate'
import { examples } from './examples'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  categoryIcons,
  extraLabels,
  categoryNames,
  categoryOrder,
  feeNames,
  visibilityNames,
} from '../../shared/model'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Icon } from '../../shared/ui/Icon'
import { ImageUpload } from '../../shared/ui/ImageUpload'
import { Header, Section } from '../../shared/ui/Layout'
import { SecureImage } from '../../shared/ui/Media'
import { Modal } from '../../shared/ui/Modal'
import { ContactFields } from '../recruitment/ContactFields'
import { TeamFacts } from '../recruitment/TeamFacts'
import { joinModes, length, locations, timeTypes, toApiDate, toInputDate } from './form'
import { Options } from './Options'
import { type EditorProps, useRecruitEditor } from './useRecruitEditor'
import { TemplateTools } from './TemplateTools'
import { WeeklyFields, WeeklyPreview } from './WeeklyFields'
import { EditImpact } from './EditImpact'
import { RolePlan, RolePreview } from './RolePlan'

export function Editor(props: EditorProps) {
  const { source, me, reloadMe } = props
  const {
    navigate,
    categories,
    form,
    tags,
    setTags,
    saved,
    preview,
    impact,
    setPreview,
    uploads,
    setUploads,
    errors,
    info,
    action,
    dirty,
    blocker,
    finishEditing,
    title,
    back,
    update,
    save,
    navigateAfterSave,
    openPreview,
    normalized,
    diffs,
    publish,
    payload,
  } = useRecruitEditor(props)
  const example = examples[form.category] || examples.OTHER
  const existing = (source ? source.confirmed_count - source.external_count : 1) + form.external_count
  const remaining = Math.max(0, form.capacity - existing - (source?.reserved_count || 0))
  const text = (
    key: 'title' | 'description' | 'time_note' | 'location' | 'fee_note' | 'requirements',
    label: string,
    maxLength: number,
    multiline = false,
    required = false,
  ) => {
    const props = {
      value: form[key],
      placeholder: key === 'title' || key === 'description' ? '例如：' + example[key] : undefined,
      maxLength,
      'aria-invalid': Boolean(errors[key]),
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update(key, event.target.value),
    }
    return (
      <div id={'field-' + key}>
        <Field label={label} error={errors[key]} required={required}>
          {multiline ? <textarea rows={4} {...props} /> : <input {...props} />}
        </Field>
      </div>
    )
  }
  const date = (key: 'start_at' | 'end_at' | 'deadline', label: string, required = false) => (
    <div id={'field-' + key}>
      <PublishDate
        label={label}
        error={errors[key]}
        required={required}
        value={toInputDate(form[key])}
        initial={key === 'end_at' ? toInputDate(form.start_at) : undefined}
        onChange={(input) => {
          const value = toApiDate(input)
          if (key === 'deadline') update(key, value || undefined)
          else update(key, value)
        }}
      />
    </div>
  )

  return (
    <>
      <Header
        title={preview ? '招募预览' : title}
        onBack={() => {
          if (!action.busy) {
            if (preview) setPreview(false)
            else {
              if (!dirty && !uploads) finishEditing()
              void navigate(back)
            }
          }
        }}
        right={
          !preview && !source ? (
            <button
              type="button"
              className="link-button"
              disabled={action.busy}
              onClick={() => void navigate('/me/drafts')}
            >
              草稿箱
            </button>
          ) : undefined
        }
      />
      <main className="page stack action-pad editor-page">
        {!preview && !source && (
          <TemplateTools
            payload={payload}
            origin={props.origin}
            initial={props.initial}
          />
        )}
        {!me?.verification.verified && (
          <div className="banner">
            {info || '完成校园认证后即可发布招募，当前可以保存草稿。'}{' '}
            <button
              className="link-button accent"
              disabled={action.busy || uploads > 0}
              onClick={() =>
                void action.run(async () => {
                  const record = dirty || !saved ? await save() : saved
                  reloadMe()
                  navigateAfterSave(
                    '/me/verification?return_to=' + encodeURIComponent('/publish?draft=' + record.id),
                  )
                })
              }
            >
              去认证
            </button>
          </div>
        )}
        {me?.verification.verified && info && (
          <p className="banner" role="status">
            {info}
          </p>
        )}
        <Failure error={action.error} />
        {preview ? (
          <>
            {source && impact && <EditImpact impact={impact} />}
            <Section title={form.title}>
              {!source && (
                <p className="banner">
                  已确认 {1 + form.external_count} 人 · 可招募 {form.capacity - 1 - form.external_count} 人 ·{' '}
                  {visibilityNames[form.visibility]}
                </p>
              )}
              <TeamFacts
                team={normalized}
                showIcons
                confirmed={
                  source
                    ? source.confirmed_count - source.external_count + form.external_count
                    : 1 + form.external_count
                }
              />
              {normalized.time_type === 'WEEKLY' && <WeeklyPreview form={normalized} source={source} />}
              <RolePreview form={normalized} source={source} />
            </Section>
            {form.asset_ids.length > 0 && (
              <Section title="活动图片">
                <div className="photo-grid">
                  {form.asset_ids.map((id, index) => (
                    <SecureImage
                      key={id}
                      previewable
                      path={'/assets/' + id + '/content'}
                      alt={'活动图片 ' + (index + 1)}
                      className="asset-photo"
                    />
                  ))}
                </div>
              </Section>
            )}
            {diffs.length > 0 && (
              <Section title="变更内容">
                <dl className="stack">
                  {diffs.map(([label, before, after]) => (
                    <div className="data-line" key={label}>
                      <dt>{label}</dt>
                      <dd>
                        <p>原先 {before || '未填写'}</p>
                        <p>更新为 {after || '未填写'}</p>
                      </dd>
                    </div>
                  ))}
                </dl>
              </Section>
            )}
            {!source && (
              <p className="banner">
                {form.contact_mode === 'IN_APP'
                  ? '仅站内联系 · 成员可通过站内私聊联系你。'
                  : '外部联系方式 · 仅对有查看权限的当前成员开放。'}
              </p>
            )}
          </>
        ) : (
          <div className="stack publish-sections">
            <Section title="这次想找谁" className="form-grid">
              <fieldset id="field-category">
                <legend>招募分类 *</legend>
                <div className="choice-grid">
                  {categoryOrder
                    .filter(
                      (code) =>
                        categories.data?.some((category) => category.code === code && category.enabled) ||
                        source?.category === code,
                    )
                    .map((code) => (
                      <button
                        type="button"
                        onClick={() => update('category', code)}
                        disabled={Boolean(source)}
                        aria-pressed={form.category === code}
                        key={code}
                      >
                        <Icon name={categoryIcons[code]} size={19} />
                        {categories.data?.find((item) => item.code === code)?.name || categoryNames[code]}
                      </button>
                    ))}
                </div>
                {errors.category && <small className="field-error">{errors.category}</small>}
                <Failure error={categories.error} retry={categories.reload} />
              </fieldset>
              {text('title', '招募标题', 40, false, true)}
              {extraLabels[form.category] && (
                <ExtraFields
                  key={form.category}
                  name={
                    categories.data?.find((item) => item.code === form.category)?.name ||
                    categoryNames[form.category]
                  }
                  fields={
                    form.role_plan?.length
                      ? Object.fromEntries(
                          Object.entries(extraLabels[form.category]).filter(
                            ([key]) => key !== 'role' && key !== 'skills',
                          ),
                        )
                      : extraLabels[form.category]
                  }
                  values={form.extra}
                  error={errors.extra}
                  onChange={(values) => update('extra', values)}
                />
              )}
              {text('description', '活动说明', 2000, true, true)}
              <small>{length(form.description)}/2000</small>
              <ImageUpload
                label="活动图片（最多 3 张，每张 10 MB）"
                ids={form.asset_ids}
                purpose="RECRUITMENT"
                onPendingChange={(delta) => setUploads((count) => count + delta)}
                onChange={(ids) => update('asset_ids', ids)}
              />
            </Section>
            <Section title="何时、在哪见" className="form-grid">
              <Options
                label="活动时间"
                value={form.time_type}
                options={timeTypes}
                update={(value) => update('time_type', value)}
              />
              {form.time_type === 'WEEKLY' ? (
                <WeeklyFields form={form} update={update} error={errors.start_at} source={source} />
              ) : form.time_type === 'FIXED' ? (
                <div className="columns date-columns">
                  {date('start_at', '开始时间', true)}
                  {date('end_at', '结束时间', true)}
                </div>
              ) : (
                text('time_note', '时间说明', 100, false, true)
              )}
              {form.time_type === 'RECURRING' && date('start_at', '首次活动（选填）')}
              {['RECURRING', 'FLEXIBLE'].includes(form.time_type) && (
                <small>
                  时间待定，保留文字说明。确定时刻后可改为指定时间或每周重复，开启冲突提示和提醒。
                </small>
              )}
              {source?.sessions?.length ? (
                <div className="stack">
                  <strong>活动地点 · {source.sessions[0].location || source.location}</strong>
                  <small>可在队伍日程中单独调整某场地点，原有安排会保留。</small>
                  <Link className="link-button accent" to={'/me/calendar?team_id=' + source.id}>
                    选择场次更换地点
                  </Link>
                </div>
              ) : (
                <>
                  <Options
                    label="活动地点"
                    value={form.location_type}
                    options={locations}
                    update={(value) => update('location_type', value)}
                  />
                  {text(
                    'location',
                    form.location_type === 'ONLINE' ? '线上平台（选填）' : '公共活动地点',
                    100,
                    false,
                    form.location_type === 'OFFLINE',
                  )}
                </>
              )}
              <small>活动时间统一使用北京时间。</small>
            </Section>
            <Section title="招募规则" className="form-grid">
              <div className="columns" id="field-capacity">
                <Field label="队伍总人数（含发起人）" required error={errors.capacity}>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={form.capacity || ''}
                    onChange={(e) => update('capacity', Number(e.target.value))}
                  />
                </Field>
                <Field label="已有队友（不含发起人）">
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={form.external_count}
                    onChange={(e) => update('external_count', Number(e.target.value))}
                  />
                </Field>
              </div>
              <p className="banner">
                还招 {remaining} 人 · 已有 {existing} 人
                {!!source?.reserved_count && '，另有 ' + source.reserved_count + ' 席已为候补保留'}
              </p>
              {form.category === 'COMPETITION' && (
                <RolePlan form={form} source={source} update={(roles) => update('role_plan', roles)} />
              )}
              {date('deadline', '招募截止（选填）')}
              <small>
                {form.time_type === 'WEEKLY'
                  ? '招募截止仅决定还能否报名。留空默认至最后一场结束，最长 90 天。'
                  : form.time_type === 'FIXED'
                    ? '留空默认招募至活动结束，最长 90 天。'
                    : '留空默认在发布后 7 天截止，最长 90 天。'}
              </small>
              <Options
                label="加入方式"
                value={form.join_mode}
                options={joinModes}
                disabled={Boolean(source)}
                update={(value) => update('join_mode', value)}
              />
              <Options
                label="费用"
                value={form.fee_type}
                options={feeNames}
                update={(value) => update('fee_type', value)}
              />
              {form.fee_type !== 'FREE' && text('fee_note', '费用项目及金额', 200, false, true)}
              {text('requirements', '参与要求（选填）', 500, true)}
            </Section>
            <Section title={source ? '可见范围' : '可见范围与联系'} className="form-grid">
              <Options
                label="可见范围"
                value={form.visibility}
                options={visibilityNames}
                update={(value) => update('visibility', value)}
              />
              {!source && (
                <div id="field-contacts" className="form-grid">
                  <p className="muted">联系方式仅当前有权限的成员可见，请避免把账号或二维码放进公开内容。</p>
                  <ContactFields
                    openPickerOnQr
                    contacts={form.contacts}
                    onChange={(value) => update('contacts', value)}
                    onPendingChange={(delta) => setUploads((count) => count + delta)}
                  />
                  {errors.contacts && <small className="field-error">{errors.contacts}</small>}
                </div>
              )}
            </Section>
            <Section>
              <details>
                <summary>招募标签（选填）</summary>
                <div className="form-grid" style={{ marginTop: 12 }} id="field-tags">
                  <div className="tag-examples" role="group" aria-label="推荐标签">
                    {example.tags.map((tag) => {
                      const selected = payload.tags.includes(tag)
                      const next = selected
                        ? payload.tags.filter((item) => item !== tag)
                        : [...payload.tags, tag]
                      return (
                        <button
                          type="button"
                          key={tag}
                          aria-pressed={selected}
                          disabled={!selected && (next.length > 5 || next.join('、').length > 90)}
                          onClick={() => setTags(next.join('、'))}
                        >
                          {tag}
                        </button>
                      )
                    })}
                  </div>
                  <Field label="标签（用顿号或逗号分隔）" error={errors.tags}>
                    <input placeholder="最多 5 个，每个不超过 15 字" maxLength={90} value={tags} onChange={(e) => setTags(e.target.value)} />
                  </Field>
                </div>
              </details>
            </Section>
          </div>
        )}
      </main>
      <footer className="bottom-actions">
        {!preview && !source && saved && !dirty && <small role="status">已保存</small>}
        {preview ? (
          <>
            <button type="button" className="button" disabled={action.busy} onClick={() => setPreview(false)}>
              返回编辑
            </button>
            <button
              type="button"
              className="button primary"
              disabled={
                action.busy ||
                !me?.verification.verified ||
                (!!source && (!impact || form.capacity < impact.minimum))
              }
              onClick={() => void action.run(publish)}
            >
              {action.busy ? '正在提交…' : source ? '确认更新' : '确认发布'}
            </button>
          </>
        ) : (
          <>
            {!source && (
              <button
                type="button"
                className="button"
                disabled={action.busy || uploads > 0}
                onClick={() =>
                  void action.run(async () => {
                    await save()
                  })
                }
              >
                保存草稿
              </button>
            )}
            <button
              type="button"
              className="button primary"
              disabled={action.busy || uploads > 0}
              onClick={() => void action.run(() => openPreview(Date.now()))}
            >
              {source ? '预览并更新' : '预览并发布'}
            </button>
          </>
        )}
      </footer>
      {blocker.state === 'blocked' && (
        <Modal title="离开招募编辑" onClose={blocker.reset}>
          <p>{uploads > 0 ? '图片仍在上传。' : '当前还有未保存的修改。'}</p>
          <Failure error={action.error} />
          <div className="inline wrap">
            <button type="button" className="button" onClick={blocker.reset}>
              继续编辑
            </button>
            <button
              type="button"
              className="button danger"
              disabled={action.busy}
              onClick={() => {
                finishEditing()
                blocker.proceed()
              }}
            >
              放弃修改
            </button>
            {!source && (
              <button
                type="button"
                disabled={action.busy || uploads > 0}
                className="button primary"
                onClick={() =>
                  void action.run(async () => {
                    await save()
                    blocker.proceed()
                  })
                }
              >
                保存并离开
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

function ExtraFields({
  name,
  fields,
  values,
  error,
  onChange,
}: {
  name: string
  fields: Record<string, string>
  values: Record<string, string>
  error?: string
  onChange: (values: Record<string, string>) => void
}) {
  const filled = Object.values(values).filter((value) => value.trim()).length
  const [open, setOpen] = useState(filled > 0)
  return (
    <details
      id="field-extra"
      className="extra-fields"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {name}需求（选填）
        <span>{filled ? '已填写 ' + filled + ' 项' : Object.values(fields).slice(0, 3).join('、')}</span>
      </summary>
      <div className="form-grid">
        {Object.entries(fields).map(([key, label]) => (
          <Field key={key} label={label}>
            <input
              maxLength={200}
              value={values[key] || ''}
              onChange={(e) => onChange({ ...values, [key]: e.target.value })}
            />
          </Field>
        ))}
        {error && <small className="field-error">{error}</small>}
      </div>
    </details>
  )
}
