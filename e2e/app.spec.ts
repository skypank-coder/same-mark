import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const results = (page: Page) => expect(page.getByRole('heading', { level: 1, name: /second look|consistent/ })).toBeVisible({ timeout: 30_000 })

async function accessible(page: Page) {
  await page.waitForTimeout(1200)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])
}

test('opening pair to finished record, with nothing sent elsewhere @phone', async ({ page, baseURL }) => {
  const outside: string[] = []
  const errors: string[] = []
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(baseURL!) && outside.push(r.url()))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('img', { name: /marker gave/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Same mark', exact: true }).click()
  await expect(page.getByText('A second marker agreed with you.')).toBeVisible()
  await page.getByRole('button', { name: 'Check this whole class' }).click()
  await results(page)
  await expect(page.getByText('could not start')).toHaveCount(0)

  await page.getByRole('button', { name: 'Start the second look' }).click()
  await expect(page.getByRole('img', { name: /You gave/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Same mark/ }).click()
  await expect(page.getByRole('img', { name: /You gave/ })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Save this mark' })).toBeDisabled()
  await page.getByLabel('Another mark').fill('9')
  await expect(page.getByText('Enter a mark from 0 to 5.')).toBeVisible()
  await page.getByRole('button', { name: '5', exact: true }).click()
  await page.getByRole('button', { name: 'Save this mark' }).click()
  await page.getByRole('button', { name: /Different marks/ }).click()
  await page.getByLabel(/What earns the higher mark/).fill('One explains more')
  await page.getByRole('button', { name: 'Keep both marks' }).click()
  await page.getByRole('button', { name: 'All marks' }).click()
  await page.getByRole('button', { name: 'See the record' }).click()
  await expect(page.getByRole('heading', { name: 'You changed one mark' })).toBeVisible()
  await expect(page.getByText('One explains more')).toBeVisible()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  expect(wide).toBe(false)
  expect(outside).toEqual([])
  expect(errors).toEqual([])
})

test('finds a planted slip in an uploaded file and downloads the corrected marks', async ({ page }) => {
  const same = ['Water turns into vapour when it is heated', 'The water becomes vapour because heat is added', 'Heating the water turns it into water vapour', 'Water changes to vapour as it gets hot', 'When heated, water becomes a vapour', 'The heat makes the water turn to vapour', 'It turns to vapour when the water heats up']
  const csv = ['Name,Question,Answer,Mark', ...same.map((a, i) => `Pupil ${i + 1},What is evaporation?,"${a}",${i === 3 ? 1 : 4}`), 'Pupil 8,What is evaporation?,,absent'].join('\n')
  await page.goto('/')
  await page.getByRole('button', { name: 'Check my marking' }).click()
  await page.getByLabel('CSV file with answers and marks').setInputFiles({ name: 'science.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByLabel('Marks you gave')).toHaveValue('3')
  await page.getByLabel('Marks are out of').fill('4')
  await page.getByRole('button', { name: 'Check these marks' }).click()
  await expect(page.getByRole('heading', { name: 'One mark needs a second look' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('1 row was left out')).toBeVisible()
  await page.getByRole('button', { name: 'Start the second look' }).click()
  await page.keyboard.press('s')
  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('button', { name: 'Save this mark' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the marks' }).click()])
  expect(download.suggestedFilename()).toBe('science-checked.csv')
  const lines = readFileSync(await download.path(), 'utf8').split(/\r?\n/)
  expect(lines.find((l) => l.startsWith('Pupil 4,'))).toMatch(/,4,1,4,yes$/)
  expect(lines.filter((l) => l.endsWith('yes'))).toHaveLength(1)
})

test('explains files it cannot use', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Check my marking' }).click()
  const file = page.getByLabel('CSV file with answers and marks')
  await file.setInputFiles({ name: 'marks.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') })
  await expect(page.getByRole('alert')).toContainText('then CSV')
  await page.getByLabel(/paste cells/).fill('only one column\nhello')
  await page.getByRole('button', { name: 'Read these cells' }).click()
  await expect(page.getByRole('alert')).toContainText('at least two columns')
})

test('notices the simulated tired marker, and back works', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Check my marking' }).click()
  await page.getByRole('button', { name: /tired marker/ }).click()
  await results(page)
  await expect(page.getByText('Yes, you got stricter.')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Bring in the answers you have marked' })).toBeVisible()
})

test('still shows a sample when the model cannot load, and says so', async ({ page }) => {
  await page.route('**/*.onnx', (r) => r.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Different marks' }).click()
  await page.getByRole('button', { name: 'Check this whole class' }).click()
  await results(page)
  await expect(page.getByText('The language model could not start in this browser')).toBeVisible()
})

test('every screen passes the accessibility scan @phone', async ({ page }) => {
  await page.goto('/')
  await accessible(page)
  await page.getByRole('button', { name: 'Same mark', exact: true }).click()
  await accessible(page)
  await page.getByRole('button', { name: 'Check this whole class' }).click()
  await results(page)
  await accessible(page)
  await page.getByRole('button', { name: 'Start the second look' }).click()
  await accessible(page)
  await page.getByRole('button', { name: /^Same mark/ }).click()
  await accessible(page)
  await page.getByRole('button', { name: 'How it was tested' }).click()
  await accessible(page)
  await page.getByRole('button', { name: 'Check my marking' }).click()
  await accessible(page)
})
