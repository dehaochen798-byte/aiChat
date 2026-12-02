import service from "@/utils/request";
import { mockAdminApi } from "@/api/mockAdmin";
import type { LoginResponse } from "@/type/login";
import type {
  KnowledgeArticleList,
  KnowledgeArticleResponse,
  KnowledgeFormData,
  KnowledgeResponse,
} from "@/type/knowledge";
import type {
  ConsultationSessions,
  SessionDialogDetail,
} from "@/type/Consultations";
import type { EmotionalQuery, EmotionalResponse } from "@/type/Emotional";
import type { AnalyticsOverviewResponse } from "@/type/DashBoard";

/** 管理后台接口传输层：真实实现与 mock 实现保持同一组方法签名 */
interface AdminTransport {
  login: (data: {
    username: string;
    password: string;
  }) => Promise<LoginResponse>;
  logout: () => Promise<unknown>;
  categoryTree: () => Promise<KnowledgeResponse[]>;
  articlePage: (params: {
    title?: string;
    categoryId?: string;
    status?: string;
    authorName?: string;
    currentPage?: string;
    size?: string;
  }) => Promise<KnowledgeArticleResponse>;
  uploadFile: (
    file: File,
    businessInfo: { businessId: string },
  ) => Promise<{ filePath: string }>;
  createArticle: (data: KnowledgeFormData) => Promise<KnowledgeArticleList>;
  getArticleDetail: (id: string) => Promise<KnowledgeArticleList>;
  updateArticle: (
    id: string,
    data: KnowledgeFormData,
  ) => Promise<KnowledgeArticleList>;
  publishArticleStatus: (
    id: string,
    data: { status: string },
  ) => Promise<KnowledgeArticleList>;
  deleteArticle: (id: string) => Promise<{ code: number; message: string }>;
  getConsultationPage: (params: {
    currentPage?: string;
    size?: string;
    emotionTag?: string;
    total?: number;
  }) => Promise<ConsultationSessions>;
  getSessionDetail: (sessionId: string) => Promise<SessionDialogDetail[]>;
  getEmotionalPage: (params: EmotionalQuery) => Promise<EmotionalResponse>;
  deleteEmotional: (id: string) => Promise<{ code: number; message: string }>;
  getAnalyticsOverview: () => Promise<AnalyticsOverviewResponse>;
}

const realAdminTransport: AdminTransport = {
  login: (data) => service({ url: "/user/login", method: "post", data }),
  logout: () => service.post("/user/logout"),
  categoryTree: () => service.get("/knowledge/category/tree"),
  articlePage: (params) => service.get("/knowledge/article/page", { params }),
  uploadFile: (file, businessInfo) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("businessType", "ARTICLE");
    formData.append("businessId", businessInfo.businessId);
    formData.append("businessField", "cover");
    return service.post("/file/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  createArticle: (data) => service.post("/knowledge/article", data),
  getArticleDetail: (id) => service.get(`/knowledge/article/${id}`),
  updateArticle: (id, data) => service.put(`/knowledge/article/${id}`, data),
  publishArticleStatus: (id, data) =>
    service.put(`/knowledge/article/${id}/status`, data),
  deleteArticle: (id) => service.delete(`/knowledge/article/${id}`),
  getConsultationPage: (params) =>
    service.get("/psychological-chat/sessions", { params }),
  getSessionDetail: (sessionId) =>
    service.get(`/psychological-chat/sessions/${sessionId}/messages`),
  getEmotionalPage: (params) =>
    service.get("/emotion-diary/admin/page", { params }),
  deleteEmotional: (id) => service.delete(`/emotion-diary/admin/${id}`),
  getAnalyticsOverview: () => service.get("/data-analytics/overview"),
};

// 唯一开关：.env.development 中 VITE_MOCK_ADMIN=1 时使用内存 mock
const USE_MOCK = import.meta.env.DEV && import.meta.env.VITE_MOCK_ADMIN === "1";
const adminTransport: AdminTransport = USE_MOCK
  ? mockAdminApi
  : realAdminTransport;

export const login = (data: {
  username: string;
  password: string;
}): Promise<LoginResponse> => adminTransport.login(data);

export const logout = () => adminTransport.logout();

export const categoryTree = (): Promise<KnowledgeResponse[]> =>
  adminTransport.categoryTree();

export const articlePage = (params: {
  title?: string;
  categoryId?: string;
  status?: string;
  authorName?: string;
  currentPage?: string;
  size?: string;
}): Promise<KnowledgeArticleResponse> => adminTransport.articlePage(params);

export const uploadFile = (
  file: File,
  businessInfo: { businessId: string },
): Promise<{ filePath: string }> =>
  adminTransport.uploadFile(file, businessInfo);

export const createArticle = (
  data: KnowledgeFormData,
): Promise<KnowledgeArticleList> => adminTransport.createArticle(data);

export const getArticleDetail = (id: string): Promise<KnowledgeArticleList> =>
  adminTransport.getArticleDetail(id);

export const updateArticle = (
  id: string,
  data: KnowledgeFormData,
): Promise<KnowledgeArticleList> => adminTransport.updateArticle(id, data);

export const publishArticleStatus = (
  id: string,
  data: { status: string },
): Promise<KnowledgeArticleList> =>
  adminTransport.publishArticleStatus(id, data);

export const deleteArticle = (
  id: string,
): Promise<{ code: number; message: string }> =>
  adminTransport.deleteArticle(id);

export const getConsultationPage = (params: {
  currentPage?: string;
  size?: string;
  emotionTag?: string;
  total?: number;
}): Promise<ConsultationSessions> => adminTransport.getConsultationPage(params);

export const getSessionDetail = (
  sessionId: string,
): Promise<SessionDialogDetail[]> => adminTransport.getSessionDetail(sessionId);

export const getEmotionalPage = (
  params: EmotionalQuery,
): Promise<EmotionalResponse> => adminTransport.getEmotionalPage(params);

export const deleteEmotional = (
  id: string,
): Promise<{ code: number; message: string }> =>
  adminTransport.deleteEmotional(id);

export const getAnalyticsOverview = (): Promise<AnalyticsOverviewResponse> =>
  adminTransport.getAnalyticsOverview();
