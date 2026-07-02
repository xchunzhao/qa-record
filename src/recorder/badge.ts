import type { BrowserContext } from 'playwright-core';

/** 在页面右上角挂红标 + 给 title 加 [caseId] 前缀，方便 tester 一眼看出这是录制窗口。 */
export async function attachBadge(context: BrowserContext, caseId: string): Promise<void> {
  await context.addInitScript((name: string) => {
    try {
      const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
      if (desc && desc.get && desc.set) {
        Object.defineProperty(document, 'title', {
          get() {
            return `[${name}] ` + desc.get!.call(document);
          },
          set(v: string) {
            desc.set!.call(document, v);
          },
        });
      }
    } catch {
      /* ignore */
    }
    const inject = (): void => {
      if (document.getElementById('__qa_record_badge__')) return;
      const div = document.createElement('div');
      div.id = '__qa_record_badge__';
      div.textContent = '🎬 ' + name;
      div.style.cssText =
        'position:fixed;top:8px;right:8px;z-index:2147483647;background:#d00;color:#fff;padding:4px 10px;font:12px/1.4 -apple-system,sans-serif;border-radius:4px;pointer-events:none;box-shadow:0 2px 6px rgba(0,0,0,.3);';
      (document.body || document.documentElement).appendChild(div);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', inject);
    } else {
      inject();
    }
    setInterval(inject, 1000);
  }, caseId);
}
