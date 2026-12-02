<template>
  <div class="consultation-container">
    <div class="sidebar">
      <!-- ai 助手信息 -->
      <div class="ai-assistant-info">
        <div class="breathing-circle">
          <el-image
            :src="iconImg"
            alt="ai-icon"
            style="width: 25px; height: 25px"
          />
        </div>
        <h3 class="assistant-name">宁渡AI助手</h3>
        <div class="online-status">
          <div class="status-dot"></div>
          在线服务中
        </div>
      </div>
      <div class="session-history">
        <h4 class="session-title">会话历史</h4>
        <div class="session-list">
          <div
            v-for="session in sessionList"
            :key="session.id"
            class="session-item"
            :class="{
              active: currentSession?.sessionId === String(session.id),
            }"
            @click="handleSessionClick(session)"
          >
            <div class="session-info">
              <div class="session-title">
                <span>{{ session.sessionTitle }}</span>
                <div class="session-meta">
                  <span>{{ session.startedAt }}</span>
                </div>
                <div class="session-preview">
                  <span>{{ session.lastMessageContent }}</span>
                </div>
                <div class="session-stats">
                  <span>
                    <el-icon><ChatRound /></el-icon>
                    {{ session.messageCount || 0 }} 条消息
                  </span>
                  <span>
                    <el-icon><Clock /></el-icon>
                    {{ session.durationMinutes || 0 }} 分钟前
                  </span>
                </div>
              </div>
              <div class="session-actions">
                <el-button
                  text
                  type="danger"
                  size="small"
                  @click.stop="handleDeleteSession(session)"
                >
                  <el-icon><DeleteFilled /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="chat-main">
      <div class="chat-header">
        <div class="header-left">
          <div class="chat-avatar">
            <el-image
              :src="avatarImg"
              style="width: 30px; height: 30px"
            ></el-image>
          </div>
          <div class="chat-info">
            <h2>宁渡AI助手</h2>
            <p>您贴心的AI心理助手</p>
          </div>
        </div>
        <el-button circle @click="createNewFrontendSession" title="创建新会话">
          <el-icon>
            <Plus />
          </el-icon>
        </el-button>
      </div>
      <!-- 聊天信息区域 -->
      <div ref="messagesContainer" class="chat-messages">
        <!-- 没有数据的时候 -->
        <div v-if="message.length === 0" class="message-item ai-message">
          <div class="message-avatar">
            <el-image
              :src="iconImg"
              alt="ai-icon"
              style="width: 18px; height: 18px"
            />
          </div>
          <div class="message-content">
            <div class="message-bubble">
              <p>
                你好，我是宁渡AI助手，您的心理ai助手，为您提供温暖的心理支持
              </p>
            </div>
            <div class="message-time">刚刚</div>
          </div>
        </div>
        <!-- 消息列表 -->
        <div
          v-for="item in message"
          :key="item.id"
          class="message-item"
          :class="item.senderType === 1 ? 'user-message' : 'ai-message'"
        >
          <div class="message-avatar">
            <el-image
              :src="item.senderType === 1 ? userImg : iconImg"
              alt="message-icon"
              style="width: 18px; height: 18px"
            />
          </div>
          <div class="message-content">
            <div class="message-bubble">
              <!-- ai 错误提示 -->
              <div v-if="item.error" class="error-message">
                {{ item.content }}
              </div>
              <!-- ai 正在思考中 -->
              <div
                v-else-if="
                  item.senderType === 2 && isAITyping === true && !item.content
                "
                class="typing-indicator"
              >
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
              </div>
              <!-- ai 正常消息 -->
              <MarkdownRenderer
                v-else-if="item.senderType === 2 && item.content"
                :content="item.content"
                :isAiMessage="true"
              />
              <p v-else>{{ item.content }}</p>
            </div>
            <div class="message-time">
              {{
                item.senderType === 1 || item.createdAt
                  ? item.createdAt
                  : "正在输入"
              }}
            </div>
          </div>
        </div>
      </div>
      <!-- 输入区域 -->
      <div class="chat-input">
        <div class="input-container">
          <el-input
            v-model="userMessage"
            placeholder="请输入您想要分享的内容"
            clearable
            type="textarea"
            :rows="3"
            :disabled="isAITyping"
            @keydown="handleKeyDown"
            class="message-input"
          />
        </div>

        <el-button type="primary" class="send-btn" @click="sendMessage">
          <el-icon>
            <Promotion />
          </el-icon>
        </el-button>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { nextTick, onMounted, ref } from "vue";
