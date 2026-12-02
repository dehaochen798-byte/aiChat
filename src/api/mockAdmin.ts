/**
 * 管理后台临时 mock：后端尚未搭建时，用内存数据跑通后台页面的增删改查。
 * 通过 .env.development 中 VITE_MOCK_ADMIN=1 开启（仅 DEV 生效，生产构建自动失效）。
 *
 * 测试小贴士：
 * - 新增/编辑文章时，标题含 "FAIL" 或 "失败" 会触发接口抛错，用于验证失败时 loading 能复位。
 * - 数据仅存在内存中，刷新页面会重置；控制台不会打印敏感信息。
 */
import type { LoginResponse } from "@/type/login";
import type {
  KnowledgeArticleList,
  KnowledgeArticleResponse,
  KnowledgeResponse,
} from "@/type/knowledge";
import type {
  ConsultationRecord,
  ConsultationSessions,
  SessionDialogDetail,
} from "@/type/Consultations";
import type {
  EmotionalResponse,
  EmotionalResponseRecord,
} from "@/type/Emotional";
import type { AnalyticsOverviewResponse } from "@/type/DashBoard";

const sleep = (ms = 180) => new Promise<void>((r) => setTimeout(r, ms));
const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");

/** 是否模拟接口失败：标题含关键字时触发（方便手动验证 loading 复位） */
const shouldFail = (title?: string) => !!title && /FAIL|失败/i.test(title);

// ---------- 内存数据 ----------

const mockCategories: KnowledgeResponse[] = [
  {
    id: 1,
    categoryName: "情绪管理",
    description: "情绪识别与调节",
    sortOrder: 1,
    status: 1,
    statusText: "启用",
    articleCount: 0,
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: 2,
    categoryName: "心理健康",
    description: "心理健康科普",
    sortOrder: 2,
    status: 1,
    statusText: "启用",
    articleCount: 0,
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: 3,
    categoryName: "自我成长",
    description: "自我成长与关系",
    sortOrder: 3,
    status: 1,
    statusText: "启用",
    articleCount: 0,
    createdAt: now(),
    updatedAt: now(),
  },
];

// 类型 KnowledgeArticleList 未声明 content（详情接口实际会返回），用扩展类型承载
type MockArticle = KnowledgeArticleList & { content?: string };

const mockArticles: MockArticle[] = [
  {
    id: "1001",
    categoryId: 1,
    categoryName: "情绪管理",
    title: "如何与焦虑共处",
    content: "<p>焦虑是正常的情绪。试着深呼吸，慢慢来。</p>",
    summary: "认识焦虑，接纳焦虑",
    coverImage: "",
    tags: "焦虑,情绪管理",
    tagArray: ["焦虑", "情绪管理"],
    authorName: "admin",
    readCount: 128,
    status: 1,
    statusText: "已发布",
    isFavorited: false,
    favoriteCount: 12,
    publishedAt: now(),
    createdAt: now(),
    updatedAt: now(),
  },
  {
    id: "1002",
    categoryId: 2,
    categoryName: "心理健康",
    title: "睡眠与情绪的关系",
    content: "<p>充足的睡眠有助于稳定情绪。</p>",
    summary: "睡个好觉很重要",
    coverImage: "",
    tags: "睡眠,心理健康",
    tagArray: ["睡眠", "心理健康"],
    authorName: "admin",
    readCount: 64,
    status: 0,
    statusText: "草稿",
    isFavorited: false,
    favoriteCount: 3,
    createdAt: now(),
    updatedAt: now(),
  },
];
let articleSeq = 1002;

const mockConsultations: ConsultationRecord[] = [
  {
    id: 1,
    userId: 7,
    userNickname: "测试用户",
    sessionTitle: "ai助手-2026-12-02",
    startedAt: now(),
    durationMinutes: 5,
    messageCount: 6,
    lastMessageContent: "谢谢你的分享",
    lastMessageTime: now(),
  },
];

const mockMessages: SessionDialogDetail[] = [
  {
    id: 1,
    sessionId: 1,
    senderType: 1,
    senderTypeDesc: "用户",
    messageType: 1,
    messageTypeDesc: "文本",
    content: "我最近压力有点大",
    createdAt: now(),
    contentLength: 8,
    contentPreview: "我最近压力有点大",
  },
  {
    id: 2,
    sessionId: 1,
    senderType: 2,
    senderTypeDesc: "AI助手",
    messageType: 2,
    messageTypeDesc: "Markdown",
    content: "我在听，能具体说说吗？",
    createdAt: now(),
    contentLength: 11,
    contentPreview: "我在听，能具体说说吗？",
  },
];

