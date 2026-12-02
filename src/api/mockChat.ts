/**
 * 临时 mock：后端尚未搭建时，用内存数据 + 真实 SSE 流跑通前端聊天流程。
 * 通过 .env.development 中的 VITE_MOCK_CHAT=1 开启；后端就绪后删掉本文件并在 frontend.ts 中移除引用即可。
 */
import type {
  frontendConsultationDetailMessageAll,
  frontendConsultationSessionListResponse,
  frontendConsultationSessionResponse,
} from "@/type/Frontend/Consultations";
import { mockStreamConfig } from "@/config";

interface MockSession {
  id: number;
  sessionTitle: string;
  startedAt: string;
  userId: number;
  messages: frontendConsultationDetailMessageAll[];
}

const sessions: MockSession[] = [];
let sessionSeq = 1000;
let messageSeq = 5000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const nowText = () =>
  new Date()
    .toLocaleString("zh-CN", { hour12: false })
    .replace(/\//g, "-");

const lastOf = <T>(list: T[]): T | undefined => list[list.length - 1];

const makeUserMessage = (
  sessionId: number,
  content: string,
): frontendConsultationDetailMessageAll => ({
  id: ++messageSeq,
  sessionId,
  senderType: 1,
  senderTypeDesc: "用户",
  messageType: 1,
  messageTypeDesc: "文本",
  content,
  createdAt: nowText(),
  contentLength: content.length,
  contentPreview: content.slice(0, 50),
});

const makeAiMessage = (
  sessionId: number,
  content: string,
): frontendConsultationDetailMessageAll => ({
  id: ++messageSeq,
  sessionId,
  senderType: 2,
  senderTypeDesc: "AI助手",
  messageType: 2,
  messageTypeDesc: "Markdown",
  content,
  aiModel: "mock-stream",
  createdAt: nowText(),
  contentLength: content.length,
  contentPreview: content.slice(0, 50),
});

const REPLIES = [
  "听到你这么说，我能感觉到你最近承受了不少压力。**先别急着否定自己**，我们可以从一件很小的事开始：\n\n- 睡前给自己 5 分钟，慢慢做几次深呼吸\n- 把反复出现的念头写下来，不用评判它\n\n如果愿意，也可以继续跟我说说，我在这里陪你。",
  "谢谢你愿意和我分享这些。情绪有起伏是很正常的，它不代表你不够好。\n\n> 先照顾好当下的自己，比立刻解决问题更重要。\n\n你希望我们从哪个部分开始聊起呢？",
  "我在认真听。听起来这件事让你既疲惫又有些无力。\n\n1. 先允许自己停下来休息一会儿\n2. 想一想今天有没有一件让你稍微轻松一点的小事\n\n不用急着给出答案，慢慢来就好。",
];

async function mockStartSession(data: {
  initialMessage: string;
  sessionTitle: string;
}): Promise<frontendConsultationSessionResponse> {
  await sleep(120);
  const id = ++sessionSeq;
  const title =
    data.sessionTitle.trim() || `ai助手-${new Date().toLocaleString("zh-CN")}`;
  sessions.unshift({
    id,
    sessionTitle: title,
    startedAt: nowText(),
    userId: 7,
    messages: [makeUserMessage(id, data.initialMessage)],
  });
  const startTime = Date.now();
  return {
    sessionId: String(id),
    status: "ACTIVE",
    initialMessage: data.initialMessage,
    messageCount: 1,
    startTime,
    expiryTime: startTime + 24 * 60 * 60 * 1000,
    userHash: 7,
  };
}

async function mockGetSessionList(_data: {
  pageNum: string;
  pageSize: string;
}): Promise<{
  records: frontendConsultationSessionListResponse[];
}> {
  await sleep(80);
  return {
    records: sessions.map((session) => {
      const last = lastOf(session.messages);
      return {
        id: session.id,
        userId: session.userId,
        sessionTitle: session.sessionTitle,
        startedAt: session.startedAt,
        durationMinutes: 0,
        messageCount: session.messages.length,
        lastMessageContent: last?.contentPreview ?? "",
        lastMessageTime: last?.createdAt ?? "",
      };
    }),
  };
}

async function mockGetSessionDetail(
  sessionId: string,
): Promise<frontendConsultationDetailMessageAll[]> {
  await sleep(80);
  const session = sessions.find((item) => String(item.id) === sessionId);
  return session ? session.messages.map((item) => ({ ...item })) : [];
}

async function mockDeleteSession(sessionId: string): Promise<boolean> {
  await sleep(80);
  const index = sessions.findIndex((item) => String(item.id) === sessionId);
  if (index >= 0) sessions.splice(index, 1);
  return true;
}

async function mockStreamResponse(
  payload: { sessionId: string; content: string; skipUserMessage?: boolean },
  signal?: AbortSignal,
): Promise<Response> {
  await sleep(120);
  const session = sessions.find(
    (item) => String(item.id) === payload.sessionId,
  );
  if (!session) {
    return new Response("session not found", { status: 404 });
  }

  if (payload.skipUserMessage !== true) {
    session.messages.push(makeUserMessage(session.id, payload.content));
  }

  const reply =
    REPLIES[session.messages.length % REPLIES.length] ??
    "谢谢你的分享，我在这里陪你慢慢聊。";
  const assistantId = ++messageSeq;
  const encoder = new TextEncoder();
  const chunks =
    reply.match(new RegExp(`[\\s\\S]{1,${mockStreamConfig.chunkSize}}`, "g")) ??
    [reply];

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };
      let full = "";
      try {
        send("meta", {
          sessionId: session.id,
          userMessageId: lastOf(session.messages)?.id ?? 0,
          assistantMessageId: assistantId,
          aiModel: "mock-stream",
        });
        for (const chunk of chunks) {
          if (signal?.aborted) break;
          await sleep(mockStreamConfig.intervalMs);
          full += chunk;
          send("delta", { content: chunk });
        }
        session.messages.push({
          ...makeAiMessage(session.id, full),
          id: assistantId,
        });
        if (!signal?.aborted) {
          send("done", {
            assistantMessageId: assistantId,
            tokens: {
              prompt: 120,
              completion: full.length,
              total: 120 + full.length,
            },
            latencyMs: chunks.length * mockStreamConfig.intervalMs,
          });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

/**
 * 统一导出：一组与真实后端接口一一对应的 mock 实现。
 * 调用方只需导入这一个对象；后端就绪后删掉本文件即可整体切换。
 */
export const mockChatApi = {
  startSession: mockStartSession,
  getSessionList: mockGetSessionList,
  deleteSession: mockDeleteSession,
  getSessionDetail: mockGetSessionDetail,
  streamResponse: mockStreamResponse,
};
