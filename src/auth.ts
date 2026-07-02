import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import type { BrowserContext } from 'playwright-core';
import type { CapturedState, Config, DetectedBrowser } from './types.js';
import { IGNORE_DEFAULT_ARGS } from './browser.js';
import { trackPages } from './util/wait-closed.js';

interface AuthDeps {
  config: Config;
  browser: DetectedBrowser;
  authPath: string;
}

/** 用 launchPersistentContext + 手动抓 cookies/localStorage，绕开 storageState() 触发的闪屏。 */
export async function doLogin({ config, browser, authPath }: AuthDeps): Promise<void> {
  console.log('\n👉 浏览器正在打开，请登录后关闭浏览器。\n');

  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-record-login-'));
  const context = await chromium.launchPersistentContext(tmpProfile, {
    channel: browser.channel,
    executablePath: browser.executablePath,
    headless: false,
    viewport: null,
    ignoreDefaultArgs: IGNORE_DEFAULT_ARGS,
  });
  const page = context.pages()[0] || (await context.newPage());
  const tracker = trackPages(context);
  tracker.add(page);
  await page.goto(config.baseURL);

  let captured = { value: null as CapturedState | null };
  const capture = async (): Promise<void> => {
    try {
      const cookies = await context.cookies();
      const originsMap = new Map<string, CapturedState['origins'][number]>();
      for (const p of context.pages()) {
        try {
          const url = p.url();
          if (!url || url === 'about:blank') continue;
          const origin = new URL(url).origin;
          if (originsMap.has(origin)) continue;
          const localStorage = await p.evaluate(() => {
            const out: { name: string; value: string }[] = [];
            for (let i = 0; i < window.localStorage.length; i++) {
              const name = window.localStorage.key(i)!;
              out.push({ name, value: window.localStorage.getItem(name)! });
            }
            return out;
          });
          originsMap.set(origin, { origin, localStorage });
        } catch {
          /* ignore */
        }
      }
      captured.value = { cookies, origins: Array.from(originsMap.values()) };
    } catch {
      /* ignore */
    }
  };

  let closed = false;
  (async () => {
    while (!closed) {
      await new Promise((r) => setTimeout(r, 3000));
      if (closed) break;
      await capture();
    }
  })();

  await tracker.wait();
  closed = true;

  try {
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  } catch {
    /* ignore */
  }

  const final = captured.value;
  if (!final || !final.cookies || final.cookies.length === 0) {
    console.error('❌ 登录未完成，未拿到登录态。请重试并确保完成登录后再关闭浏览器。');
    process.exit(1);
  }
  fs.writeFileSync(authPath, JSON.stringify(final, null, 2));
  const lsCount = final.origins.reduce((s, o) => s + o.localStorage.length, 0);
  console.log(`✅ 登录已保存（${final.cookies.length} cookies, ${lsCount} localStorage 项）\n`);
}

export async function isLoggedIn({ config, browser, authPath }: AuthDeps): Promise<boolean> {
  if (!fs.existsSync(authPath)) return false;
  if (!config.loginCheck) return true;

  const b = await chromium.launch({
    channel: browser.channel,
    executablePath: browser.executablePath,
    headless: true,
  });
  const ctx: BrowserContext = await b.newContext({ storageState: authPath });
  const page = await ctx.newPage();
  let ok = false;
  try {
    await page.goto(config.baseURL, { waitUntil: 'domcontentloaded', timeout: 15000 });
    const c = config.loginCheck;
    if (c.urlIncludes) ok = !page.url().includes(c.urlIncludes);
    else if (c.selector) ok = (await page.locator(c.selector).count()) > 0;
    else ok = true;
  } catch {
    ok = false;
  }
  await b.close();
  return ok;
}
