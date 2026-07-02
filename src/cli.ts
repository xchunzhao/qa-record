#!/usr/bin/env node
import { loadConfig, resolveAuthPath } from './config.js';
import { detectBrowser } from './browser.js';
import { doLogin, isLoggedIn } from './auth.js';
import { doRecord } from './record.js';

const args = process.argv.slice(2);
const relogin = args.includes('--relogin');
const caseId = args.find((a) => !a.startsWith('--'));

function usage(): void {
  console.log(`用法:
  qa-record <test-case-id>           开始录制（首次或登录失效会自动弹出登录）
  qa-record <test-case-id> --relogin 强制重新登录再录制
  qa-record login                    只登录，不录制

<test-case-id> 是你要录制的 test case 的 ID（例如 ADO/Jira 里的 case 编号），
录出来的脚本会保存为 tests/<test-case-id>.spec.ts
`);
}

async function main(): Promise<void> {
  if (!caseId) {
    usage();
    return;
  }

  const config = loadConfig();
  const authPath = resolveAuthPath(config);

  const browser = detectBrowser(config.channel);
  if (!browser) {
    console.error('❌ 没检测到 Chrome 或 Edge，请安装其中之一后重试。');
    process.exit(1);
  }

  if (config.channel && config.channel !== browser.channel) {
    console.error(
      `❌ qa.config.js 里指定了 channel: '${config.channel}'，但本机没找到对应浏览器。\n   实际找到的是 ${browser.label}。请把 channel 改成 '${browser.channel}'，或删掉这一行让自动探测。`
    );
    process.exit(1);
  }

  console.log(`使用浏览器: ${browser.label} (channel=${browser.channel})`);

  const deps = { config, browser, authPath };

  if (caseId === 'login') {
    await doLogin(deps);
    return;
  }
  if (relogin) {
    console.log('强制重新登录…');
    await doLogin(deps);
  } else if (!(await isLoggedIn(deps))) {
    const msg = require('node:fs').existsSync(authPath)
      ? '登录态已失效，需要重新登录。'
      : '首次使用，需要登录一次。';
    console.log(msg);
    await doLogin(deps);
  }

  await doRecord({ caseId, ...deps });
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
