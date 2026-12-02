/**
 * BUG-02 响应拦截器决策测试
 * 运行：npm test（或 node --test tests/response-decision.test.mjs）
 * 用 esbuild 即时转译 TS 纯函数，不依赖 axios / Element Plus / 浏览器环境。
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourcePath = path.join(projectRoot, "src/utils/responseDecision.ts");
const source = readFileSync(sourcePath, "utf8");
const { code } = transformSync(source, {
  loader: "ts",
  format: "esm",
  target: "node18",
});
const { resolveResponseDecision } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
);

const decide = (body, url) => resolveResponseDecision(body, url);

describe("BUG-02 响应拦截器决策", () => {
  test("a: 字符串 200 返回 data.data，数字 200 也兼容", () => {
    assert.deepEqual(decide({ code: "200", data: { id: 7 }, msg: "" }), {
      type: "success",
      data: { id: 7 },
    });
    assert.deepEqual(decide({ code: 200, data: [1, 2, 3] }), {
      type: "success",
      data: [1, 2, 3],
    });
    assert.deepEqual(decide({ code: "200", data: false }), {
      type: "success",
      data: false,
    });
  });

  test("b: 其它业务码（500/400/0/缺失）一律 fail，且不动凭证不跳转", () => {
    for (const code of ["500", "400", "0", "999", 500, undefined, null]) {
      const result = decide(
        { code, msg: "服务器开小差" },
        "/psychological-chat/sessions/1",
      );
      assert.equal(result.type, "fail", `code=${code} 应判失败`);
      assert.equal(result.clearCredentials, false);
      assert.equal(result.redirectToLogin, false);
      assert.equal(result.message, "服务器开小差");
    }
  });

  test("b: msg 缺失或为空时用兜底文案", () => {
    assert.equal(decide({ code: "500" }).message, "请求失败，请稍后再试");
    assert.equal(
      decide({ code: "500", msg: "   " }).message,
      "请求失败，请稍后再试",
    );
  });

  test("c: code -1 非登录请求 → 清凭证 + 跳登录", () => {
    const result = decide(
      { code: "-1", msg: "会话过期" },
      "/psychological-chat/sessions",
    );
    assert.deepEqual(result, {
      type: "fail",
      message: "会话过期",
      clearCredentials: true,
      redirectToLogin: true,
    });
  });

  test("c: code -1 登录请求 → 也清凭证，但不跳转", () => {
    const result = decide({ code: "-1" }, "/api/user/login");
    assert.equal(result.type, "fail");
    assert.equal(result.clearCredentials, true, "登录请求失败也应清掉旧凭证");
    assert.equal(result.redirectToLogin, false, "已在登录页不应再跳转");
    assert.equal(result.message, "登录过期，请重新登录");
  });

  test("c: 数字 -1 同样按过期处理", () => {
    const result = decide({ code: -1 }, "/api/user/login");
    assert.equal(result.clearCredentials, true);
    assert.equal(result.redirectToLogin, false);
  });

  test("d: 所有失败场景都不返回原始 response，调用方应收到 Error", () => {
    // 拦截器层面对 fail 决策统一 `Promise.reject(new Error(message))`
    // 此处验证决策对象不含任何 response 透传字段
    const result = decide({
      code: "500",
      data: { secret: 1 },
      headers: {},
      status: 500,
    });
    assert.equal(result.type, "fail");
    assert.equal(Object.hasOwn(result, "data"), false);
    assert.equal(Object.hasOwn(result, "status"), false);
    assert.ok(
      result.message.length > 0,
      "必须有可用 message 供 new Error() 使用",
    );
  });

  test("边界：响应体为空 / 非对象 / 数组时不崩溃，按失败处理", () => {
    for (const body of [null, undefined, "plain text", 42, ["200"]]) {
      const result = decide(body, "/api/anything");
      assert.equal(result.type, "fail");
      assert.equal(result.clearCredentials, false);
      assert.ok(typeof result.message === "string");
    }
  });

  test("穷举：任意输入都返回合法决策，不存在未定义分支", () => {
    const codes = [
      "200",
      200,
      "-1",
      -1,
      "500",
      "400",
      "0",
      0,
      "",
      null,
      undefined,
      {},
      [],
    ];
    const msgs = [undefined, "", "   ", "自定义错误", 123, {}];
    const urls = [
      undefined,
      "/api/user/login",
      "/user/login",
      "/manage/dashboard",
      "/api/list",
    ];

    let count = 0;
    for (const c of codes) {
      for (const m of msgs) {
        for (const u of urls) {
          const result = decide({ code: c, msg: m, data: "payload" }, u);
          assert.ok(result && typeof result === "object", "必须返回决策对象");
          assert.ok(["success", "fail"].includes(result.type));
          if (result.type === "success") {
            assert.equal(result.data, "payload");
          } else {
            assert.ok(
              typeof result.message === "string" && result.message.length > 0,
            );
            assert.equal(typeof result.clearCredentials, "boolean");
            assert.equal(typeof result.redirectToLogin, "boolean");
            assert.equal(
              result.redirectToLogin ? result.clearCredentials : true,
              true,
              "跳转必须有 clearCredentials=true",
            );
          }
          count++;
        }
      }
    }
    console.log(`  穷举用例数: ${count}`);
  });
});
