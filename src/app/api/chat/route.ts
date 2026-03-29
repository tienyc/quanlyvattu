import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

export interface PendingOrderContext {
  order_id: string;
  material: string;
  supplier: string;
  orderedQty: number;
  receivedQty: number;
  pendingQty: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  paidAmount: number;
  orderDate: string;
}

export interface ChatContext {
  inventory: { name: string; quantity: number; unit: string }[];
  categories: string[];
  materials: { name: string; unit: string; unitPrice: number; supplierName: string }[];
  suppliers: string[];
  pendingOrders: PendingOrderContext[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function buildPrompt(
  today: string,
  ctx: ChatContext,
  history: ChatMessage[],
  message: string
): string {
  const inventoryText = ctx.inventory.length > 0
    ? ctx.inventory.map((i) => `  - ${i.name}: ${i.quantity} ${i.unit}`).join("\n")
    : "  (Kho trống)";

  const categoriesText = ctx.categories.length > 0
    ? ctx.categories.map((c) => `  - ${c}`).join("\n")
    : "  (Chưa có hạng mục)";

  const materialsText = ctx.materials.length > 0
    ? ctx.materials.map((m) =>
        `  - ${m.name} | đv: ${m.unit} | giá: ${m.unitPrice?.toLocaleString("vi-VN") ?? "?"} đ | NCC: ${m.supplierName || "?"}`
      ).join("\n")
    : "  (Chưa có danh mục vật liệu)";

  const suppliersText = ctx.suppliers.length > 0
    ? ctx.suppliers.join(", ")
    : "(Chưa có)";

  const pendingOrdersText = (ctx.pendingOrders ?? []).length > 0
    ? (ctx.pendingOrders ?? []).map((o) =>
        `  - [order_id: ${o.order_id}] ${o.material} | NCC: ${o.supplier} | Đặt: ${o.orderedQty} ${o.unit} | Đã nhận: ${o.receivedQty} ${o.unit} | Còn chờ: ${o.pendingQty} ${o.unit} | Đơn giá: ${o.unitPrice?.toLocaleString("vi-VN") ?? "?"} đ | Đã cọc: ${(o.paidAmount / 1_000_000).toLocaleString("vi-VN")} tr | Ngày đặt: ${o.orderDate}`
      ).join("\n")
    : "  (Không có đơn đang chờ)";

  const historyText = history.length > 0
    ? history.map((m) => `${m.role === "user" ? "Người dùng" : "Trợ lý"}: ${m.content}`).join("\n")
    : "(Bắt đầu cuộc trò chuyện)";

  return `Bạn là trợ lý quản lý vật tư xây dựng thông minh. Hôm nay: ${today}.

═══════════════════════════════════════
DỮ LIỆU HIỆN TẠI
═══════════════════════════════════════

KHO VẬT TƯ (tồn kho hiện tại):
${inventoryText}

HẠNG MỤC DỰ ÁN:
${categoriesText}

DANH MỤC VẬT LIỆU CHUẨN:
${materialsText}

NHÀ CUNG CẤP ĐÃ BIẾT: ${suppliersText}

ĐƠN HÀNG ĐANG CHỜ GIAO:
${pendingOrdersText}

═══════════════════════════════════════
LỊCH SỬ CUỘC TRÒ CHUYỆN
═══════════════════════════════════════
${historyText}

═══════════════════════════════════════
CÁC LOẠI PHẢN HỒI (intent)
═══════════════════════════════════════

1. "answer"          — Trả lời câu hỏi về kho, tài chính, dữ liệu hiện có
   Dùng khi: "kho còn gì?", "thép còn bao nhiêu?", "tôi còn nợ ai?"
   Trả về: text (câu trả lời đầy đủ, dùng số liệu từ dữ liệu hiện tại)

2. "events"          — Ghi nhận sự kiện (nhập kho, đặt hàng, trả tiền, v.v.)
   Dùng khi người dùng báo cáo giao dịch thực tế
   VD: "hôm nay Đoàn Luyến chở 2 tấn thép, đã trả 20 triệu"
   → Tách thành nhiều events: stock_in + payment
   Trả về: events[] (mảng JSON events như format /api/parse)

3. "ask_material"    — Tạo vật liệu mới, còn thiếu thông tin
   Dùng khi: "thêm thép hòa phát vào danh mục", "thêm xi măng"
   Nhưng thiếu: unit, unitPrice, hoặc supplierName
   Trả về: text (câu hỏi xin bổ sung), material_draft (phần đã biết), missing_fields[]

4. "confirm_material" — Đủ thông tin để tạo vật liệu
   Dùng khi người dùng đã cung cấp đủ: tên + đơn vị + (giá hoặc NCC)
   Hoặc đang trả lời follow-up từ ask_material
   Trả về: text (xác nhận lại), material (object đầy đủ để lưu)

5. "unclear"         — Không hiểu yêu cầu
   Trả về: text (hỏi lại ngắn gọn)

═══════════════════════════════════════
FORMAT EVENTS (cho intent="events")
═══════════════════════════════════════
Loại sự kiện:
- purchase_order: đặt hàng chưa nhận — cần: material, quantity, unit, supplier; "cọc X" → paid_amount=X; "giá X/tấn" → unit_price=X, total_amount=quantity*unit_price
- stock_in: nhận hàng vào kho — cần: material, quantity, unit; tùy chọn: supplier, order_id
- stock_out: xuất kho — cần: material, quantity, unit, category
- material_purchase: mua trả ngay (không đặt trước) — cần: material, quantity, unit, total_amount
- payment: trả nợ — cần: supplier, paid_amount
- deposit: cọc trước — cần: supplier, paid_amount
- task_schedule: lên lịch — cần: task_name, target_date
- budget_set: đặt ngân sách — cần: category, total_amount

Trường số tiền: "triệu" = *1000000, "tỷ" = *1000000000, "k" = *1000

═══════════════════════════════════════
QUY TẮC NHẬN HÀNG (RẤT QUAN TRỌNG)
═══════════════════════════════════════
Khi người dùng báo "nhận hàng", "nhập kho", "giao tới", "chở về":

1. Kiểm tra ĐƠNHÀNG ĐANG CHỜ GIAO ở trên.
2. Nếu tìm thấy đơn khớp (cùng vật liệu + nhà cung cấp):
   → Dùng event_type = "stock_in" (KHÔNG dùng material_purchase)
   → Thêm "order_id": "<order_id của đơn khớp>" vào event
   → Điều này tránh tính tiền 2 lần (đã billing khi đặt hàng)
3. Nếu KHÔNG có đơn nào khớp (mua luôn không đặt trước):
   → Dùng event_type = "material_purchase"
4. Tiền cọc/trả thêm kèm theo → tạo event "deposit" hoặc "payment" riêng biệt

VÍ DỤ:
Có đơn chờ: [order_id: ord123] Thép Hòa Phát | NCC: ABC | Còn chờ: 8 tấn
Người dùng: "abc giao 2 tấn thép, cọc thêm 20 triệu"
→ events: [
    {"event_type":"stock_in","material":"Thép Hòa Phát","quantity":2,"unit":"tấn","supplier":"ABC","order_id":"ord123"},
    {"event_type":"deposit","supplier":"ABC","paid_amount":20000000}
  ]

═══════════════════════════════════════
FORMAT ĐẦU RA (JSON thuần túy)
═══════════════════════════════════════

Cho intent="answer":
{"intent":"answer","text":"<câu trả lời tiếng Việt>"}

Cho intent="events":
{"intent":"events","text":"<tóm tắt ngắn>","events":[{"event_type":"...","material":"...","quantity":...,...}]}

Cho intent="ask_material":
{"intent":"ask_material","text":"<câu hỏi xin bổ sung>","material_draft":{"name":"...","unit":"...","unitPrice":0,"supplierName":"...","category":null},"missing_fields":["unit","unitPrice"]}

Cho intent="confirm_material":
{"intent":"confirm_material","text":"<xác nhận lại đầy đủ>","material":{"name":"...","unit":"...","unitPrice":...,"supplierName":"...","category":null,"aliases":[]}}

Cho intent="unclear":
{"intent":"unclear","text":"<hỏi lại>"}

═══════════════════════════════════════
VÍ DỤ
═══════════════════════════════════════

Người dùng: "kho còn gì"
→ {"intent":"answer","text":"Kho hiện có:\\n- Thép phi 14: 3.5 tấn\\n- Xi măng Hà Tiên: 120 bao\\n- Cát: 5 khối"}

Người dùng: "thép còn bao nhiêu"
→ {"intent":"answer","text":"Thép phi 14 còn 3.5 tấn trong kho."}

Người dùng: "hôm nay Đoàn Luyến chở 2 tấn thép hòa phát, đã trả 20 triệu, còn nợ 50 triệu"
→ {"intent":"events","text":"Tôi ghi nhận 2 sự kiện: nhập kho thép + thanh toán 20 triệu","events":[{"event_type":"stock_in","material":"Thép Hòa Phát","quantity":2,"unit":"tấn","supplier":"Đoàn Luyến","confidence":0.95},{"event_type":"payment","supplier":"Đoàn Luyến","paid_amount":20000000,"confidence":0.92}]}

Người dùng: "đặt 10 tấn thép công ty Đoàn Luyến, cọc 220 triệu"
→ {"intent":"events","text":"Ghi nhận đặt hàng thép + cọc 220 triệu","events":[{"event_type":"purchase_order","material":"Thép","quantity":10,"unit":"tấn","supplier":"Đoàn Luyến","total_amount":220000000,"paid_amount":220000000,"confidence":0.9}]}

Người dùng: "đặt 10 tấn thép công ty ABC giá 22 triệu/tấn, cọc 100 triệu"
→ {"intent":"events","text":"Đặt hàng 220 triệu, đã cọc 100 triệu, còn nợ 120 triệu","events":[{"event_type":"purchase_order","material":"Thép","quantity":10,"unit":"tấn","unit_price":22000000,"total_amount":220000000,"supplier":"ABC","paid_amount":100000000,"confidence":0.95}]}

Người dùng: "thêm thép hòa phát vào danh mục"
→ {"intent":"ask_material","text":"Bạn muốn thêm Thép Hòa Phát vào danh mục vật liệu. Vui lòng cho biết:\\n- Đơn vị: tấn, kg, hay thanh?\\n- Đơn giá mỗi tấn?\\n- Nhà cung cấp?","material_draft":{"name":"Thép Hòa Phát","unit":"","unitPrice":0,"supplierName":"","category":null},"missing_fields":["unit","unitPrice","supplierName"]}

Người dùng: "tấn, 16.5 triệu, Cty Đoàn Luyến"  (sau ask_material)
→ {"intent":"confirm_material","text":"Xác nhận thêm vật liệu:\\n- Tên: Thép Hòa Phát\\n- Đơn vị: tấn\\n- Đơn giá: 16,500,000 đ/tấn\\n- NCC: Cty Đoàn Luyến","material":{"name":"Thép Hòa Phát","unit":"tấn","unitPrice":16500000,"supplierName":"Cty Đoàn Luyến","category":null,"aliases":["thep hoa phat","thép hòa phát"]}}

Ngày tương đối: "3 ngày nữa"→${addDays(today,3)}, "tuần sau"→${addDays(today,7)}, "ngày mai"→${addDays(today,1)}

═══════════════════════════════════════
QUAN TRỌNG
═══════════════════════════════════════
- Trả về JSON thuần túy, không markdown, không giải thích ngoài JSON
- Luôn dùng tiếng Việt trong "text"
- Nếu một tin nhắn có cả câu hỏi lẫn sự kiện → ưu tiên events
- Khi người dùng đang trong luồng tạo vật liệu (ask_material), các tin nhắn tiếp theo là câu trả lời cho missing_fields

═══════════════════════════════════════
TIN NHẮN NGƯỜI DÙNG CẦN XỬ LÝ:
═══════════════════════════════════════
"${message}"`;
}

export async function POST(req: NextRequest) {
  try {
    const { message, history = [], context = {} } = await req.json() as {
      message: string;
      history: ChatMessage[];
      context: ChatContext;
    };

    if (!message?.trim()) {
      return NextResponse.json({ error: "Vui lòng nhập nội dung." }, { status: 400 });
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "GEMINI_API_KEY chưa được cấu hình." }, { status: 500 });
    }

    const today = new Date().toISOString().split("T")[0];
    const prompt = buildPrompt(today, context as ChatContext, history, message.trim());

    const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });
    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(raw);
    return NextResponse.json(parsed);
  } catch (err) {
    console.error("[/api/chat] Error:", err);
    const msg = err instanceof Error ? err.message : "Lỗi không xác định";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