const mockEmotionals: EmotionalResponseRecord[] = [
  {
    id: 1,
    userId: 7,
    username: "test_user",
    nickname: "测试用户",
    moodScore: 6,
    dominantEmotion: "平静",
    emotionTriggers: "工作",
    diaryContent: "今天完成了项目，感觉还不错。",
    diaryContentPreview: "今天完成了项目，感觉还不错。",
    sleepQuality: 4,
    stressLevel: 2,
    contentLength: 15,
    hasAiEmotionAnalysis: true,
    aiDominantEmotion: JSON.stringify({
      primaryEmotion: "平静",
      emotionScore: 72,
      riskLevel: 0,
      isNegative: false,
      suggestion: "保持当前的节奏，注意休息。",
      riskDescription: "无明显风险",
      improvementSuggestions: ["规律作息", "适度运动"],
    }),
    createdAt: now(),
    updatedAt: now(),
    diaryDate: now().slice(0, 10),
    aiAnalysisStatus: "已完成",
  },
];

// ---------- mock 接口实现（签名与 admin.ts 真实接口一一对应） ----------

const login = async (_data: {
  username: string;
  password: string;
}): Promise<LoginResponse> => {
  await sleep();
  const ts = now();
  return {
    token: "mock-admin-token",
    roleType: "ADMIN",
    userInfo: {
      id: 1,
      username: "admin",
      email: "admin@example.com",
      nickname: "管理员",
      phone: "13800000000",
      gender: 1,
      genderDisplayName: "男",
      userType: 2,
      userTypeDisplayName: "管理员",
      status: 1,
      statusDisplayName: "正常",
      displayName: "管理员",
      createdAt: ts,
      updatedAt: ts,
    },
  };
};

const logout = async () => {
  await sleep(80);
  return { message: "退出成功" };
};

const categoryTree = async (): Promise<KnowledgeResponse[]> => {
  await sleep(80);
  return mockCategories.map((c) => ({ ...c }));
};

const articlePage = async (params: {
  title?: string;
  categoryId?: string;
  status?: string;
  authorName?: string;
  currentPage?: string;
  size?: string;
}): Promise<KnowledgeArticleResponse> => {
  await sleep();
  let list = [...mockArticles];
  if (params.title) list = list.filter((a) => a.title.includes(params.title!));
  if (params.categoryId)
    list = list.filter((a) => String(a.categoryId) === params.categoryId);
  if (params.status !== undefined && params.status !== "")
    list = list.filter((a) => String(a.status) === params.status);
  const current = Number(params.currentPage) || 1;
  const size = Number(params.size) || 10;
  return {
    records: list
      .slice((current - 1) * size, current * size)
      .map((a) => ({ ...a })),
    total: list.length,
    size,
    current,
    pages: Math.ceil(list.length / size) || 1,
  };
};

const uploadFile = async (
  _file: File,
  businessInfo: { businessId: string },
): Promise<{ filePath: string }> => {
  await sleep(300);
  return { filePath: `/uploads/mock/${businessInfo.businessId}.png` };
};

type CreateArticlePayload = {
  title: string;
  content: string;
  coverImage: string;
  categoryId: number;
  summary: string;
  tags: string;
  id: string;
};

const createArticle = async (
  data: CreateArticlePayload,
): Promise<KnowledgeArticleList> => {
  await sleep();
  if (shouldFail(data.title))
    throw new Error("模拟创建失败（标题含 FAIL/失败）");
  const ts = now();
  const article = {
    id: String(++articleSeq),
    categoryId: data.categoryId,
    categoryName:
      mockCategories.find((c) => c.id === data.categoryId)?.categoryName ??
      "未分类",
    title: data.title,
    content: data.content,
    summary: data.summary,
    coverImage: data.coverImage,
    tags: data.tags,
    tagArray: data.tags ? data.tags.split(",").filter(Boolean) : [],
    authorName: "admin",
    readCount: 0,
    status: 0,
    statusText: "草稿",
    isFavorited: false,
    favoriteCount: 0,
    createdAt: ts,
    updatedAt: ts,
  } as MockArticle;
  mockArticles.unshift(article);
  return { ...article };
};

const getArticleDetail = async (id: string): Promise<KnowledgeArticleList> => {
  await sleep();
  const article = mockArticles.find((a) => a.id === String(id));
  if (!article) throw new Error("文章不存在");
  return { ...article };
};

