// Drives the Google Play Console in a Chrome that the owner has signed in to once.
// Chrome is started with --remote-debugging-port (see start-chrome.ps1); we attach over CDP, so Google never sees a
// scripted login — it is the owner's own browser session.
import { chromium } from 'playwright-core';

export const CONFIG = {
  cdp: process.env.PLAY_CDP ?? 'http://127.0.0.1:9222',
  developerId: process.env.PLAY_DEVELOPER_ID ?? '9099042294778841701',
  appId: process.env.PLAY_APP_ID ?? '4974438415704620135',
  list: process.env.PLAY_TESTER_LIST ?? 'Testers',
};

const BASE = 'https://play.google.com/console/u/0/developers';
export const appUrl = (path) => `${BASE}/${CONFIG.developerId}/app/${CONFIG.appId}/${path}`;
export const testersUrl = () => appUrl('tracks/internal-testing?tab=testers');

const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function cleanEmails(input) {
  const out = [];
  for (const raw of input) {
    const e = String(raw).trim().toLowerCase();
    if (!EMAIL.test(e)) throw new Error(`Not a valid email address: "${raw}"`);
    if (!out.includes(e)) out.push(e);
  }
  if (!out.length) throw new Error('Give at least one email address');
  return out;
}

/** Runs fn(page) in a fresh tab of the attached Chrome, and always closes the tab afterwards. */
export async function withPage(fn) {
  let browser;
  try {
    browser = await chromium.connectOverCDP(CONFIG.cdp);
  } catch {
    throw new Error(
      `Cannot reach Chrome at ${CONFIG.cdp}. Run "npm run chrome" in tools/play-mcp (start-chrome.ps1), sign in to the Play Console once, then retry.`,
    );
  }
  const context = browser.contexts()[0] ?? (await browser.newContext());
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  try {
    return await fn(page);
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {}); // only drops our connection; Chrome stays open
  }
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  if (/accounts\.google\.com/.test(page.url())) {
    throw new Error('Chrome is not signed in to Google. Sign in once in the window that start-chrome.ps1 opened.');
  }
}

/** Opens the Internal-testing → Testers tab and returns [{name, users}] for the email lists. */
async function readLists(page) {
  await open(page, testersUrl());
  await page.getByText('List name').first().waitFor();
  const lists = [];
  for (const row of await page.locator('[role=row]').all()) {
    const lines = (await row.innerText()).split('\n').map((t) => t.trim()).filter(Boolean);
    if (lines.length >= 2 && /^\d+$/.test(lines[1])) lists.push({ name: lines[0], users: Number(lines[1]) });
  }
  return lists;
}

async function openList(page, name) {
  const lists = await readLists(page);
  if (!lists.some((l) => l.name === name)) {
    throw new Error(`No email list called "${name}". Lists: ${lists.map((l) => l.name).join(', ') || 'none'}`);
  }
  await page.getByRole('button', { name: `Edit email list ${name}`, exact: true }).first().click();
  await page.getByText('Edit email list').first().waitFor();
}

async function addressesInDialog(page) {
  const labels = await page.getByRole('button', { name: /^Remove email address / }).evaluateAll((els) =>
    els.map((e) => e.getAttribute('aria-label') ?? ''),
  );
  return labels.map((l) => l.replace('Remove email address ', '').trim().toLowerCase());
}

async function saveDialog(page) {
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).last().click();
  await page.getByText('Edit email list').first().waitFor({ state: 'hidden' });
}

export async function status() {
  return withPage(async (page) => {
    await open(page, testersUrl());
    const title = await page.title();
    return { signedIn: true, page: title, app: CONFIG.appId, developer: CONFIG.developerId };
  });
}

export async function listTesters(listName = CONFIG.list) {
  return withPage(async (page) => {
    const lists = await readLists(page);
    await openList(page, listName);
    const emails = await addressesInDialog(page);
    await page.getByRole('button', { name: 'Close' }).first().click().catch(() => {});
    return { list: listName, count: emails.length, emails, allLists: lists };
  });
}

export async function addTesters(emails, listName = CONFIG.list) {
  const wanted = cleanEmails(emails);
  return withPage(async (page) => {
    await openList(page, listName);
    const before = await addressesInDialog(page);
    const fresh = wanted.filter((e) => !before.includes(e));
    if (!fresh.length) return { list: listName, added: [], alreadyThere: wanted, emails: before };
    const field = page.getByLabel('Add email addresses');
    await field.click();
    await field.fill(fresh.join(', '));
    await field.press('Enter');
    await saveDialog(page);
    const after = (await listTesters(listName)).emails;
    const missing = fresh.filter((e) => !after.includes(e));
    if (missing.length) throw new Error(`Saved, but these are not in the list afterwards: ${missing.join(', ')}`);
    return { list: listName, added: fresh, alreadyThere: wanted.filter((e) => before.includes(e)), emails: after };
  });
}

export async function removeTesters(emails, listName = CONFIG.list) {
  const wanted = cleanEmails(emails);
  return withPage(async (page) => {
    await openList(page, listName);
    const before = await addressesInDialog(page);
    const present = wanted.filter((e) => before.includes(e));
    if (present.length >= before.length) {
      throw new Error('A list must keep at least one address. Delete the list in the Console instead.');
    }
    for (const e of present) await page.getByRole('button', { name: `Remove email address ${e}`, exact: true }).click();
    if (present.length) await saveDialog(page);
    const after = present.length ? (await listTesters(listName)).emails : before;
    return { list: listName, removed: present, notFound: wanted.filter((e) => !before.includes(e)), emails: after };
  });
}

export async function joinLink() {
  return withPage(async (page) => {
    await open(page, testersUrl());
    const label = await page.getByRole('button', { name: /^Copy link:/ }).first().getAttribute('aria-label');
    return { link: (label ?? '').replace(/^Copy link:\s*/, '') };
  });
}
