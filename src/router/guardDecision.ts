/**
 * 路由守卫决策（纯函数）
 * 独立于 vue-router 与 localStorage，便于单元测试。
 * 关键约定：任何输入都必须返回一个决策，杜绝 next() 漏调导致的白屏。
 */

export type RouteDecision =
  | { action: "allow"; clearCredentials?: boolean }
  | { action: "redirect"; to: string; clearCredentials?: boolean };

export interface GuardContext {
  path: string;
  token: string | null;
  userInfoRaw: string | null;
}

/**
 * 根据路径与登录态解析路由决策。
 * - token 缺失：后台页跳登录，前台页放行。
 * - userType 统一 Number() 归一化后比较，兼容后端返回数字或字符串。
 * - JSON 解析失败 / userType 非法：标记为需清理凭证，并按未登录规则处理。
 */
export function resolveRouteDecision(ctx: GuardContext): RouteDecision {
  const { path, token, userInfoRaw } = ctx;

  if (!token) {
    return path.startsWith("/manage")
      ? { action: "redirect", to: "/auth/login" }
      : { action: "allow" };
  }

  let userInfo: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(userInfoRaw || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      userInfo = parsed as Record<string, unknown>;
    }
  } catch {
    // 脏数据按无 userType 处理，走下方兜底分支
  }

  const userType = Number(userInfo.userType);

  if (userType === 2) {
    return path.startsWith("/manage")
      ? { action: "allow" }
      : { action: "redirect", to: "/manage/dashboard" };
  }

  if (userType === 1) {
    if (path.startsWith("/manage") || path.startsWith("/auth")) {
      return { action: "redirect", to: "/" };
    }
    return { action: "allow" };
  }

  // 兜底：token 在但 userType 非法 → 无效登录态，清凭证后按未登录处理
  return path.startsWith("/manage")
    ? { action: "redirect", to: "/auth/login", clearCredentials: true }
    : { action: "allow", clearCredentials: true };
}
