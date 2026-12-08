import OpenAI from "openai";

// 通义千问 Qwen 客户端（支持多模态图片识别）
function createQwenClient() {
  const apiKey = process.env.QWEN_API_KEY;
  const baseURL = process.env.QWEN_BASE_URL;
  if (!apiKey) {
    throw new Error("AI 服务未配置，请设置 QWEN_API_KEY 环境变量");
  }
  if (!baseURL) {
    throw new Error("AI 服务未配置，请设置 QWEN_BASE_URL 环境变量");
  }
  return new OpenAI({ apiKey, baseURL });
}

const qwen = process.env.QWEN_API_KEY ? createQwenClient() : null;

export interface RecognizedItem {
  productName?: string;
  ingredientName?: string;
  name?: string;
  brand?: string;
  spec?: string;
  qty?: number;
  unit?: string;
  purchaseUnit?: string;
  unitPrice?: number;
  amount?: number;
  stockUnit?: string;
  stockQty?: number;
  categoryName?: string;
}

// 清洗模型返回内容：去除 markdown 代码块标记及首尾空白
function cleanModelContent(content: string): string {
  return content
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

const ALLOWED_VISION_MODELS = [
  "qwen-vl-max",
  "qwen-vl-plus",
  "qwen2.5-vl-72b-instruct",
  "qwen2.5-vl-7b-instruct",
  "qwen2.5-vl-3b-instruct",
];

const DEFAULT_VISION_MODEL = "qwen-vl-max";

export async function recognizeOutboundSheet(imageBase64: string): Promise<{
  items: RecognizedItem[];
}> {
  if (!qwen) {
    throw new Error("AI 服务未配置，请设置 QWEN_API_KEY 环境变量");
  }

  const configuredModel = process.env.QWEN_MODEL?.trim();
  const model =
    configuredModel && ALLOWED_VISION_MODELS.includes(configuredModel)
      ? configuredModel
      : DEFAULT_VISION_MODEL;

  const prompt = `请识别这张出库单图片，提取所有出库物料信息。以 JSON 格式返回：
{
  "items": [
    { "name": "物料名称", "spec": "规格", "qty": 数量, "unit": "单位" }
  ]
}
要求：
1. name 必须准确识别
2. 只返回 JSON，不要其他文字`;

  const response = await qwen.chat.completions.create({
    model,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: imageBase64 } },
        ],
      },
    ],
    max_tokens: 4096,
  });

  const rawContent = response.choices[0]?.message?.content;
  if (!rawContent) throw new Error("识别失败，AI 返回空内容");

  const content = cleanModelContent(rawContent);
  if (!content) throw new Error("识别失败，AI 返回内容为空");

  try {
    const parsed = JSON.parse(content);

    const extractNumber = (value: unknown): number | undefined => {
      if (value == null) return undefined;
      if (typeof value === "number") return value;
      const match = String(value).match(/\d+\.?\d*/);
      return match ? Number(match[0]) : undefined;
    };

    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items: (parsed.items || []).map((item: any) => {
        let qty: number | undefined;
        let unit: string | undefined;
        if (typeof item.qty === "string") {
          const match = item.qty.match(/(\d+\.?\d*)\s*(.+)/);
          if (match) {
            qty = Number(match[1]);
            unit = match[2].trim();
          } else {
            qty = extractNumber(item.qty);
          }
        } else {
          qty = extractNumber(item.qty);
        }
        if (item.unit) unit = String(item.unit).trim();

        return {
          name: String(item.name || "").trim(),
          spec: item.spec ? String(item.spec).trim() : undefined,
          qty,
          unit,
        };
      }),
    };
  } catch {
    console.error("[AI] 出库单识别结果解析失败，原始内容前 1000 字符:", content.slice(0, 1000));
    throw new Error("识别结果解析失败，AI 未返回合法 JSON");
  }
}
