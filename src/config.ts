import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import type { Config } from './types.js';

export const GLOBAL_DIR = path.join(os.homedir(), '.qa-record');
export const GLOBAL_CONFIG = path.join(GLOBAL_DIR, 'qa.config.js');
export const LOCAL_CONFIG = path.resolve(process.cwd(), 'qa.config.js');
export const LOCAL_EXAMPLE = path.resolve(process.cwd(), 'qa.config.example.js');

const SEED = `// qa-record 全局配置。所有 test case 录制默认读这里。
// 只需把 baseURL 改成你要测的地址即可。
module.exports = {
  baseURL: 'https://your-app.com',

  // 打开 baseURL 后如果被跳到含这个字符串的 URL，认为登录态失效，会重新弹登录
  loginCheck: { urlIncludes: '/login' },

  // storageState: './auth.json',   // 登录态保存位置，默认放本目录下
  // channel: 'chrome',              // 强制用某个浏览器；不填自动检测 chrome/edge
};
`;

function seedGlobalConfig(): void {
  fs.mkdirSync(GLOBAL_DIR, { recursive: true });
  fs.writeFileSync(GLOBAL_CONFIG, SEED);
}

export function loadConfig(): Config {
  // 项目本地配置优先
  if (fs.existsSync(LOCAL_CONFIG)) return require(LOCAL_CONFIG) as Config;
  if (fs.existsSync(LOCAL_EXAMPLE) && !fs.existsSync(LOCAL_CONFIG)) {
    fs.copyFileSync(LOCAL_EXAMPLE, LOCAL_CONFIG);
    console.log(`\nℹ️  已从 qa.config.example.js 生成 ${LOCAL_CONFIG}`);
    console.log('   请检查并修改 baseURL 后重新运行\n');
    process.exit(0);
  }
  if (fs.existsSync(GLOBAL_CONFIG)) return require(GLOBAL_CONFIG) as Config;

  seedGlobalConfig();
  console.log('');
  console.log('ℹ️  首次运行，已生成全局配置文件：');
  console.log(`   ${GLOBAL_CONFIG}`);
  console.log('');
  console.log('请用文本编辑器打开它，把 baseURL 改成你要测的地址，然后重跑本命令。');
  console.log('');
  process.exit(0);
}

export function resolveAuthPath(config: Config): string {
  const authPath = path.resolve(GLOBAL_DIR, config.storageState || 'auth.json');
  fs.mkdirSync(path.dirname(authPath), { recursive: true });
  return authPath;
}
