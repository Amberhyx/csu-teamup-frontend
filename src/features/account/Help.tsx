import { Link } from 'react-router'
import { useResource, useSession } from '../../shared/hooks'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Header, Section } from '../../shared/ui/Layout'
import { FeedbackEntry } from '../feedback/FeedbackEntry'

export function Help() {
  const state = useResource<{ review_hours: string; appeal_help: string }>('/help')
  const session = useSession()
  return (
    <>
      <Header title="帮助与反馈" back="/me" />
      <main className="page stack">
        <Section title="意见反馈">
          <p>遇到问题或有改进建议，可以用文字或图片告诉我们。</p>
          <div className="inline wrap feedback-links">
            <FeedbackEntry />
            {session && <Link className="button" to="/me/feedback">我的反馈</Link>}
          </div>
        </Section>
        <Failure error={state.error} retry={state.reload} />
        {state.loading && <Skeleton count={1} />}
        {state.data && (
          <Section title="审核与申诉">
            <p>审核时段 {state.data.review_hours || '请关注站内消息'}</p>
            {state.data.appeal_help && <p>{state.data.appeal_help}</p>}
          </Section>
        )}
        <Section title="常见问题">
          <p>公开招募可直接浏览。发布或加入队伍需要通过校园认证。</p>
          <p>加入后可在招募详情查看发起人设置的联系方式，活动结束或取消后会关闭联系入口。</p>
        </Section>
        <Link className="button" to={session ? '/me/appeals' : '/account-appeal'}>
          {session ? '查看我的申诉' : '账号受限申诉'}
        </Link>
      </main>
    </>
  )
}