import {
  deleteSession,
  getSessionDetail,
  getSessionList,
  startSession,
  streamChat,
} from "@/api/frontend";
import { ElMessage } from "element-plus";
import type {
  frontendConsultationDetailMessageAll,
  frontendConsultationSessionListResponse,
} from "@/type/Frontend/Consultations";
import MarkdownRenderer from "@/components/Frontend/MarkdownRenderer.vue";

const iconImg = new URL("@/assets/images/robot-fill.png", import.meta.url).href;
const avatarImg = new URL("@/assets/images/like.png", import.meta.url).href;
const userImg = new URL("@/assets/images/users.png", import.meta.url).href;

interface Session {
  sessionId: string;
  status: string;
  sessionTitle: string;
}

type ChatMessage = frontendConsultationDetailMessageAll & {
  error?: boolean;
};

const createNewFrontendSession = () => {
  if (isAITyping.value) {
    ElMessage.warning("AI正在回复中，请稍后再新建会话");
    return;
  }
  currentSession.value = {
    sessionId: `temp${Date.now()}`,
    status: "TEMP",
    sessionTitle: "新会话",
  };
  message.value = [];
  scrollToBottom();
};

//当前会话信息
const currentSession = ref<Session | null>(null);
const sessionList = ref<frontendConsultationSessionListResponse[]>([]);

//定义对话消息
const message = ref<ChatMessage[]>([]);
//用户输入的消息
const userMessage = ref("");
//是否正在输入中
const isAITyping = ref(false);
//消息区域 DOM，用于自动滚到底部
const messagesContainer = ref<HTMLElement | null>(null);

