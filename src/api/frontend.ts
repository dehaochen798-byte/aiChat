import type {
  frontendConsultationDetailMessageAll,
  frontendConsultationSessionListResponse,
  frontendConsultationSessionResponse,
} from "@/type/Frontend/Consultations";
import type { RegisterForm, RegisterResponse } from "@/type/Register";
import request from "@/utils/request";
import { mockChatApi } from "@/api/mockChat";

export interface StreamChatPayload {
  sessionId: string;
  content: string;
  // /session/start 已落库首条用户消息，首条 AI 回复时置 true，避免重复插入
  skipUserMessage?: boolean;
}

export interface StreamMeta {
  sessionId?: number | string;
  userMessageId?: number;
  assistantMessageId?: number;
  aiModel?: string;
}

export interface StreamDone {
  assistantMessageId?: number;
  tokens?: { prompt: number; completion: number; total: number };
  latencyMs?: number;
}

export interface StreamChatHandlers {
  onMeta?: (meta: StreamMeta) => void;
  onDelta?: (content: string) => void;
  onDone?: (done: StreamDone) => void;
  onError?: (message: string) => void;
}

/** 聊天接口传输层：真实实现与 mock 实现保持同一组方法签名 */
interface ChatTransport {
  startSession: (data: {
    initialMessage: string;
    sessionTitle: string;
  }) => Promise<frontendConsultationSessionResponse>;
  getSessionList: (data: {
    pageNum: string;
    pageSize: string;
  }) => Promise<{ records: frontendConsultationSessionListResponse[] }>;
  deleteSession: (sessionId: string) => Promise<boolean>;
  getSessionDetail: (
    sessionId: string,
  ) => Promise<frontendConsultationDetailMessageAll[]>;
  streamResponse: (
    payload: StreamChatPayload,
    signal?: AbortSignal,
  ) => Promise<Response>;
}

const realChatTransport: ChatTransport = {
  startSession: (data) =>
    request.post("/psychological-chat/session/start", data),
  getSessionList: (data) =>
    request.get("/psychological-chat/sessions", { params: data }),
  deleteSession: (sessionId) =>
    request.delete(`/psychological-chat/sessions/${sessionId}`),
  getSessionDetail: (sessionId) =>
    request.get(`/psychological-chat/sessions/${sessionId}/messages`),
  streamResponse: (payload, signal) =>
    fetch("/api/psychological-chat/chat/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (localStorage.getItem("token") ?? ""),
        Accept: "text/event-stream",
      },
      body: JSON.stringify(payload),
      signal,
    }),
};

// 唯一开关：.env.development 中 VITE_MOCK_CHAT=1 时使用内存 mock
const USE_MOCK = import.meta.env.DEV && import.meta.env.VITE_MOCK_CHAT === "1";
const chatTransport: ChatTransport = USE_MOCK ? mockChatApi : realChatTransport;

export const register = (data: RegisterForm): Promise<RegisterResponse> => {
  return request.post("/user/add", data);
};

// 开始会话
export const startSession = (data: {
  initialMessage: string;
  sessionTitle: string;
}): Promise<frontendConsultationSessionResponse> => {
  return chatTransport.startSession(data);
};

// 获取会话列表
export const getSessionList = (data: {
  pageNum: string;
  pageSize: string;
}): Promise<{
  records: frontendConsultationSessionListResponse[];
}> => {
  return chatTransport.getSessionList(data);
};

// 删除会话
export const deleteSession = (sessionId: string): Promise<boolean> => {
  return chatTransport.deleteSession(sessionId);
};

// 获取会话详情
export const getSessionDetail = (
  sessionId: string,
): Promise<frontendConsultationDetailMessageAll[]> => {
  return chatTransport.getSessionDetail(sessionId);
};

/**
 * 流式对话（SSE），对应后端 POST /psychological-chat/chat/stream。
 * 事件：meta / delta / done / error；心跳注释行会被忽略。
 */
export async function streamChat(
  payload: StreamChatPayload,
  handlers: StreamChatHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await chatTransport.streamResponse(payload, signal);

  if (!response.ok || !response.body) {
    throw new Error("网络异常，请稍后再试");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const handleBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    const eventLine = lines.find((line) => line.startsWith("event:"));
    const event = eventLine ? eventLine.slice(6).trim() : "message";
    const data = lines
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("\n");
    if (!data) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof parsed !== "object" || parsed === null) return;
    const value = parsed as Record<string, unknown>;

    if (event === "meta") {
      handlers.onMeta?.(value as StreamMeta);
    } else if (event === "delta" && typeof value.content === "string") {
      handlers.onDelta?.(value.content);
    } else if (event === "done") {
      handlers.onDone?.(value as StreamDone);
    } else if (event === "error") {
      handlers.onError?.(String(value.msg ?? "AI 服务暂时不可用，请稍后再试"));
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    blocks.forEach(handleBlock);
  }
  if (buffer.trim()) handleBlock(buffer);
}
