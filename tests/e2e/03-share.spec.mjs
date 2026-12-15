import { test, expect, button, link, dialog, password } from './fixture.mjs'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'

async function poster(page, id, hidden) {
  await page.goto('/recruitments/' + id)
  await button(page, '分享').click()
  const panel = dialog(page)
  const url = await panel.getByLabel('分享链接').inputValue()
  expect(url).toBe(page.url())
  const text = await panel.getByLabel('群聊文案').inputValue()
  expect(text).not.toContain('campus-team')
  expect(text).not.toContain('学校运动场')
  if (hidden) expect(text).toBe('麓伴 · 组队邀请\n' + url)
  else expect(text).toContain('已招满')
  await button(panel, '生成海报').click()
  const image = panel.getByAltText('麓伴组队邀请海报')
  await expect(image).toBeVisible()
  const data = await image.getAttribute('src')
  const png = PNG.sync.read(Buffer.from(data.split(',')[1], 'base64'))
  expect(png.height).toBeGreaterThan(png.width)
  const result = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
  expect(result?.data).toBe(url)
  await expect(link(panel, '下载 PNG')).toHaveAttribute('href', data)
  return url
}

test('03 公开与受限海报可解码，换设备通过认证后自行报名', async ({ app }) => {
  const tomorrow = new Date(Date.now() + 48 * 3600000)
  tomorrow.setUTCHours(15, 30, 0, 0)
  const open = await app.publish({
    title: '青年同学周末跨日场地联谊活动一起参加足球训练'.repeat(2).slice(0, 40),
    visibility: 'PUBLIC',
    time_type: 'FIXED',
    start_at: tomorrow.toISOString(),
    end_at: new Date(+tomorrow + 2 * 3600000).toISOString(),
    deadline: new Date(+tomorrow - 3600000).toISOString(),
    join_mode: 'DIRECT',
  })
  await app.api(3, '/recruitments/' + open.id + '/join', { version: 1 })
  const hidden = await app.publish({ title: '仅限校内的摄影采风活动' })
  const owner = await app.page(1)
  await poster(owner, open.id, false)
  const url = await poster(owner, hidden.id, true)
  const student = await app.page(null, true)
  await student.goto(url)
  await expect(student.getByText(hidden.title)).toHaveCount(0)
  await link(student, '登录后继续').click()
  await button(student, '注册').click()
  const email = 'campusnew@example.test'
  await student.locator('input[type=email]').fill(email)
  await button(student, '获取验证码').click()
  await expect.poll(async () => !!(await app.mail()).proofs[email]).toBe(true)
  await student.locator('[autocomplete=one-time-code]').fill((await app.mail()).proofs[email])
  await student.locator('[autocomplete=username]').fill('campusnew')
  for (const field of await student.locator('[autocomplete=new-password]').all()) await field.fill(password)
  await student.locator('input[type=checkbox]').check()
  await button(student, '注册并登录').click()
  await expect(student).toHaveURL(url)
  await button(student, '认证后继续').click()
  await expect(student.getByText(/待继续招募 · 1/)).toBeVisible()
  await button(student, '填写认证申请').click()
  await student.locator('form select').nth(0).selectOption({ label: '麓山大学' })
  await student.locator('form select').nth(1).selectOption({ label: '本部' })
  await student.locator('[name=name]').fill('校园同学')
  await student.locator('[name=student_no]').fill('T202601')
  const sample = new PNG({ width: 320, height: 240 })
  sample.data.fill(250)
  await student
    .locator('input[type=file]')
    .setInputFiles({ name: 'test-paper.png', mimeType: 'image/png', buffer: PNG.sync.write(sample) })
  await student.getByLabel(/人工审核/).check()
  await expect(student.getByLabel('移除图片 1')).toBeVisible()
  await button(student, '提交审核').click()
  await expect(student.getByText('校园身份审核中')).toBeVisible()
  const verification = await app.row("select id,user_id from verifications where status='PENDING'")
  await student.close()
  const admin = await app.page('reviewer1')
  await admin.goto('/admin/verification-requests/' + verification.id)
  await button(admin, '通过审核').click()
  await button(admin, '确认提交').click()
  await expect
    .poll(
      async () => (await app.row('select status from verifications where id=$1', [verification.id])).status,
    )
    .toBe('APPROVED')
  const again = await app.page()
  await again.goto('/login?return_to=%2Fmessages')
  await again.getByPlaceholder('用户名或邮箱').fill(email)
  await again.locator('[autocomplete=current-password]').fill(password)
  await again.locator('form button.primary').click()
  await button(again, '继续查看招募').click()
  await expect(again).toHaveURL(url)
  await expect(button(again, '申请加入')).toBeVisible()
  expect(await app.rows('select id from applications where recruitment_id=$1', [hidden.id])).toHaveLength(0)
  await button(again, '申请加入').click()
  await dialog(again).locator('[name=message]').fill('周末可以参加这次活动')
  await button(again, '确认申请').click()
  await expect(again.getByText(/申请已提交/)).toBeVisible()
  expect(await app.rows('select id from applications where user_id=$1', [verification.user_id])).toHaveLength(
    1,
  )
  expect(await app.rows('select * from resume_intents')).toHaveLength(0)
})

test('03 下架链接与不可见招募不泄露字段，账号隔离并自动过期', async ({ app }) => {
  const team = await app.publish()
  const page = await app.page(7)
  const path = '/recruitments/' + team.id
  await page.goto(path)
  await button(page, '认证后继续').click()
  await expect(page.getByText(/待继续招募 · 1/)).toBeVisible()
  await app.api(7, '/me/resumes/' + team.id, {}, 'PUT')
  expect(await app.api(3, '/me/resumes')).toHaveLength(0)
  await app.rows("update recruitments set moderation_status='HIDDEN'")
  await link(page, '继续查看招募').click()
  await expect(page.getByText('暂时无法查看招募')).toBeVisible()
  await expect(page.getByText(team.title)).toHaveCount(0)
  await app.api(1, path + '/share', undefined, 'GET', 404)
  await app.rows("update resume_intents set expires_at=now()-interval '1 second'")
  await app.jobs()
  expect(await app.rows('select * from resume_intents')).toHaveLength(0)
})
