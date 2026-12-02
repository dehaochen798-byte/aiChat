import axios from "axios";
import { ElMessage } from "element-plus";
import { resolveResponseDecision } from "./responseDecision";

const service = axios.create({
  baseURL: "/api",
  timeout: 5000,
});

service.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers["Authorization"] = "Bearer " + token;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

service.interceptors.response.use(
  (response) => {
    const decision = resolveResponseDecision(
      response.data,
      response.config.url,
    );

    if (decision.type === "success") {
      return decision.data;
    }

    // c. 登录过期统一清 token + userInfo（登录请求也清，但不跳转）
    if (decision.clearCredentials) {
      localStorage.removeItem("token");
      localStorage.removeItem("userInfo");
    }

    ElMessage.error(decision.message);

    if (decision.redirectToLogin) {
      window.location.href = "/auth/login";
    }

    // b/d. 失败一律 reject Error 实例，不再把原始 response 当成功返回
    return Promise.reject(new Error(decision.message));
  },
  (error) => {
    return Promise.reject(error);
  },
);

export default service;