const scrollToBottom = () => {
  nextTick(() => {
    const el = messagesContainer.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
};

const nowTime = () =>
  new Date().toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

//处理键盘事件：Enter 发送，Shift+Enter 换行
const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
};

//用户发送消息
const sendMessage = async () => {
  const content = userMessage.value.trim();
  if (!content) return;
  if (isAITyping.value) {
    ElMessage.error("AI正在处理中，请稍后再发送");
    return;
  }

  userMessage.value = "";

  // 先在本地渲染用户消息与 AI 占位消息
  const tempId = -Date.now();
  const userMsg: ChatMessage = {
    id: tempId,
    sessionId: Number(currentSession.value?.sessionId) || 0,
    senderType: 1,
    senderTypeDesc: "用户",
    messageType: 1,
    messageTypeDesc: "文本",
    content,
    createdAt: nowTime(),
    contentLength: content.length,
    contentPreview: content.slice(0, 50),
  };
  const aiMsg: ChatMessage = {
    id: tempId - 1,
    sessionId: userMsg.sessionId,
    senderType: 2,
    senderTypeDesc: "AI助手",
    messageType: 2,
    messageTypeDesc: "Markdown",
    content: "",
    createdAt: "",
    contentLength: 0,
    contentPreview: "",
  };
  message.value.push(userMsg, aiMsg);
  isAITyping.value = true;
  scrollToBottom();

  try {
    let sessionId = currentSession.value?.sessionId ?? "";
    let skipUserMessage = false;

    // 临时会话先建会话：首条用户消息已由 /session/start 落库
    if (currentSession.value?.status === "TEMP") {
      const title = `ai助手-${new Date().toLocaleString("zh-CN")}`;
      const res = await startSession({
        initialMessage: content,
        sessionTitle: title,
      });
      sessionId = String(res.sessionId);
      currentSession.value = {
        sessionId,
        status: res.status || "ACTIVE",
        sessionTitle: title,
      };
      skipUserMessage = true;
      await getSessionPage();
    }

    userMsg.sessionId = Number(sessionId) || 0;
    aiMsg.sessionId = userMsg.sessionId;

    await streamChat(
      { sessionId, content, skipUserMessage },
      {
        onMeta: (meta) => {
          if (meta.userMessageId) userMsg.id = meta.userMessageId;
          if (meta.assistantMessageId) aiMsg.id = meta.assistantMessageId;
          if (meta.aiModel) aiMsg.aiModel = meta.aiModel;
        },
        onDelta: (delta) => {
          aiMsg.content += delta;
          scrollToBottom();
        },
        onDone: () => {
          aiMsg.createdAt = nowTime();
          aiMsg.contentLength = aiMsg.content.length;
          aiMsg.contentPreview = aiMsg.content.slice(0, 50);
          getSessionPage();
        },
        onError: (msg) => {
          aiMsg.error = true;
          aiMsg.content = msg;
          aiMsg.createdAt = nowTime();
        },
      },
    );
  } catch (err) {
    aiMsg.error = true;
    aiMsg.content = err instanceof Error ? err.message : "发送失败，请稍后再试";
    aiMsg.createdAt = nowTime();
  } finally {
    isAITyping.value = false;
    scrollToBottom();
  }
};

//更新会话列表
const getSessionPage = async () => {
  await getSessionList({
    pageNum: "1",
    pageSize: "10",
  }).then((res) => {
    sessionList.value = res.records || [];
    // console.log(sessionList.value);
  });
};

//获取会话详细数据
const handleSessionClick = async (
  session: frontendConsultationSessionListResponse,
) => {
  if (isAITyping.value) {
    ElMessage.warning("AI正在回复中，请稍后再切换会话");
    return;
  }
  currentSession.value = {
    sessionId: String(session.id),
    status: "ACTIVE",
    sessionTitle: session.sessionTitle,
  };
  const res = await getSessionDetail(String(session.id));
  message.value = res ?? [];
  scrollToBottom();
};

//删除会话
const handleDeleteSession = async (
  session: frontendConsultationSessionListResponse,
) => {
  try {
    const success = await deleteSession(String(session.id));
    if (!success) {
      ElMessage.error("删除失败");
      return;
    }
    ElMessage.success("删除成功");
    if (currentSession.value?.sessionId === String(session.id)) {
      createNewFrontendSession();
    }
    await getSessionPage();
  } catch (err) {
    ElMessage.error(err instanceof Error ? err.message : "删除失败");
  }
};

onMounted(() => {
  getSessionPage();
  createNewFrontendSession();
});
</script>
<style scoped lang="scss">
.consultation-container {
  margin: 0 auto;
  width: 1200px;
  display: flex;
  gap: 20px;
  padding: 20px;
  .sidebar {
    width: 320px;
    .ai-assistant-info {
      margin-bottom: 20px;
      background: linear-gradient(
        135deg,
        rgba(255, 255, 255, 0.9) 0%,
        rgba(255, 252, 248, 0.95) 100%
      );
      border-radius: 16px;
      padding: 16px;
      box-shadow:
        0 8px 32px rgba(251, 146, 60, 0.06),
        0 2px 8px rgba(0, 0, 0, 0.04);
      border: 1px solid rgba(251, 146, 60, 0.08);
      backdrop-filter: blur(10px);
      transition: all 0.3s ease;
      .breathing-circle {
        width: 60px;
        height: 60px;
        background: linear-gradient(135deg, #fb923c 0%, #f59e0b 100%);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 12px;
        animation: breathing 4s ease-in-out infinite;
        box-shadow: 0 6px 24px rgba(251, 146, 60, 0.25);
        position: relative;
      }
      .assistant-name {
        font-size: 16px;
        font-weight: 700;
        background: linear-gradient(135deg, #fb923c, #f59e0b);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        text-align: center;
        background-clip: text;
        margin: 0 0 12px;
      }
      .online-status {
        display: flex;
        align-items: center;
        justify-content: center;
        color: #059669;
        font-size: 12px;
        font-weight: 600;
        .status-dot {
          width: 8px;
          height: 8px;
          background: #059669;
          border-radius: 50%;
          margin-right: 8px;
          animation: pulse 2s infinite;
          box-shadow: 0 0 8px rgba(5, 150, 105, 0.4);
        }
      }
    }
    .session-history {
      background: white;
      border-radius: 16px;
      padding: 16px;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
      margin-bottom: 20px;
      min-height: 250px;
      display: flex;
      flex-direction: column;
      .section-title {
        font-size: 16px;
        font-weight: 600;
        color: #333;
        margin: 0 0 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .session-list {
        overflow-y: auto;
        max-height: 200px;
        scrollbar-width: thin;
        scrollbar-color: rgba(64, 150, 255, 0.3) transparent;
        .session-item {
          position: relative;
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 12px;
          margin-bottom: 8px;
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.3s ease;
          border: 2px solid transparent;
          &:hover {
            background: #f8f9ff;
            border-color: #e6f0ff;
          }
          &.active {
            background: #e6f0ff;
            border-color: #4096ff;
          }
          .session-info {
            flex: 1;
            .session-title {
              font-weight: 500;
              font-size: 14px;
              color: #333;
              margin-bottom: 4px;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              .session-meta {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 6px;
                .session-time {
                  font-size: 12px;
                  color: #999;
                }
              }
              .session-preview {
                width: 200px;
                font-size: 12px;
                color: #666;
                margin-bottom: 6px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
              }
              .session-stats {
                display: flex;
                align-items: center;
                gap: 12px;
                span {
                  font-size: 12px;
                  color: #999;
                  display: flex;
                  align-items: center;
                  gap: 4px;
                }
              }
            }
            .session-actions {
              position: absolute;
              top: 10px;
              right: 12px;
            }
          }
        }
        .no-sessions-text {
          text-align: center;
          font-size: 14px;
          color: #999;
        }
      }
    }
    .emotion-garden {
      background: linear-gradient(
        135deg,
        #fef9e7 0%,
        #fcf4e6 50%,
        #f6f0e8 100%
      );
      border-radius: 20px;
      padding: 16px;
      margin-bottom: 20px;
      box-shadow: 0 8px 32px rgba(252, 244, 230, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.2);
      position: relative;
      overflow: hidden;
      min-height: 300px;

      .garden-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 20px;
        position: relative;
        z-index: 2;
        .garden-title {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 16px;
          font-weight: 600;
          color: #8b4513;
        }
      }
      .emotion-info {
        margin: 0 auto;
        width: 80px;
        height: 80px;
        border-radius: 50%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 10;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
        border: 2px solid rgba(255, 255, 255, 0.8);
        background: linear-gradient(
          135deg,
          #ff9a9e 0%,
          #fecfef 50%,
          #fecfef 100%
        );
        color: #fff;
        .emotion-name {
          font-size: 15px;
          font-weight: 600;
          line-height: 1;
          margin-bottom: 2px;
        }
        .emotion-score {
          font-size: 14px;
          font-weight: 700;
          opacity: 0.9;
        }
      }
      .warm-tips {
        text-align: center;
        margin-bottom: 16px;
        .emotion-status-text {
          margin-bottom: 12px;
          .status-label {
            font-size: 14px;
            color: #8b7355;
            margin-right: 8px;
          }
          .status-emotion {
            font-size: 16px;
            font-weight: 600;
            padding: 4px 12px;
            border-radius: 16px;
            display: inline-block;
          }
        }
        .emotion-intensity {
          margin-bottom: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          .intensity-dots {
            display: flex;
            gap: 4px;
            .dot {
              width: 8px;
              height: 8px;
              border-radius: 50%;
              background: #e0e0e0;
              transition: all 0.3s ease;
              &.active {
                background: linear-gradient(135deg, #ff9a9e, #fecfef);
                transform: scale(1.2);
                box-shadow: 0 2px 8px rgba(255, 154, 158, 0.4);
              }
            }
          }
          .intensity-text {
            font-size: 12px;
            color: #8b7355;
            font-weight: 500;
          }
        }
        .warm-suggestion {
          background: linear-gradient(
            135deg,
            rgba(255, 255, 255, 0.95),
            rgba(255, 255, 255, 0.8)
          );
          border-radius: 16px;
          padding: 12px;
          margin-bottom: 16px;
          display: flex;
          align-items: flex-start;
          gap: 10px;
          border: 1px solid rgba(255, 255, 255, 0.6);
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.08);
          .suggestion-icon {
            font-size: 20px;
            flex-shrink: 0;
            margin-top: 2px;
          }
          .suggestion-content {
            text-align: left;
            flex: 1;
            .suggestion-title {
              font-size: 14px;
              font-weight: 600;
              color: #8b7355;
              margin-bottom: 6px;
            }
            .suggestion-text {
              font-size: 13px;
              color: #6b5b47;
              line-height: 1.5;
            }
          }
        }
        .healing-actions {
          margin-bottom: 16px;
          .actions-title {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            font-size: 14px;
            font-weight: 600;
            color: #8b7355;
            margin-bottom: 16px;
          }
          .actions-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
            .action-item {
              background: linear-gradient(
                135deg,
                rgba(255, 255, 255, 0.9),
                rgba(255, 255, 255, 0.7)
              );
              border-radius: 12px;
              padding: 12px;
              display: flex;
              align-items: center;
              gap: 10px;
              border: 1px solid rgba(255, 255, 255, 0.5);
              box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
              text-align: left;
              .action-icon {
                font-size: 14px;
                color: #ffd700;
                flex-shrink: 0;
              }
              .action-text {
                font-size: 12px;
                color: #6b5b47;
                line-height: 1.4;
                flex: 1;
              }
            }
          }
        }
        .risk-notice {
          background: linear-gradient(135deg, #fff9e6, #ffeaa7);
          border-radius: 16px;
          padding: 16px;
          display: flex;
          align-items: flex-start;
          gap: 12px;
          border: 1px solid rgba(255, 234, 167, 0.6);
          box-shadow: 0 6px 20px rgba(255, 234, 167, 0.3);
          .notice-icon {
            font-size: 20px;
            flex-shrink: 0;
            margin-top: 2px;
          }
          .notice-content {
            flex: 1;
            .notice-title {
              font-size: 14px;
              font-weight: 600;
              color: #d4840f;
              margin-bottom: 6px;
            }
            .notice-text {
              font-size: 13px;
              color: #b8740c;
              line-height: 1.5;
            }
          }
        }
      }
    }
  }
  .chat-main {
    background: linear-gradient(
      135deg,
      rgba(255, 255, 255, 0.95) 0%,
      rgba(255, 252, 250, 0.98) 100%
    );
    border-radius: 20px;
    box-shadow:
      0 12px 40px rgba(251, 146, 60, 0.08),
      0 4px 16px rgba(0, 0, 0, 0.04);
    border: 1px solid rgba(251, 146, 60, 0.1);
    backdrop-filter: blur(10px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex: 1;
    .chat-header {
      background: linear-gradient(135deg, #fb923c 0%, #f59e0b 100%);
      color: white;
      padding: 20px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: relative;
      flex-shrink: 0;
      .header-left {
        display: flex;
        align-items: center;
        .chat-avatar {
          width: 48px;
          height: 48px;
          background: rgba(255, 255, 255, 0.25);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-right: 16px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
          position: relative;
          z-index: 1;
        }
        .chat-info {
          h2 {
            font-size: 20px;
            font-weight: 700;
            margin-bottom: 4px;
          }
          p {
            font-size: 14px;
          }
        }
      }
    }
    .chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      background: linear-gradient(
        135deg,
        rgba(255, 255, 255, 0.02) 0%,
        rgba(255, 252, 248, 0.05) 100%
      );
      min-height: 0;
      max-height: calc(100vh - 200px);
      scrollbar-width: thin;
      scrollbar-color: rgba(251, 146, 60, 0.3) transparent;
      .message-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        .message-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          color: white;
          flex-shrink: 0;
        }
        &.ai-message {
          .message-avatar {
            background: linear-gradient(135deg, #fb923c, #f59e0b);
            box-shadow: 0 4px 12px rgba(251, 146, 60, 0.3);
          }
        }
        &.user-message {
          .message-avatar {
            background: linear-gradient(135deg, #6b7280, #4b5563);
            box-shadow: 0 4px 12px rgba(107, 114, 128, 0.3);
          }
        }
        .message-content {
          max-width: 70%;
          .message-bubble {
            background: linear-gradient(
              135deg,
              rgba(255, 255, 255, 0.9) 0%,
              rgba(255, 252, 248, 0.95) 100%
            );
            border-radius: 16px;
            padding: 12px 16px;
            position: relative;
            animation: fadeInUp 0.4s ease-out;
            border: 1px solid rgba(251, 146, 60, 0.1);
            box-shadow: 0 4px 16px rgba(251, 146, 60, 0.05);
            p {
              margin: 0;
              white-space: pre-wrap;
            }
            .typing-indicator {
              display: flex;
              gap: 4px;
              padding: 8px 0;
              .typing-dot {
                width: 8px;
                height: 8px;
                background: #ccc;
                border-radius: 50%;
                animation: typing 1.5s ease-in-out infinite;
                &:nth-child(2) {
                  animation-delay: 0.2s;
                }
                &:nth-child(3) {
                  animation-delay: 0.4s;
                }
              }
            }
            /* 错误消息样式 */
            .error-message {
              background: linear-gradient(135deg, #fef2f2 0%, #fecaca 100%);
              border: 1px solid #f87171;
              border-radius: 12px;
              padding: 12px 16px;
              color: #991b1b;
              font-weight: 500;
              display: flex;
              align-items: center;
              gap: 8px;
            }
          }
          .message-time {
            font-size: 12px;
            color: #999;
            margin-top: 4px;
          }
        }
      }
    }
    .chat-input {
      border-top: 1px solid rgba(251, 146, 60, 0.1);
      padding: 20px 24px;
      display: flex;
      gap: 12px;
      align-items: flex-end;
      background: linear-gradient(
        135deg,
        rgba(255, 255, 255, 0.5) 0%,
        rgba(255, 252, 248, 0.7) 100%
      );
      backdrop-filter: blur(10px);
      flex-shrink: 0;
      .input-container {
        flex: 1;
      }
      .input-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 12px;
        color: #78716c;
        font-weight: 500;
      }
      .send-btn {
        height: 60px;
        width: 60px;
        border-radius: 16px;
        background: linear-gradient(
          135deg,
          #fb923c 0%,
          #f59e0b 100%
        ) !important;
        border: none !important;
        box-shadow: 0 6px 20px rgba(251, 146, 60, 0.25);
        transition: all 0.3s ease;
      }
    }
  }
}
</style>
