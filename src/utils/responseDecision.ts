/**
 * 响应决策（纯函数）
 * 与 axios / Element Plus / 浏览器 API 解耦，便于单元测试。
 * 对应后端契约 { code: "200" | "-1", msg, data }，code 兼容数字形式。
 */

export interface ResponseEnvelope {
  code?: unknown;
  msg?: unknown;
  // 业务数据交由调用方按接口类型消费，此处保持 any 以兼容 axios 拦截器签名
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: any;
}

export type ResponseDecision =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  | { type: "success"; data: any }
  | {
      type: "fail";
      message: string;
      clearCredentials: boolean;
      redirectToLogin: boolean;
    };

const DEFAULT_SUCCESS = "200";
const DEFAULT_EXPIRED = "-1";

/**
 * 根据响应体与请求 URL 解析决策。
 * - 成功（"200" / 200）：返回 data.data。
 * - 登录过期（"-1" / -1）：清凭证；非登录请求跳登录页。
 * - 其它业务码：仅提示失败，不动凭证、不跳转。
 */
export function resolveResponseDecision(
  body: unknown,
  url?: string,
): ResponseDecision {
  const envelope: ResponseEnvelope =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as ResponseEnvelope)
      : {};

  const { code } = envelope;
  const msg = typeof envelope.msg === "string" ? envelope.msg.trim() : "";

  // a. 保持字符串契约，顺手兼容数字 200
  if (code === DEFAULT_SUCCESS || code === 200) {
    return { type: "success", data: envelope.data };
  }

  // c. 登录过期：无论是否登录请求都清凭证，非登录请求再跳转
  if (code === DEFAULT_EXPIRED || code === -1) {
    return {
      type: "fail",
      message: msg || "登录过期，请重新登录",
      clearCredentials: true,
      redirectToLogin: !url?.includes("/login"),
    };
  }

  // b. 其它业务码一律失败；d. 由调用方统一 reject(new Error(message))
  return {
    type: "fail",
    message: msg || "请求失败，请稍后再试",
    clearCredentials: false,
    redirectToLogin: false,
  };
}
