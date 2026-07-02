import type { BrowserContext } from 'playwright-core';
import { withTimestamp } from './sink.js';

/**
 * 捕获 Playwright recorder 漏掉的键盘操作（Enter/Esc/箭头/Tab/组合键等），
 * 追加为 `await page.keyboard.press('...')`。
 *
 * 落在 input/textarea/contentEditable 上的普通字符键让 recorder 自己合并成 fill(),
 * 只有特殊键或带修饰键才拦下来。
 */
export async function attachKeyboard(
  context: BrowserContext,
  actions: string[]
): Promise<void> {
  await context.exposeBinding('__qaKeyPress', (_src, combo: string) => {
    actions.push(withTimestamp(`    await page.keyboard.press('${combo}');`));
  });

  await context.addInitScript(() => {
    window.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        const t = e.target as HTMLElement | null;
        const isTypingTarget =
          !!t &&
          (t.tagName === 'INPUT' ||
            t.tagName === 'TEXTAREA' ||
            (t as HTMLElement).isContentEditable);
        const isModifierCombo = e.ctrlKey || e.metaKey || e.altKey;
        const isSpecialKey = e.key.length > 1;
        if (isTypingTarget && !isModifierCombo && !isSpecialKey) return;
        if (['Control', 'Meta', 'Alt', 'Shift'].includes(e.key)) return;

        const parts: string[] = [];
        if (e.ctrlKey) parts.push('Control');
        if (e.metaKey) parts.push('Meta');
        if (e.altKey) parts.push('Alt');
        if (e.shiftKey) parts.push('Shift');
        parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);

        const w = window as unknown as { __qaKeyPress?: (c: string) => void };
        w.__qaKeyPress?.(parts.join('+'));
      },
      true
    );
  });
}
