import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { CHROMIUM_ARGS, IGNORE_DEFAULT_ARGS } from './browser.js';
import { GLOBAL_DIR } from './config.js';
import { attachBadge } from './recorder/badge.js';
import { attachKeyboard } from './recorder/keyboard.js';
import { attachRecorder, renderSpec } from './recorder/sink.js';
import { trackPages } from './util/wait-closed.js';
import type { Config, DetectedBrowser } from './types.js';

interface RecordDeps {
  caseId: string;
  config: Config;
  browser: DetectedBrowser;
  authPath: string;
}

export async function doRecord({ caseId, config, browser, authPath }: RecordDeps): Promise<void> {
  const outDir = path.join(GLOBAL_DIR, 'tests');
  fs.mkdirSync(outDir, { recursive: true });

  const fileStamp = (() => {
    const d = new Date();
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  })();
  let output = path.join(outDir, `${caseId}-${fileStamp}.spec.ts`);
  // 双保险：秒级戳天然不撞；万一撞了自动加 -2/-3，绝不覆盖
  if (fs.existsSync(output)) {
    for (let i = 2; i < 1000; i++) {
      const candidate = path.join(outDir, `${caseId}-${fileStamp}-${i}.spec.ts`);
      if (!fs.existsSync(candidate)) {
        output = candidate;
        break;
      }
    }
  }

  console.log(`\n🎬 开始录制 test case: ${caseId}`);
  console.log(`   浏览器打开即已登录，请开始操作。关闭浏览器 = 结束录制。`);
  console.log(`   脚本会保存到: ${output}\n`);

  const channel = browser.channel;
  const executablePath = browser.executablePath;

  const b = await chromium.launch({
    channel,
    executablePath,
    headless: false,
    args: CHROMIUM_ARGS,
    ignoreDefaultArgs: IGNORE_DEFAULT_ARGS,
  });
  const context = await b.newContext({
    viewport: null,
    storageState: fs.existsSync(authPath) ? authPath : undefined,
  });

  // Playwright launch 会强制走 CDP setDownloadBehavior=allowAndName，把下载塞进
  // 临时目录、用 GUID 命名——浏览器下载栏显示的 UUID 改不掉（Playwright 官方行为）。
  // 我们能做的：监听 download 事件把文件另存到 ~/Downloads 用真实文件名，并在
  // 终端打印路径告诉用户去哪儿开。下载栏里 "Open file" 依旧打不开，认了。
  const downloadsDir = path.join(os.homedir(), 'Downloads');
  fs.mkdirSync(downloadsDir, { recursive: true });
  const uniqueTarget = (name: string): string => {
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    let candidate = path.join(downloadsDir, name);
    for (let i = 1; fs.existsSync(candidate); i++) {
      candidate = path.join(downloadsDir, `${base} (${i})${ext}`);
    }
    return candidate;
  };
  context.on('page', (p) => {
    p.on('download', async (dl) => {
      try {
        const target = uniqueTarget(dl.suggestedFilename());
        await dl.saveAs(target);
        console.log(`\n📥 已下载: ${target}`);
      } catch {
        /* 页面被关或下载被取消，忽略 */
      }
    });
  });

  await attachBadge(context, caseId);
  const actions: string[] = [];
  await attachKeyboard(context, actions);
  await attachRecorder(context, actions);

  const tracker = trackPages(context);
  const page = await context.newPage();
  tracker.add(page);
  await page.goto(config.baseURL);

  await tracker.wait();
  try {
    await b.close();
  } catch {
    /* ignore */
  }

  const spec = renderSpec(actions, { caseId, baseURL: config.baseURL, channel });
  fs.writeFileSync(output, spec, { flag: 'wx' });

  console.log(`\n✅ 完成！交付这个文件（把它发给开发）：`);
  console.log(`   ${output}`);
}
