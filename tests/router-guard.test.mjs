/**
 * BUG-01 路由守卫决策测试
 * 运行：node --test tests/router-guard.test.mjs
 * 用 esbuild 即时转译 guardDecision.ts，无需引入额外测试框架或依赖。
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourcePath = path.join(projectRoot, "src/router/guardDecision.ts");
const source = readFileSync(sourcePath, "utf8");
const { code } = transformSync(source, {
  loader: "ts",
  format: "esm",
  target: "node18",
});
const { resolveRouteDecision } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
);

const decide = (routePath, token, userInfo) =>
  resolveRouteDecision({ path: routePath, token, userInfoRaw: userInfo });

describe("BUG-01 路由守卫决策", () => {
  test("无 token：后台页跳登录，前台页放行", () => {
    assert.deepEqual(decide("/manage/dashboard", null, null), {
      action: "redirect",
      to: "/auth/login",
    });
    assert.deepEqual(decide("/", null, null), { action: "allow" });
    assert.deepEqual(decide("/consultations", null, null), { action: "allow" });
    assert.deepEqual(decide("/auth/login", null, null), { action: "allow" });
  });

  test('userType 字符串 "2" 归一化后按管理员处理', () => {
    assert.deepEqual(decide("/manage/dashboard", "t", '{"userType":"2"}'), {
      action: "allow",
    });
    assert.deepEqual(decide("/", "t", '{"userType":"2"}'), {
      action: "redirect",
      to: "/manage/dashboard",
    });
  });

  test("userType 数字 2 行为一致", () => {
    assert.deepEqual(decide("/manage/knowledge", "t", '{"userType":2}'), {
      action: "allow",
    });
  });

  test('userType 字符串 "1" 归一化后按普通用户处理', () => {
    assert.deepEqual(decide("/", "t", '{"userType":"1"}'), {
      action: "allow",
    });
    assert.deepEqual(decide("/manage/dashboard", "t", '{"userType":"1"}'), {
      action: "redirect",
      to: "/",
    });
    assert.deepEqual(decide("/auth/login", "t", '{"userType":"1"}'), {
      action: "redirect",
      to: "/",
    });
    assert.deepEqual(decide("/emotion-diary", "t", '{"userType":"1"}'), {
      action: "allow",
    });
  });

  test("userType 缺失 / 非法 JSON → 兜底且标记清理凭证", () => {
    assert.deepEqual(decide("/", "t", "{}"), {
      action: "allow",
      clearCredentials: true,
    });
    assert.deepEqual(decide("/manage/dashboard", "t", "{broken"), {
      action: "redirect",
      to: "/auth/login",
      clearCredentials: true,
    });
    assert.deepEqual(decide("/consultations", "t", null), {
      action: "allow",
      clearCredentials: true,
    });
  });

  test("userType 为 0 / null / 非数字字符串 / JSON 为字符串 → 兜底", () => {
    for (const raw of [
      '{"userType":0}',
      '{"userType":null}',
      '{"userType":"abc"}',
      '"just-a-string"',
    ]) {
      const result = decide("/", "t", raw);
      assert.equal(result.action, "allow");
      assert.equal(result.clearCredentials, true, `${raw} 应要求清理凭证`);
    }
  });

  test("穷举所有输入组合：任何情况都返回决策，杜绝 next() 漏调", () => {
    const paths = [
      "/",
      "/consultations",
      "/manage",
      "/manage/dashboard",
      "/manage/knowledge",
      "/auth/login",
      "/auth/register",
    ];
    const tokens = [null, "", "valid-token"];
    const userInfoValues = [
      null,
      "{}",
      "{bad json",
      '{"userType":1}',
      '{"userType":2}',
      '{"userType":"1"}',
      '{"userType":"2"}',
      '{"userType":0}',
      '{"userType":null}',
      '{"userType":[]}',
      '"just-a-string"',
    ];

    let count = 0;
    for (const p of paths) {
      for (const t of tokens) {
        for (const u of userInfoValues) {
          const decision = decide(p, t, u);
          assert.ok(
            decision && typeof decision === "object",
            `${p} / ${t} / ${u} 未返回决策（会白屏）`,
          );
          assert.ok(
            decision.action === "allow" || decision.action === "redirect",
            `非法 action: ${decision.action}`,
          );
          if (decision.action === "redirect") {
            assert.ok(
              typeof decision.to === "string" && decision.to.startsWith("/"),
              `redirect 必须有合法目标: ${decision.to}`,
            );
          }
          count++;
        }
      }
    }
    console.log(`  穷举用例数: ${count}`);
  });
});
