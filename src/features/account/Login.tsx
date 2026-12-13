import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ApiError, student } from '../../shared/api'
import { useAction, useSession } from '../../shared/hooks'
import { safePath } from '../../shared/navigation'
import { BrandMark } from '../../shared/ui/BrandMark'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Header, Section } from '../../shared/ui/Layout'
import { Modal } from '../../shared/ui/Modal'
import { Segments } from '../../shared/ui/Segments'
import { ChallengeFields, PasswordField } from './AuthFields'
import { blankProof, type UsernameStatus, validPassword, validProof, validUsername } from './validation'

export function Login() {
  const [params] = useSearchParams()
  const returnTo = safePath(params.get('return_to'))
  const session = useSession()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [username, setUsername] = useState('')
  const [usernameLookup, setUsernameLookup] = useState<{ username: string; status: UsernameStatus }>()
  const [proof, setProof] = useState(blankProof)
  const [agreed, setAgreed] = useState(false)
  const [reading, setReading] = useState(false)
  const action = useAction()
  useEffect(() => {
    if (mode !== 'register' || !validUsername(username)) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setUsernameLookup({ username, status: 'checking' })
      void student
        .getJson<{ available: boolean }>(
          '/auth/username-availability?username=' + encodeURIComponent(username),
          { signal: controller.signal },
        )
        .then((result) => {
          if (!controller.signal.aborted) {
            setUsernameLookup({ username, status: result.available ? 'available' : 'taken' })
          }
        })
        .catch((error) => {
          if (controller.signal.aborted) return
          setUsernameLookup({
            username,
            status: error instanceof ApiError && error.code === 'invalid_username' ? 'invalid' : 'error',
          })
        })
    }, 400)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [mode, username])
  const usernameStatus: UsernameStatus =
    mode !== 'register' || !username
      ? 'idle'
      : !validUsername(username)
        ? 'invalid'
        : usernameLookup?.username === username
          ? usernameLookup.status
          : 'checking'
  if (session) return <Navigate to={returnTo} replace />
  const switchMode = (next: 'login' | 'register') => {
    if (mode === next) return
    setMode(next)
    setAccount('')
    setPassword('')
    setConfirmation('')
    setUsername('')
    setUsernameLookup(undefined)
    setProof(blankProof)
    setAgreed(false)
    action.clear()
  }
  const submit = () => {
    void action.run(async () => {
      if (mode === 'register' && password !== confirmation) throw new Error('两次输入的密码不一致')
      try {
        const result = await student.login(
          mode === 'register' ? '/auth/register' : '/auth/login',
          mode === 'register'
            ? {
                email: proof.contact,
                code: proof.code,
                challenge_id: proof.challenge_id,
                username,
                password,
                agreement_version: 'v1',
                return_to: returnTo,
              }
            : { account: account.trim(), password, return_to: returnTo },
        )
        navigate(safePath(result.return_to || returnTo), { replace: true })
      } catch (error) {
        if (mode === 'register' && error instanceof ApiError && error.code === 'username_unavailable') {
          setUsernameLookup({ username, status: 'taken' })
        }
        throw error
      }
    })
  }
  const loginReady = account.trim().length > 0 && password.length > 0
  const registerReady =
    validProof('email', proof) &&
    (usernameStatus === 'available' || usernameStatus === 'error') &&
    validPassword(password) &&
    password === confirmation &&
    agreed
  return (
    <>
      <Header title={mode === 'login' ? '登录' : '注册'} back={/^\/recruitments\/\d+$/.test(returnTo) ? returnTo : '/'} />
      <main className="page stack login-page">
        <Section className="auth-panel">
          <div className="auth-heading">
            <BrandMark />
            <div>
              <h2>校园找队友</h2>
              <p>{returnTo.startsWith('/publish') ? '登录后继续发布招募'
                : returnTo.startsWith('/recruitments/') ? '登录后回到这支队伍'
                : returnTo.startsWith('/messages') ? '登录后查看通知与私聊'
                : '管理你的队伍、申请与消息'}</p>
            </div>
          </div>
          <Segments
            label="登录或注册"
            value={mode}
            onChange={(value) => switchMode(value === 'register' ? 'register' : 'login')}
            options={[
              ['login', '登录'],
              ['register', '注册'],
            ]}
          />
          <form
            className="form-grid login-form"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            {mode === 'login' ? (
              <>
                <Field label="用户名或邮箱" required>
                  <input
                    autoComplete="username"
                    maxLength={254}
                    value={account}
                    onChange={(event) => setAccount(event.target.value)}
                    placeholder="用户名或邮箱"
                  />
                </Field>
                <PasswordField
                  label="密码"
                  value={password}
                  onChange={setPassword}
                  autoComplete="current-password"
                />
              </>
            ) : (
              <>
                <ChallengeFields
                  channel="email"
                  purpose="register"
                  proof={proof}
                  onChange={setProof}
                  sendInline
                />
                <Field label="用户名" required>
                  <input
                    autoComplete="username"
                    minLength={3}
                    maxLength={20}
                    value={username}
                    onChange={(event) => {
                      const next = event.target.value.trim()
                      setUsername(next)
                      if (usernameLookup && usernameLookup.username !== next) setUsernameLookup(undefined)
                    }}
                    placeholder="3–20 位，以字母开头"
                  />
                </Field>
                <small
                  aria-live="polite"
                  className={
                    usernameStatus === 'taken' || usernameStatus === 'invalid'
                      ? 'field-error'
                      : usernameStatus === 'available'
                        ? 'field-success'
                        : 'muted'
                  }
                >
                  {usernameStatus === 'checking'
                    ? '正在检查用户名…'
                    : usernameStatus === 'available'
                      ? '用户名可用'
                      : usernameStatus === 'taken'
                        ? '该用户名已被使用，请换一个'
                        : usernameStatus === 'invalid'
                          ? '用户名需为 3–20 位，以字母开头，仅含字母、数字或下划线'
                          : usernameStatus === 'error'
                            ? '暂时无法检查用户名，提交时会再次校验'
                            : '可使用字母、数字和下划线，登录时不区分大小写。'}
                </small>
                <PasswordField
                  label="密码（8–72 位）"
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  minLength={8}
                />
                <PasswordField
                  label="确认密码"
                  value={confirmation}
                  onChange={setConfirmation}
                  autoComplete="new-password"
                  minLength={8}
                />
                {confirmation.length > 0 && password !== confirmation && (
                  <small className="field-error">两次输入的密码不一致</small>
                )}
                <label className="check-label">
                  <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                  我已阅读并同意账号与隐私说明
                </label>
                <button className="link-button accent" type="button" onClick={() => setReading(true)}>
                  阅读账号与隐私说明
                </button>
              </>
            )}
            <Failure error={action.error} />
            <button
              className="button primary"
              disabled={action.busy || (mode === 'login' ? !loginReady : !registerReady)}
            >
              {action.busy ? (mode === 'login' ? '登录中…' : '注册中…') : mode === 'login' ? '登录' : '注册并登录'}
            </button>
          </form>
        </Section>
        <Link className="link-button" to="/account-appeal">
          账号受限申诉
        </Link>
        {reading && (
          <Modal title="账号与隐私说明" onClose={() => setReading(false)}>
            <p>
              邮箱用于注册验证、登录和安全验证；用户名和密码用于后续登录，请妥善保管。手机号可在注册后绑定，用于安全验证。公开资料展示昵称和已授权展示的校园身份信息。请勿在公开招募填写邮箱、手机号、学号、真实姓名或联系二维码。
            </p>
            <p>
              校园认证材料用于人工审核。联系方式由发起人设置，仅在具备查看权限的队伍成员中开放。账号设置提供邮箱、手机号的绑定与换绑及注销申请入口。
            </p>
          </Modal>
        )}
      </main>
    </>
  )
}