const updateArticle = async (
  id: string,
  data: CreateArticlePayload,
): Promise<KnowledgeArticleList> => {
  await sleep();
  if (shouldFail(data.title))
    throw new Error("模拟更新失败（标题含 FAIL/失败）");
  const index = mockArticles.findIndex((a) => a.id === String(id));
  if (index < 0) throw new Error("文章不存在");
  // 类型 KnowledgeArticleList 未声明 content，用扩展对象承载以便编辑回填
  const updated = {
    ...mockArticles[index],
    title: data.title,
    content: data.content,
    coverImage: data.coverImage,
    categoryId: data.categoryId,
    summary: data.summary,
    tags: data.tags,
    id: String(id),
    tagArray: data.tags ? data.tags.split(",").filter(Boolean) : [],
    categoryName:
      mockCategories.find((c) => c.id === data.categoryId)?.categoryName ??
      "未分类",
    updatedAt: now(),
  } as MockArticle;
  mockArticles[index] = updated;
  return { ...updated };
};

const publishArticleStatus = async (
  id: string,
  data: { status: string },
): Promise<KnowledgeArticleList> => {
  await sleep();
  const article = mockArticles.find((a) => a.id === String(id));
  if (!article) throw new Error("文章不存在");
  article.status = Number(data.status);
  article.statusText = Number(data.status) === 1 ? "已发布" : "已下线";
  article.updatedAt = now();
  return { ...article };
};

const deleteArticle = async (
  id: string,
): Promise<{ code: number; message: string }> => {
  await sleep();
  const index = mockArticles.findIndex((a) => a.id === String(id));
  if (index >= 0) mockArticles.splice(index, 1);
  return { code: 200, message: "删除成功" };
};

const getConsultationPage = async (params: {
  currentPage?: string;
  size?: string;
  emotionTag?: string;
  total?: number;
}): Promise<ConsultationSessions> => {
  await sleep();
  const current = Number(params.currentPage) || 1;
  const size = Number(params.size) || 10;
  return {
    records: mockConsultations.map((r) => ({ ...r })),
    total: mockConsultations.length,
    size,
    current,
    pages: 1,
  };
};

const getSessionDetail = async (
  sessionId: string,
): Promise<SessionDialogDetail[]> => {
  await sleep(80);
  return mockMessages.filter((m) => String(m.sessionId) === String(sessionId));
};

const getEmotionalPage = async (): Promise<EmotionalResponse> => {
  await sleep();
  return {
    records: mockEmotionals.map((r) => ({ ...r })),
    total: mockEmotionals.length,
    size: 10,
    current: 1,
    pages: 1,
  };
};

const deleteEmotional = async (
  _id: string,
): Promise<{ code: number; message: string }> => {
  await sleep();
  return { code: 200, message: "删除成功" };
};

const getAnalyticsOverview = async (): Promise<AnalyticsOverviewResponse> => {
  await sleep();
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d.toISOString().slice(0, 10);
  });
  return {
    consultationStats: {
      totalSessions: 42,
      avgDurationMinutes: 8,
      dailyTrend: dates.map((date) => ({
        date,
        sessionCount: 3 + (dates.indexOf(date) % 4),
        userCount: 2 + (dates.indexOf(date) % 3),
      })),
    },
    emotionHeatmap: {
      dateRange: `${dates[0]} ~ ${dates[dates.length - 1]}`,
      emotionDistribution: { 平静: 30, 开心: 20, 焦虑: 15, 悲伤: 10 },
      gridData: [],
      peakEmotionTime: "20:00",
    },
    emotionTrend: dates.map((date) => ({
      date,
      avgMoodScore: 6 + (dates.indexOf(date) % 3),
      dominantEmotion: "平静",
      negativeRatio: 0.2,
      positiveRatio: 0.8,
      recordCount: 5 + (dates.indexOf(date) % 4),
    })),
    systemOverview: {
      activeUsers: 18,
      avgMoodScore: 6.5,
      todayNewDiaries: 7,
      todayNewSessions: 12,
      todayNewUsers: 3,
      totalDiaries: 86,
      totalSessions: 142,
      totalUsers: 35,
    },
    userActivity: dates.map((date) => ({
      date,
      activeUsers: 12 + (dates.indexOf(date) % 5),
      consultationUsers: 8,
      diaryUsers: 6,
      newUsers: 2,
    })),
  };
};

/** 统一导出：与真实 admin 接口一一对应的 mock 实现 */
export const mockAdminApi = {
  login,
  logout,
  categoryTree,
  articlePage,
  uploadFile,
  createArticle,
  getArticleDetail,
  updateArticle,
  publishArticleStatus,
  deleteArticle,
  getConsultationPage,
  getSessionDetail,
  getEmotionalPage,
  deleteEmotional,
  getAnalyticsOverview,
};
