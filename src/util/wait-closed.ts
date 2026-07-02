import type { BrowserContext, Page } from 'playwright-core';

/**
 * 跟踪 context 里的所有 page（包括调用后新开的 popup/tab），全关闭才 resolve。
 * 返回 { wait, dispose }：立刻调用以尽早注册 'page' 监听器，避免漏跟随后打开的 tab。
 */
export function trackPages(context: BrowserContext): {
  wait: () => Promise<void>;
  add: (p: Page) => void;
} {
  const tracked = new Set<Page>();
  context.on('page', (p) => tracked.add(p));

  const anyAlive = (): boolean => Array.from(tracked).some((p) => !p.isClosed());

  return {
    add: (p) => tracked.add(p),
    wait: () =>
      new Promise((resolve) => {
        let done = false;
        // 给初始 page 一点时间打开，避免 tracked 还空就退
        let grace = 5;
        const finish = (): void => {
          if (done) return;
          done = true;
          clearInterval(poll);
          resolve();
        };
        const poll = setInterval(() => {
          try {
            if (tracked.size === 0) {
              if (grace-- > 0) return;
              return finish();
            }
            if (!anyAlive()) finish();
          } catch {
            finish();
          }
        }, 1000);
      }),
  };
}

