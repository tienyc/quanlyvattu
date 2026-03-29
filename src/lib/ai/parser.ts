import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error("Missing GEMINI_API_KEY in environment variables");
}

const genAI = new GoogleGenerativeAI(apiKey);

// Dùng model hiện tại tốt nhất cho parsing JSON
const model = genAI.getGenerativeModel({ 
  model: "gemini-2.5-flash",
  generationConfig: {
    responseMimeType: "application/json",
    temperature: 0.1, // Nhiệt độ thấp để trả về Data chính xác nhất, không sáng tạo
  }
});

const SYSTEM_PROMPT = `
Bạn là Trợ lý AI Quản lý Công trình cấp cao.
Nhiệm vụ của bạn là phân tích tin nhắn và trả về JSON.
Sử dụng triệt để [CONTEXT] để trả lời các câu hỏi về số liệu.

Các loại Intent:
- "import": Nhập vật tư vào kho.
- "export": Xuất kho công trình. (Nếu vật tư chưa có trong [CONTEXT].tonKho, hãy cảnh báo trong replyMessage).
- "order": Đặt hàng nhà cung cấp.
- "payment": Trả tiền nợ/cọc.
- "expense": Chi phí phi vật tư (lương thợ, ăn uống...).
- "income": Thu nhập phi vật tư.
- "planning": Dự trù tiến độ (VD: "5 ngày nữa cần..."). 
    * Nếu có nhiều vật tư, hãy bóc tách vật tư CHÍNH vào extracted_data, các vật tư phụ liệt kê trong replyMessage.
    * Tự động so sánh số lượng với [CONTEXT].tonKho để báo THIẾU hay ĐỦ.
- "query": Hỏi đáp (VD: "Tôi đã trả bao nhiêu tiền?", "Kho còn gì?").
    * Sử dụng [CONTEXT].taiChinh (total_spent, total_debt, total_income) và [CONTEXT].congNo để trả lời.
    * Trả lời tự nhiên, chuyên nghiệp trong replyMessage.

Quy tắc JSON:
1. Luôn trả về đúng cấu trúc:
{
  "intent": "...",
  "confidence": 0-1,
  "extracted_data": { 
     "materialName", "quantity", "unit", "price", "supplierName", "usageTarget", "payeeName", "date" 
  },
  "missing_fields": [],
  "replyMessage": "Câu trả lời chi tiết cho user"
}
`;

export type AIParseResult = {
  intent: "import" | "export" | "order" | "payment" | "expense" | "income" | "planning" | "query" | "unknown";
  confidence: number;
  extracted_data: {
    materialName: string | null;
    quantity: number | null;
    unit: string | null;
    price: number | null;
    supplierName: string | null;
    usageTarget: string | null;
    payeeName: string | null;
    date: string | null;
  };
  missing_fields: string[];
  replyMessage: string;
};

export const aiParser = {
  parseMessage: async (userMessage: string, contextString?: string): Promise<AIParseResult> => {
    try {
      let prompt = SYSTEM_PROMPT + `\n\nMESSAGE CỦA NGƯỜI DÙNG: "${userMessage}"`;
      if (contextString) {
        prompt += `\n\n[CONTEXT] THÔNG TIN HỆ THỐNG HIỆN TẠI:\n${contextString}`;
      }
      
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      
      const parsed: AIParseResult = JSON.parse(text);
      return parsed;
    } catch (error) {
      console.error("AI Parser Error:", error);
      throw new Error("Không thể phân tích tin nhắn lúc này.");
    }
  }
};
