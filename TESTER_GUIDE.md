# qa-record 使用指南（给 Tester）

一条命令录制 test case，全程只需在浏览器里操作，无需写代码。

---

## 一、安装（只做一次）

### Windows

打开 **PowerShell**，粘贴运行：

```powershell
iex (irm https://raw.githubusercontent.com/xchunzhao/praestoclaw-installer-staging/qa-record/installer.ps1)
```

> 如果提示脚本被禁用，先跑一次这个再重试：
> ```powershell
> Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
> ```

### macOS

打开**终端**，粘贴运行：

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/xchunzhao/praestoclaw-installer-staging/qa-record/installer.sh)"
```

### 安装过程

脚本会自动：
1. 检查/安装 Node.js
2. 下载 qa-record
3. 让你**选环境**：
   ```
   [5] 选择要测试的环境

     1) staging       https://staging.societas.microsoft.com
     2) production    https://societas.microsoft.com
     3) dev           https://dev.societas.microsoft.com

   请输入序号 [1]:
   ```
   输入 1/2/3 回车即可，默认 staging。

装完新开一个终端窗口才能生效。

---

## 二、录制 Test Case

### 一条命令

```
qa-record <test-case-id>
```

例如：
```
qa-record 123456
qa-record TC-4567
```

`<test-case-id>` 就是你要录制的 test case 的编号（TEST PLAN ID）。

### 首次运行会引导你登录

1. **浏览器自动弹出** → 打开被测应用
2. **手动完成登录**（账号、密码、SSO、MFA 都正常走）
3. 登录成功、看到应用首页后，**关闭浏览器窗口**
4. 终端提示 `✅ 登录已保存`，之后录制**无需再登**

### 开始录制

登录后浏览器**再次自动弹出**，此时**已登录**。

- 像平时测试一样在浏览器里操作：点按钮、填表单、切页面……
- **右上角红色标签** `🎬 <test-case-id>` 标识这是录制窗口
- 每一步操作会被自动记录
- 操作完成后，**关闭浏览器窗口**结束录制

### 交付

录制完成后终端显示：
```
✅ 完成！交付这个文件（把它发给开发）：
   C:\Users\你\.qa-record\tests\123456.spec.ts   (Windows)
   /Users/你/.qa-record/tests/123456.spec.ts     (Mac)
```

**把这个 `.spec.ts` 文件发给开发**（Teams / 邮件 / PR 都行）。就完了。

---

## 三、常见问题

### Q1：登录过期了怎么办

工具会自动检测。如果发现登录失效，会自动重新弹登录窗口。

想强制重新登录（比如换账号）：
```
qa-record <test-case-id> --relogin
```

### Q2：能同时录多个 case 吗

**能**。开多个终端窗口，各跑一个：
```
终端1: qa-record 123456
终端2: qa-record 123457
终端3: qa-record 123458
```

三个浏览器窗口同时开、都已登录、互不影响。右上角红色标签会帮你分清哪个窗口对应哪个 case。

### Q3：想切换环境（staging → production）

打开这个文件用文本编辑器改 `baseURL`：
- Windows: `C:\Users\你\.qa-record\qa.config.js`
- Mac: `/Users/你/.qa-record/qa.config.js`

或者最简单：**重新跑一次安装命令**，重新选环境。

### Q4：录到一半想重来

关闭浏览器，重新跑 `qa-record <test-case-id>`。同一个 ID 会覆盖之前的文件。

### Q5：Enter 键没被记录

**已知限制**。Playwright 录制器不稳定记录 Enter，请优先**点按钮**（登录按钮、搜索按钮、提交按钮），不要靠按 Enter 触发。

如果必须按 Enter（比如聊天发送），和开发口头说明一下。

### Q6：hover 悬停触发的菜单能录吗

**录不到 hover**。如果 hover 出的菜单也可以点击触发，就点击；否则和开发说明"这里靠 hover"。

### Q7：滚动能录吗

**不需要录**。Playwright 回放时会自动滚动到目标元素。

### Q8：日常 Edge/Chrome 窗口开着有影响吗

**没影响**。工具用独立的临时浏览器，跟你日常的浏览器完全隔离。

### Q9：更新工具版本

重新跑一次安装命令即可，会自动装最新版。

---

## 四、录制小技巧

1. **一个 case 只测一件事**：登录一个 case，创建帖子另一个 case，别混录
2. **操作前想清楚流程**：先手动走一遍看看，再开录制，避免录进错误操作
3. **等页面加载完再点下一步**：不要连点，给页面反应时间，脚本更稳
4. **优先点有文字的按钮**：比 icon 按钮更稳定（Playwright 用文字作为定位）
5. **case ID 用真实编号**：`123456` 比 `test1` 好，方便追踪

---

有问题找工具维护者。别自己改 `qa.config.js` 之外的文件。
