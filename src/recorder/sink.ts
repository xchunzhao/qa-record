import os from 'node:os';
import type { BrowserContext, Page } from 'playwright-core';

interface RecorderSink {
  actionAdded(page: Page, action: unknown, code: string): void;
  actionUpdated(page: Page, action: unknown, code: string): void;
  signalAdded(): void;
}

interface RecorderCapable {
  _enableRecorder(options: unknown, sink: RecorderSink): Promise<void>;
}

function stamp(): string {
  const d = new Date();
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
  );
}

const TS_RE = /\s*\/\/\s@\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}\s*$/;

/** 给一行代码追加 `// @HH:MM:SS.mmm` 时间戳，已有的先剥掉。 */
export function withTimestamp(line: string): string {
  return line.replace(TS_RE, '') + ` // @${stamp()}`;
}

/** 挂上 Playwright 内部的 recorder，把生成的代码 push 进传入的 actions 数组。 */
export async function attachRecorder(context: BrowserContext, actions: string[]): Promise<void> {
  const sink: RecorderSink = {
    actionAdded: (_page, _action, code) => {
      actions.push(withTimestamp(code));
    },
    actionUpdated: (_page, _action, code) => {
      const stamped = withTimestamp(code);
      if (actions.length) actions[actions.length - 1] = stamped;
      else actions.push(stamped);
    },
    signalAdded: () => {},
  };

  await (context as unknown as RecorderCapable)._enableRecorder(
    {
      language: 'javascript',
      mode: 'recording',
      recorderMode: 'api',
      launchOptions: {},
      contextOptions: {},
      handleSIGINT: false,
      omitCallTracking: true,
    },
    sink
  );
}

interface SpecMeta {
  caseId: string;
  baseURL: string;
  channel: string;
}

export function renderSpec(actions: string[], meta: SpecMeta): string {
  // recorder 生成的行自带 4 空格缩进（api mode 的固定行为），
  // keyboard 也走 4 空格保持一致。这里不再叠加缩进。
  // 同时把老 recorder 有时输出的 `const page = await context.newPage()` 剔掉——
  // 我们用的是 test fixture 里的 page。
  const body = actions
    .filter((line) => !/^\s*const\s+page\s*=\s*await\s+context\.newPage/.test(line))
    .join('\n');

  const spec =
    `import { test, expect } from '@playwright/test';\n\n` +
    `test('${meta.caseId}', async ({ page }) => {\n${body}\n});\n`;

  const header =
    `// test-case-id: ${meta.caseId}\n` +
    `// recorded-by: ${os.userInfo().username}\n` +
    `// recorded-at: ${new Date().toISOString()}\n` +
    `// baseURL: ${meta.baseURL}\n` +
    `// browser: ${meta.channel}\n\n`;

  return header + spec;
}
