export const fileBaseUrl = "http://159.75.169.224:1235";

/**
 * 流式输出速度（仅 mock 生效）
 * 真实后端下 delta 节奏由模型决定，此处只模拟"打字机"推送速度
 */
export const mockStreamConfig = {
  /** 单个 delta 携带的字符数 */
  chunkSize: 3,
  /** 两个 delta 之间的间隔（毫秒），值越小吐字越快 */
  intervalMs: 35,
};
