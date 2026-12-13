import { type RecruitInput } from '../../shared/model'

export const blank: RecruitInput = {
  category: '',
  title: '',
  description: '',
  requirements: '',
  time_type: 'FIXED',
  start_at: null,
  end_at: null,
  deadline: undefined,
  time_note: '',
  location_type: 'OFFLINE',
  location: '',
  capacity: 2,
  external_count: 0,
  visibility: 'SCHOOL',
  join_mode: 'APPLICATION',
  fee_type: 'FREE',
  fee_note: '',
  asset_ids: [],
  tags: [],
  extra: {},
  contacts: [{ type: 'WECHAT', value: '' }],
}
export const timeTypes = { FIXED: '指定时间', RECURRING: '周期活动', FLEXIBLE: '时间协商' }
export const locations = { OFFLINE: '线下', ONLINE: '线上' }
export const joinModes = { APPLICATION: '申请审核', DIRECT: '直接加入' }
export const length = (value: string) => [...value.trim()].length
// datetime-local 的值始终按「北京时间」展示和录入；后端返回的 RFC3339
// 可能带 Z，也可能带 +08:00（服务器本地时区），因此按 Asia/Shanghai
// 格式化，而不是固定加 8 小时后按 UTC 截取。
const inputDateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export const toApiDate = (value: string) => (value ? new Date(value + '+08:00').toISOString() : null)
export function toInputDate(value?: string | null) {
  if (!value || value.startsWith('0001-')) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = Object.fromEntries(
    inputDateTime.formatToParts(date).map((part) => [part.type, part.value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}
export const list = (value: string) =>
  value
    .split(/[、，,]/u)
    .map((entry) => entry.trim())
    .filter(Boolean)
