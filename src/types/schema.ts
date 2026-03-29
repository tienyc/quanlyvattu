export type EventType =
  | "material_purchase"   // Mua hàng đơn giản (trả ngay, không cần theo dõi giao hàng)
  | "material_delivery"   // Nhập kho đơn giản (không liên kết đơn hàng)
  | "material_usage"      // Xuất kho (backward compat)
  | "budget_set"          // Đặt ngân sách hạng mục
  | "task_schedule"       // Lên kế hoạch / nhắc nhở
  | "payment"             // Thanh toán nợ cho nhà cung cấp
  | "deposit"             // Cọc tiền trước khi nhận hàng
  // Phase 8 — Purchase Order flow
  | "purchase_order"      // Đặt hàng (tạo đơn hàng, chưa nhận hàng)
  | "stock_in"            // Nhập kho có liên kết đơn hàng
  | "stock_out"           // Xuất kho bắt buộc kèm hạng mục
  | "expense"             // Chi phí phi vật tư (lương thợ, giải phóng mặt bằng)
  | "income"              // Thu nhập (hoàn tiền, thu phát sinh)
  | "unknown";

export type EventStatus = "pending_review" | "confirmed" | "corrected";

export interface EventData {
  material?: string | null;
  quantity?: number | null;
  unit?: string | null;
  price?: number | null;
  total_amount?: number | null;
  paid_amount?: number | null;
  supplier?: string | null;
  task_name?: string | null;
  category?: string | null;
  target_date?: string | null;
  notes?: string | null;
  // Phase 8
  order_id?: string | null;      // Liên kết stock_in → purchase_order
  unit_price?: number | null;    // Đơn giá (purchase_order)
  expected_date?: string | null; // Ngày dự kiến giao hàng
  // Phase 9 - General Finance
  payee_name?: string | null;
  amount?: number | null;
  usage_target?: string | null;
}

export interface SystemEvent {
  version: "1.0";
  event_id: string;
  raw_id: string;
  event_type: EventType;
  timestamp: string;
  status: EventStatus;
  data: EventData;
  confidence: number;
}

export interface RawLog {
  id: string;
  timestamp: string;
  input_type: "text" | "voice" | "image" | "manual_form";
  content: string;
}

// ─── Phase 8: Purchase Order ─────────────────────────────────────────────────

export type OrderStatus = "pending" | "partial" | "complete" | "cancelled";

export interface PurchaseOrderItem {
  orderId: string;
  supplierName: string;
  supplierId: string;
  material: string;
  materialId: string;
  orderedQty: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  paidAmount: number;       // Đã cọc / trả
  receivedQty: number;      // Đã nhận vào kho
  pendingQty: number;       // Còn chờ giao = orderedQty - receivedQty
  status: OrderStatus;
  category: string | null;
  expectedDate: string | null;
  notes: string | null;
  createdByEvent: string;
  orderDate: string;
  updatedAt: string;
}

// ─── Inventory movement log ───────────────────────────────────────────────────

export type MovementType = "in" | "out";

export interface InventoryMovement {
  movementId: string;
  eventId: string;
  material: string;
  materialId: string;
  movementType: MovementType;
  quantity: number;
  unit: string;
  supplier: string | null;
  category: string | null;
  orderId: string | null;
  timestamp: string;
}

// ─── Task ─────────────────────────────────────────────────────────────────────

export interface TaskItem {
  taskId: string;
  event_id: string;
  task_name: string;
  category: string | null;
  target_date: string;
  notes: string | null;
  material: string | null;
  quantity: number | null;
  unit: string | null;
  status: "pending" | "done" | "overdue";
  created_at: string;
  updated_at: string;
}

// ─── Phase 9: Settings — Master Data ─────────────────────────────────────────

export interface CategoryItem {
  id: string;
  name: string;         // Tên hạng mục, vd: "Móng", "Cột & Dầm", "Sàn tầng 1"
  description?: string;
}

export interface MaterialMaster {
  materialId: string;
  name: string;         // Tên chuẩn, vd: "Xi măng Hà Tiên"
  aliases: string[];    // Tên khác: ["xi mang", "ximang"]
  unit: string;         // Đơn vị mặc định: "bao"
  unitPrice: number;    // Đơn giá mặc định (VNĐ)
  supplierName: string;
  supplierId: string;
  category: string | null;
  updatedAt: string;
}

// ─── Finance ──────────────────────────────────────────────────────────────────

export interface SupplierDebtItem {
  id: string;
  companyName: string;
  total_billed: number;
  total_paid: number;
  total_deposit: number;
  debt: number;
  overpaid: number;
  lastUpdatedAt: string;
}

export interface BudgetItem {
  id: string;
  categoryName: string;
  allocated_budget: number;
  total_spent: number;
  remaining: number;
}
