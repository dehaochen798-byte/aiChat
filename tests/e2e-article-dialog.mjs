/**
 * 无头 Chrome CDP 端到端测试：ArticleDialog（BUG-03）+ mockAdmin
 * 前置：npm run dev -- --host 127.0.0.1 --port 5188
 * 运行：node tests/e2e-article-dialog.mjs
 * 场景：登录 → 知识文章 → 校验失败 / 成功创建 / 失败复位 loading
 */
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "http://127.0.0.1:5188";
const DEBUG_PORT = 9333;

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${DEBUG_PORT}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--user-data-dir=C:/Users/Asus/AppData/Local/Temp/aichat-cdp-test",
    "about:blank",
  ],
  { stdio: "ignore", detached: false },
);

const sleep = (ms) => delay(ms);

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome CDP 未就绪");
}

function createCdp(ws) {
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, (msg) =>
        msg.error
          ? reject(new Error(JSON.stringify(msg.error)))
          : resolve(msg.result),
      );
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  return { send };
}

async function evaluate(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) {
    throw new Error(
      r.exceptionDetails.exception?.description || "evaluate error",
    );
  }
  return r.result.value;
}

const results = [];
function check(name, condition, detail = "") {
  results.push({ name, ok: !!condition, detail });
  console.log(
    `${condition ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`,
  );
}

try {
  const wsUrl = await getWsUrl();
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  const cdp = createCdp(ws);
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");

  // 打开登录页
  await cdp.send("Page.navigate", { url: `${BASE}/auth/login` });
  await sleep(2500);

  // 用 mock 账号登录（mock login 接受任意账号密码）
  await evaluate(
    cdp,
    `
    (() => {
      const inputs = document.querySelectorAll('.el-form input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      if (inputs[0]) { setter.call(inputs[0], 'admin'); inputs[0].dispatchEvent(new Event('input', { bubbles: true })); }
      if (inputs[1]) { setter.call(inputs[1], '123456'); inputs[1].dispatchEvent(new Event('input', { bubbles: true })); }
      return inputs.length;
    })()
  `,
  );
  await sleep(300);
  await evaluate(
    cdp,
    `
    (() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('登录'));
      btn?.click();
      return !!btn;
    })()
  `,
  );
  await sleep(1500);

  const afterLogin = await evaluate(cdp, `location.pathname`);
  check("mock 登录成功并跳转", afterLogin.startsWith("/manage"), afterLogin);

  // 进入知识文章页
  await cdp.send("Page.navigate", { url: `${BASE}/manage/knowledge` });
  await sleep(2000);

  const hasTable = await evaluate(
    cdp,
    `
    document.querySelectorAll('.el-table__row').length
  `,
  );
  check("mock 文章列表加载", hasTable >= 2, `${hasTable} 行`);

  // 打开新增弹窗
  await evaluate(
    cdp,
    `
    (() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '新增');
      btn?.click();
      return !!btn;
    })()
  `,
  );
  await sleep(600);
  const dialogOpened = await evaluate(
    cdp,
    `!!document.querySelector('.el-dialog')`,
  );
  check("新增弹窗打开", dialogOpened);

  // 场景1：校验失败 —— 直接点创建，标题为空
  await evaluate(
    cdp,
    `
    (() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('创建文章'));
      btn?.click();
      return true;
    })()
  `,
  );
  await sleep(800);
  const scene1 = await evaluate(
    cdp,
    `
    (() => {
      const btns = [...document.querySelectorAll('button')];
      const submit = btns.find(b => b.textContent.includes('创建文章'));
      return {
        stillOpen: !!document.querySelector('.el-dialog'),
        loading: submit?.classList.contains('is-loading') || !!submit?.querySelector('.is-loading'),
        errorShown: document.body.innerText.includes('请输入文章标题'),
      };
    })()
  `,
  );
  check(
    "校验失败不提交：弹窗仍在且无 loading",
    scene1.stillOpen && !scene1.loading,
    JSON.stringify(scene1),
  );
  check("校验失败有提示", scene1.errorShown);

  // 场景2：成功编辑（用已有文章，content 由 watch 回填，校验可通过）
  await evaluate(
    cdp,
    `
    (() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '编辑');
      btn?.click();
      return true;
    })()
  `,
  );
  await sleep(1000);
  const scene2Before = await evaluate(
    cdp,
    `
    (() => ({
      editorText: document.querySelector('.w-e-text-container [contenteditable]')?.innerText?.slice(0, 60) || '',
      hasUpdateBtn: [...document.querySelectorAll('button')].some(b => b.textContent.includes('更新文章')),
    }))()
  `,
  );
  await evaluate(
    cdp,
    `
    (() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('更新文章'));
      btn?.click();
      return true;
    })()
  `,
  );
  await sleep(2500);
  const scene2 = await evaluate(
    cdp,
    `
    (() => {
      const overlay = document.querySelector('.el-dialog__wrapper');
      const visible = overlay && getComputedStyle(overlay).display !== 'none' && overlay.offsetParent !== null;
      return {
        dialogClosed: !visible,
        overlayDisplay: overlay ? getComputedStyle(overlay).display : 'none-found',
        successShown: document.body.innerText.includes('更新成功'),
      };
    })()
  `,
  );
  check(
    "成功编辑：弹窗关闭且有成功提示",
    scene2.dialogClosed && scene2.successShown,
    JSON.stringify({ ...scene2, before: scene2Before }),
  );

  // 场景3：mock 失败复位 loading —— 标题含 FAIL
  await evaluate(
    cdp,
    `
    (() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '新增');
      btn?.click();
      return true;
    })()
  `,
  );
  await sleep(500);
  await evaluate(
    cdp,
    `
    (() => {
      const titleInput = [...document.querySelectorAll('.el-dialog input')]
        .find(i => i.placeholder && i.placeholder.includes('文章标题'));
      if (titleInput) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(titleInput, 'FAIL-测试失败复位');
        titleInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const editable = document.querySelector('.w-e-text-container [contenteditable]');
      if (editable) {
        editable.focus();
        document.execCommand('insertText', false, '测试失败复位的文章内容。');
      }
      const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('创建文章'));
      btn?.click();
      return true;
    })()
  `,
  );
  await sleep(1500);
  const scene3 = await evaluate(
    cdp,
    `
    (() => {
      const submit = [...document.querySelectorAll('button')].find(b => b.textContent.includes('创建文章'));
      return {
        dialogStillOpen: !!document.querySelector('.el-dialog'),
        loading: submit?.classList.contains('is-loading') || !!submit?.querySelector('.is-loading'),
        errorShown: document.body.innerText.includes('模拟创建失败'),
      };
    })()
  `,
  );
  check(
    "mock 失败：loading 复位且弹窗保留",
    scene3.dialogStillOpen && !scene3.loading,
    JSON.stringify(scene3),
  );
  check("mock 失败：显示错误提示", scene3.errorShown);

  // 收集控制台错误
  const consoleErrors = [];
  ws.close();

  const failed = results.filter((r) => !r.ok);
  console.log(
    `\n结果：${results.length - failed.length}/${results.length} 通过`,
  );
  if (failed.length) process.exitCode = 1;
} catch (err) {
  console.error("E2E 测试异常:", err.message);
  process.exitCode = 1;
} finally {
  chrome.kill("SIGTERM");
}
