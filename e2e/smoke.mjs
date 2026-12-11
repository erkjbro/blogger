// Real-browser smoke test against the running stack: `make up && make e2e`.
// Creates and then deletes one blog as the seeded demo user.
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://host.docker.internal:8080';
const out = [];
const log = (ok, msg) => out.push(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
const check = async (msg, fn) => {
  try {
    await fn();
    log(true, msg);
  } catch (e) {
    log(false, `${msg}: ${e.message.split('\n')[0]}`);
  }
};

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));

await check('home renders with tab title', async () => {
  await page.goto(BASE + '/');
  await page.getByRole('heading', { name: 'Verbose Octo Blog' }).waitFor();
  const t = await page.title();
  if (t !== 'Home | VOB') throw new Error(`title was ${t}`);
});

await check('Roboto font loaded (self-hosted, CSP allows it)', async () => {
  await page.evaluate(() => document.fonts.ready);
  const ok = await page.evaluate(() => document.fonts.check('16px Roboto'));
  if (!ok) throw new Error('Roboto not available');
});

await check('blog list shows seeded posts', async () => {
  await page.getByRole('link', { name: 'Read the blogs' }).click();
  await page.getByText('What is next').waitFor();
  const n = await page.locator('ul li article').count();
  if (n !== 10) throw new Error(`expected 10 cards, got ${n}`);
});

await check('protected route redirects to login', async () => {
  await page.goto(BASE + '/blogs/new');
  await page.waitForURL(/\/login\?next=%2Fblogs%2Fnew/);
});

await check('login with seeded demo account returns to /blogs/new', async () => {
  await page.getByLabel('Email').fill('demo@vob.local');
  await page.getByLabel('Password').fill('demo1234');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('heading', { name: 'Write a new blog' }).waitFor();
});

await check('session cookie is httpOnly (not visible to JS)', async () => {
  const visible = await page.evaluate(() => document.cookie);
  const cookies = await page.context().cookies();
  const s = cookies.find((c) => c.name === 'vob_session');
  if (!s || !s.httpOnly || visible.includes('vob_session')) throw new Error(JSON.stringify(s));
});

let blogUrl;
await check('publish a blog', async () => {
  await page.getByLabel('Title').fill('Browser smoke test');
  await page.getByLabel('Content').fill('Line one.\n\nLine three, after a blank line.');
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'Browser smoke test' }).waitFor();
  await page.getByText('Blog published.').waitFor();
  blogUrl = page.url();
});

await check('session survives a full reload', async () => {
  await page.reload();
  await page.getByRole('button', { name: 'Delete blog' }).waitFor();
});

await check('delete asks in a real modal <dialog>, Escape cancels', async () => {
  await page.getByRole('button', { name: 'Delete blog' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this blog?' });
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
});

await check('confirming deletes and returns to the list', async () => {
  await page.getByRole('button', { name: 'Delete blog' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.waitForURL(/\/blogs$/);
  await page.getByText('Blog deleted.').waitFor();
  await page.goto(blogUrl);
  await page.getByText("That blog doesn't exist or has been deleted.").waitFor();
});

await check('author profile lists their posts', async () => {
  await page.goto(BASE + '/users/00000000-0000-4000-8000-000000000003');
  await page.getByText("Sam Reader hasn't published anything yet.").waitFor();
});

await check('log out', async () => {
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('link', { name: 'Log in' }).waitFor();
});

await check('no console errors or CSP violations', async () => {
  // 401 (signed-out /me) and 404 (the deleted blog) responses are expected.
  const real = consoleErrors.filter((e) => !/status of 40[14]/.test(e));
  if (real.length) throw new Error(real.join(' | '));
});

await browser.close();
console.log(out.join('\n'));
process.exit(out.some((l) => l.startsWith('FAIL')) ? 1 : 0);
