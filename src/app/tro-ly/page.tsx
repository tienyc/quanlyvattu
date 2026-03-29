"use client";

import { useState, useRef, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import { SystemEvent, EventType, MaterialMaster, CategoryItem, TaskItem } from "@/types/schema";
import BottomNav from "@/components/BottomNav";
import { useProject } from "@/lib/context/ProjectContext";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ParsedRow {
  event_id: string;
  event_type: EventType;
  material: string;
  quantity: number | null;
  unit: string;
  price: number | null;
  total_amount: number | null;
  paid_amount: number | null;
  supplier: string;
  category: string;
  task_name: string;
  target_date: string;
  notes: string;
  confidence: number;
}

type MessageType =
  | { type: "user"; text: string }
  | { type: "answer"; text: string }
  | { type: "events"; text: string; rows: ParsedRow[] }
  | { type: "ask_material"; text: string; draft: Partial<MaterialMaster>; missing: string[] }
  | { type: "confirm_material"; text: string; material: Omit<MaterialMaster, "materialId" | "updatedAt"> }
  | { type: "error"; text: string };

const FIELD_LABELS: Record<string, string> = {
  name: "Tên vật liệu",
  unit: "Đơn vị",
  unitPrice: "Đơn giá",
  supplierName: "Nhà cung cấp",
  category: "Hạng mục",
};

const EVENT_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  purchase_order:    { label: "Đặt hàng",  icon: "receipt_long",  color: "text-[#7c3aed]" },
  stock_in:          { label: "Nhập kho",  icon: "move_to_inbox", color: "text-[#16a34a]" },
  stock_out:         { label: "Xuất kho",  icon: "outbox",        color: "text-[#003fb1]" },
  material_purchase: { label: "Mua ngay",  icon: "shopping_cart", color: "text-[#003fb1]" },
  payment:           { label: "Trả nợ",    icon: "payments",      color: "text-[#16a34a]" },
  deposit:           { label: "Cọc tiền",  icon: "savings",       color: "text-[#16a34a]" },
  task_schedule:     { label: "Nhắc nhở",  icon: "notifications", color: "text-[#f59e0b]" },
  budget_set:        { label: "Ngân sách", icon: "pie_chart",     color: "text-[#f59e0b]" },
};

const NEEDS_CATEGORY: EventType[] = ["stock_out", "task_schedule", "budget_set", "purchase_order", "stock_in"];
const NEEDS_SUPPLIER: EventType[] = ["purchase_order", "payment", "deposit"];

function fmtMoney(n: number) {
  if (!n) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;
  return n.toLocaleString("vi-VN") + " đ";
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function EventConfirmCard({
  rows, cats, onConfirm, onDiscard, isConfirming,
}: {
  rows: ParsedRow[];
  cats: CategoryItem[];
  onConfirm: (rows: ParsedRow[]) => void;
  onDiscard: () => void;
  isConfirming: boolean;
}) {
  const [localRows, setLocalRows] = useState(rows);

  function update(idx: number, field: keyof ParsedRow, value: string | number | null | EventType) {
    setLocalRows((prev) => prev.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  }

  const totalErrors = localRows.reduce((sum, r) => {
    let e = 0;
    if (NEEDS_CATEGORY.includes(r.event_type) && !r.category) e++;
    if (NEEDS_SUPPLIER.includes(r.event_type) && !r.supplier) e++;
    return sum + e;
  }, 0);

  return (
    <div className="bg-white rounded-2xl shadow-md border border-[#e9edff] overflow-hidden">
      <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-[#f1f3ff]">
        <span className="font-bold text-[#141b2b] text-sm">📋 {localRows.length} mục cần xác nhận</span>
        <button onClick={onDiscard} className="text-xs text-[#737686]">Bỏ qua</button>
      </div>

      {localRows.map((row, idx) => {
        const meta = EVENT_LABELS[row.event_type] ?? { label: row.event_type, icon: "info", color: "text-[#737686]" };
        const missingCat = NEEDS_CATEGORY.includes(row.event_type) && !row.category;
        const missingSupp = NEEDS_SUPPLIER.includes(row.event_type) && !row.supplier;
        return (
          <div key={row.event_id} className={`px-4 py-3 space-y-2 border-b border-[#f1f3ff] last:border-0 ${(missingCat || missingSupp) ? "border-l-4 border-l-[#f59e0b]" : ""}`}>
            {/* Row header */}
            <div className="flex items-center gap-2">
              <span className={`material-symbols-outlined ${meta.color}`} style={{ fontSize: "18px" }}>{meta.icon}</span>
              <span className="text-xs font-bold text-[#434654]">{meta.label}</span>
              {missingCat && <span className="text-[10px] bg-[#f59e0b]/15 text-[#854d0e] px-2 py-0.5 rounded-full font-bold">⚠ Thiếu hạng mục</span>}
              {missingSupp && <span className="text-[10px] bg-[#f59e0b]/15 text-[#854d0e] px-2 py-0.5 rounded-full font-bold">⚠ Thiếu công ty</span>}
            </div>

            {/* Key fields */}
            <div className="grid grid-cols-2 gap-2">
              {row.material && (
                <div>
                  <label className="text-[10px] text-[#737686] font-bold uppercase">Vật tư</label>
                  <input value={row.material} onChange={(e) => update(idx, "material", e.target.value)}
                    className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-1 focus:ring-[#003fb1]" />
                </div>
              )}
              {row.quantity != null && (
                <div>
                  <label className="text-[10px] text-[#737686] font-bold uppercase">Số lượng</label>
                  <input type="number" value={row.quantity ?? ""} onChange={(e) => update(idx, "quantity", parseFloat(e.target.value) || 0)}
                    className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-1 focus:ring-[#003fb1]" />
                </div>
              )}
              {row.supplier !== undefined && (
                <div className={missingSupp ? "ring-2 ring-[#f59e0b] rounded-xl" : ""}>
                  <label className="text-[10px] text-[#737686] font-bold uppercase">
                    Công ty {NEEDS_SUPPLIER.includes(row.event_type) && <span className="text-[#ba1a1a]">*</span>}
                  </label>
                  <input value={row.supplier} onChange={(e) => update(idx, "supplier", e.target.value)}
                    placeholder="Nhà cung cấp"
                    className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-1 focus:ring-[#003fb1]" />
                </div>
              )}
              {NEEDS_CATEGORY.includes(row.event_type) && (
                <div className={missingCat ? "ring-2 ring-[#f59e0b] rounded-xl" : ""}>
                  <label className="text-[10px] text-[#737686] font-bold uppercase">
                    Hạng mục {NEEDS_CATEGORY.includes(row.event_type) && <span className="text-[#ba1a1a]">*</span>}
                  </label>
                  <select value={row.category} onChange={(e) => update(idx, "category", e.target.value)}
                    className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-1 focus:ring-[#003fb1] appearance-none">
                    <option value="">— Chọn hạng mục —</option>
                    {cats.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
              )}
              {row.paid_amount != null && (
                <div className="col-span-2">
                  <label className="text-[10px] text-[#737686] font-bold uppercase">Số tiền</label>
                  <p className="text-sm font-bold text-[#16a34a] mt-0.5">{fmtMoney(row.paid_amount)}</p>
                </div>
              )}
            </div>
          </div>
        );
      })}

      <div className="px-4 py-3 space-y-2">
        {totalErrors > 0 && (
          <p className="text-xs text-[#854d0e] font-bold bg-[#f59e0b]/10 px-3 py-2 rounded-xl text-center">
            ⚠ Còn {totalErrors} trường chưa điền — vẫn có thể xác nhận
          </p>
        )}
        <button
          onClick={() => onConfirm(localRows)}
          disabled={isConfirming}
          className="w-full py-3 bg-[#003fb1] text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-60"
        >
          {isConfirming
            ? <><span className="material-symbols-outlined animate-spin" style={{ fontSize: "18px" }}>autorenew</span> Đang lưu...</>
            : <><span className="material-symbols-outlined" style={{ fontSize: "18px" }}>check_circle</span> Xác nhận {localRows.length} mục</>
          }
        </button>
      </div>
    </div>
  );
}

function MaterialConfirmCard({
  material, onConfirm, onDiscard, isSaving,
}: {
  material: Omit<MaterialMaster, "materialId" | "updatedAt">;
  onConfirm: (m: Omit<MaterialMaster, "materialId" | "updatedAt">) => void;
  onDiscard: () => void;
  isSaving: boolean;
}) {
  const [m, setM] = useState(material);
  return (
    <div className="bg-white rounded-2xl shadow-md border border-[#dbe1ff] overflow-hidden">
      <div className="bg-[#e9edff] px-4 py-3 flex items-center gap-2">
        <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "20px" }}>inventory_2</span>
        <span className="font-bold text-[#141b2b] text-sm">Thêm vào danh mục vật liệu</span>
      </div>
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-[10px] text-[#737686] font-bold uppercase">Tên vật liệu</label>
            <input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })}
              className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1]" />
          </div>
          <div>
            <label className="text-[10px] text-[#737686] font-bold uppercase">Đơn vị</label>
            <input value={m.unit} onChange={(e) => setM({ ...m, unit: e.target.value })}
              className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1]" />
          </div>
          <div>
            <label className="text-[10px] text-[#737686] font-bold uppercase">Đơn giá (VNĐ)</label>
            <input type="number" value={m.unitPrice || ""} onChange={(e) => setM({ ...m, unitPrice: parseFloat(e.target.value) || 0 })}
              className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1]" />
          </div>
          <div className="col-span-2">
            <label className="text-[10px] text-[#737686] font-bold uppercase">Nhà cung cấp</label>
            <input value={m.supplierName} onChange={(e) => setM({ ...m, supplierName: e.target.value })}
              className="w-full mt-0.5 px-3 py-2 bg-[#f1f3ff] rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1]" />
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <button onClick={onDiscard} className="flex-1 h-10 bg-[#f1f3ff] text-[#434654] font-bold rounded-xl text-sm active:scale-95 transition-all">
            Huỷ
          </button>
          <button onClick={() => onConfirm(m)} disabled={!m.name.trim() || isSaving}
            className="flex-1 h-10 bg-[#1a56db] text-white font-bold rounded-xl text-sm flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50 shadow-md">
            {isSaving
              ? <span className="material-symbols-outlined animate-spin" style={{ fontSize: "16px" }}>autorenew</span>
              : <><span className="material-symbols-outlined" style={{ fontSize: "16px" }}>add</span> Thêm vào danh mục</>
            }
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const QUICK_PROMPTS = [
  { icon: "inventory_2",  label: "Kho còn gì?",          text: "Kho hiện tại còn những gì?" },
  { icon: "payments",     label: "Đang nợ ai?",           text: "Tôi đang nợ những nhà cung cấp nào?" },
  { icon: "add_circle",   label: "Thêm vật liệu",         text: "Thêm vật liệu mới vào danh mục" },
  { icon: "move_to_inbox",label: "Nhập kho",               text: "Nhập kho: " },
  { icon: "receipt_long", label: "Đặt hàng",              text: "Đặt hàng: " },
  { icon: "outbox",       label: "Xuất kho",              text: "Xuất kho: " },
];

export default function TroLyPage() {
  const { activeProjectId } = useProject();
  const [messages, setMessages] = useState<MessageType[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSavingMaterial, setIsSavingMaterial] = useState(false);
  const [cats, setCats] = useState<CategoryItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [showTasks, setShowTasks] = useState(false);
  const [markingDone, setMarkingDone] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Context for AI
  const [aiContext, setAiContext] = useState({
    inventory: [] as { name: string; quantity: number; unit: string }[],
    categories: [] as string[],
    materials: [] as { name: string; unit: string; unitPrice: number; supplierName: string }[],
    suppliers: [] as string[],
    pendingOrders: [] as {
      order_id: string; material: string; supplier: string;
      orderedQty: number; receivedQty: number; pendingQty: number;
      unit: string; unitPrice: number; totalAmount: number; paidAmount: number; orderDate: string;
    }[],
  });

  useEffect(() => {
    async function loadContext() {
      try {
        const [
          { getInventoryItems },
          { getCategories, getMaterials, getSupplierNames },
          { getPendingOrders },
          { getUpcomingTasks },
        ] = await Promise.all([
          import("@/lib/services/inventoryService"),
          import("@/lib/services/settingsService"),
          import("@/lib/services/purchaseOrderService"),
          import("@/lib/services/taskService"),
        ]);
        const [inv, cats, mats, orders, upcomingTasks] = await Promise.all([
          getInventoryItems(activeProjectId),
          getCategories(activeProjectId),
          getMaterials(activeProjectId),
          getPendingOrders(activeProjectId),
          getUpcomingTasks(activeProjectId, 20),
        ]);
        setCats(cats);
        setTasks(upcomingTasks);
        setAiContext({
          inventory: inv.map((i) => ({ name: i.materialName, quantity: i.quantity, unit: i.unit })),
          categories: cats.map((c) => c.name),
          materials: mats.map((m) => ({ name: m.name, unit: m.unit, unitPrice: m.unitPrice, supplierName: m.supplierName })),
          suppliers: getSupplierNames(mats),
          pendingOrders: orders.map((o) => ({
            order_id: o.orderId,
            material: o.material,
            supplier: o.supplierName,
            orderedQty: o.orderedQty,
            receivedQty: o.receivedQty,
            pendingQty: o.pendingQty,
            unit: o.unit,
            unitPrice: o.unitPrice,
            totalAmount: o.totalAmount,
            paidAmount: o.paidAmount,
            orderDate: o.orderDate,
          })),
        });
      } catch {
        // Non-blocking
      }
    }
    loadContext();
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  // Build conversation history for AI
  function buildHistory() {
    return messages
      .filter((m): m is { type: "user"; text: string } | { type: "answer"; text: string } =>
        m.type === "user" || m.type === "answer"
      )
      .map((m) => ({
        role: (m.type === "user" ? "user" : "assistant") as "user" | "assistant",
        content: m.text,
      }));
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isThinking) return;

    setInput("");
    setMessages((prev) => [...prev, { type: "user", text: trimmed }]);
    setIsThinking(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, history: buildHistory(), context: aiContext }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setMessages((prev) => [...prev, { type: "error", text: `❌ Lỗi AI (${res.status}): ${errData.error ?? "Vui lòng thử lại."}` }]);
        return;
      }
      const data = await res.json();

      switch (data.intent) {
        case "answer":
          setMessages((prev) => [...prev, { type: "answer", text: data.text }]);
          break;

        case "events": {
          const rows: ParsedRow[] = (data.events ?? []).map((ev: Record<string, unknown>) => ({
            event_id: uuidv4(),
            event_type: (ev.event_type as EventType) || "stock_in",
            material: (ev.material as string) || "",
            quantity: ev.quantity != null ? (ev.quantity as number) : null,
            unit: (ev.unit as string) || "đơn vị",
            price: null,
            total_amount: (ev.total_amount as number) ?? null,
            paid_amount: (ev.paid_amount as number) ?? null,
            supplier: (ev.supplier as string) || "",
            category: (ev.category as string) || "",
            task_name: (ev.task_name as string) || "",
            target_date: (ev.target_date as string) || "",
            notes: (ev.notes as string) || "",
            confidence: (ev.confidence as number) ?? 0.8,
          }));
          setMessages((prev) => [...prev, { type: "events", text: data.text, rows }]);
          break;
        }

        case "ask_material":
          setMessages((prev) => [...prev, {
            type: "ask_material",
            text: data.text,
            draft: data.material_draft ?? {},
            missing: data.missing_fields ?? [],
          }]);
          break;

        case "confirm_material":
          setMessages((prev) => [...prev, {
            type: "confirm_material",
            text: data.text,
            material: data.material,
          }]);
          break;

        default:
          setMessages((prev) => [...prev, { type: "answer", text: data.text ?? "Xin lỗi, tôi không hiểu yêu cầu này." }]);
      }
    } catch (err) {
      console.error("[chat]", err);
      setMessages((prev) => [...prev, { type: "error", text: "❌ Không kết nối được AI. Vui lòng thử lại." }]);
    } finally {
      setIsThinking(false);
    }
  }

  async function handleConfirmEvents(rows: ParsedRow[], msgIdx: number) {
    setIsConfirming(true);
    try {
      const { confirmSystemEvent } = await import("@/lib/services/eventEngine");
      for (const row of rows) {
        const event: SystemEvent = {
          version: "1.0",
          event_id: row.event_id,
          raw_id: `raw_${Date.now()}`,
          event_type: row.event_type,
          timestamp: new Date().toISOString(),
          status: "pending_review",
          data: {
            material: row.material || null,
            quantity: row.quantity,
            unit: row.unit || null,
            paid_amount: row.paid_amount,
            total_amount: row.total_amount,
            supplier: row.supplier || null,
            category: row.category || null,
            task_name: row.task_name || null,
            target_date: row.target_date || null,
            notes: row.notes || null,
          },
          confidence: row.confidence,
        };
        await confirmSystemEvent(event, activeProjectId);
      }
      // Refresh tasks (new task_schedule events may have been added)
      const { getUpcomingTasks } = await import("@/lib/services/taskService");
      getUpcomingTasks(activeProjectId, 20).then(setTasks).catch(() => {});

      // Refresh pending orders so next message has up-to-date context
      const { getPendingOrders } = await import("@/lib/services/purchaseOrderService");
      const freshOrders = await getPendingOrders(activeProjectId);
      setAiContext((prev) => ({
        ...prev,
        pendingOrders: freshOrders.map((o) => ({
          order_id: o.orderId,
          material: o.material,
          supplier: o.supplierName,
          orderedQty: o.orderedQty,
          receivedQty: o.receivedQty,
          pendingQty: o.pendingQty,
          unit: o.unit,
          unitPrice: o.unitPrice,
          totalAmount: o.totalAmount,
          paidAmount: o.paidAmount,
          orderDate: o.orderDate,
        })),
      }));

      // Check for new materials not yet in master list
      const { getMaterials, findMaterialMatch } = await import("@/lib/services/settingsService");
      const currentMats = await getMaterials(activeProjectId);
      const seen = new Set<string>();
      const newMatRows = rows.filter((row) => {
        if (!row.material || seen.has(row.material)) return false;
        seen.add(row.material);
        return !findMaterialMatch(row.material, currentMats);
      });

      // Replace event card with success + optional suggest cards
      setMessages((prev) => {
        const updated = prev.map((m, i) =>
          i === msgIdx ? { type: "answer" as const, text: `✅ Đã lưu thành công ${rows.length} bản ghi!` } : m
        );
        if (newMatRows.length === 0) return updated;
        const suggestCards: MessageType[] = newMatRows.map((row) => ({
          type: "confirm_material" as const,
          text: `"${row.material}" chưa có trong danh mục vật liệu. Thêm vào để tra cứu nhanh sau này?`,
          material: {
            name: row.material,
            aliases: [],
            unit: row.unit || "đơn vị",
            unitPrice: 0,
            supplierName: row.supplier || "",
            supplierId: row.supplier?.toLowerCase().replace(/\s+/g, "_") || "",
            category: row.category || null,
          },
        }));
        return [...updated, ...suggestCards];
      });
    } catch (err) {
      console.error(err);
      setMessages((prev) => [...prev, { type: "error", text: "❌ Lỗi khi lưu dữ liệu. Vui lòng thử lại." }]);
    }
    setIsConfirming(false);
  }

  async function handleSaveMaterial(material: Omit<MaterialMaster, "materialId" | "updatedAt">, msgIdx: number) {
    setIsSavingMaterial(true);
    try {
      const { saveMaterial } = await import("@/lib/services/settingsService");
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      await saveMaterial(activeProjectId, { ...material, materialId: id, updatedAt: new Date().toISOString() });
      setMessages((prev) => prev.map((m, i) =>
        i === msgIdx ? { type: "answer", text: `✅ Đã thêm "${material.name}" vào danh mục vật liệu!` } : m
      ));
      // Refresh context
      const { getMaterials, getSupplierNames } = await import("@/lib/services/settingsService");
      const mats = await getMaterials(activeProjectId);
      setAiContext((prev) => ({
        ...prev,
        materials: mats.map((m) => ({ name: m.name, unit: m.unit, unitPrice: m.unitPrice, supplierName: m.supplierName })),
        suppliers: getSupplierNames(mats),
      }));
    } catch (err) {
      console.error(err);
      setMessages((prev) => [...prev, { type: "error", text: "❌ Lỗi khi lưu vật liệu." }]);
    }
    setIsSavingMaterial(false);
  }

  async function handleMarkDone(taskId: string) {
    setMarkingDone(taskId);
    try {
      const { markTaskDone } = await import("@/lib/services/taskService");
      await markTaskDone(activeProjectId, taskId);
      setTasks((prev) => prev.filter((t) => t.taskId !== taskId));
    } catch (err) {
      console.error(err);
    } finally {
      setMarkingDone(null);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl shadow-sm flex justify-between items-center h-[64px] px-4">
        <div>
          <h1 className="font-bold text-lg text-[#141b2b] leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>Trợ lý AI</h1>
          <p className="text-[10px] text-[#737686] font-medium">Hỏi về kho · Ghi nhận · Tạo vật liệu</p>
        </div>
        <div className="flex items-center gap-2">
          {tasks.length > 0 && (
            <button
              onClick={() => setShowTasks((v) => !v)}
              className="flex items-center gap-1.5 bg-[#fef3c7] border border-[#f59e0b]/30 px-3 py-1.5 rounded-full active:scale-95 transition-all"
            >
              <span className="material-symbols-outlined text-[#f59e0b]" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>notifications</span>
              <span className="text-[10px] text-[#854d0e] font-black">{tasks.length}</span>
            </button>
          )}
          <div className="flex items-center gap-1.5 bg-[#f1f3ff] px-3 py-1.5 rounded-full">
            <div className={`w-2 h-2 rounded-full ${isThinking ? "bg-[#f59e0b] animate-pulse" : "bg-[#16a34a]"}`} />
            <span className="text-[10px] text-[#434654] font-bold">{isThinking ? "Đang nghĩ..." : "Sẵn sàng"}</span>
          </div>
        </div>
      </header>

      {/* Messages */}
      <main className="flex-1 pt-[72px] pb-[200px] px-4 max-w-2xl mx-auto w-full space-y-4 py-6">

        {/* ── Reminders Panel ─────────────────────────────────────────────── */}
        {showTasks && tasks.length > 0 && (
          <div className="bg-[#fffbeb] border border-[#f59e0b]/30 rounded-2xl overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#f59e0b]/20">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#f59e0b]" style={{ fontSize: "18px", fontVariationSettings: "'FILL' 1" }}>notifications</span>
                <span className="font-bold text-[#854d0e] text-sm">{tasks.length} nhắc nhở đang chờ</span>
              </div>
              <button onClick={() => setShowTasks(false)} className="text-[#737686]">
                <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>close</span>
              </button>
            </div>
            <div className="divide-y divide-[#f59e0b]/10">
              {tasks.map((task) => {
                const today = new Date().toISOString().split("T")[0];
                const isOverdue = task.target_date < today;
                const isToday = task.target_date === today;
                const dateLabel = isOverdue ? "Quá hạn" : isToday ? "Hôm nay" : new Date(task.target_date).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
                return (
                  <div key={task.taskId} className="flex items-center gap-3 px-4 py-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isOverdue ? "bg-[#fff3f3]" : "bg-[#fef3c7]"}`}>
                      <span className={`material-symbols-outlined ${isOverdue ? "text-[#ba1a1a]" : "text-[#f59e0b]"}`} style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>
                        {isOverdue ? "warning" : "notifications"}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#141b2b] truncate">{task.task_name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isOverdue ? "bg-[#fff3f3] text-[#ba1a1a]" : isToday ? "bg-[#dcfce7] text-[#16a34a]" : "bg-[#e9edff] text-[#1a56db]"}`}>
                          {dateLabel}
                        </span>
                        {task.category && <span className="text-[10px] text-[#737686]">{task.category}</span>}
                        {task.material && <span className="text-[10px] text-[#737686]">{task.material}{task.quantity ? ` · ${task.quantity} ${task.unit ?? ""}` : ""}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => handleMarkDone(task.taskId)}
                      disabled={markingDone === task.taskId}
                      className="w-8 h-8 bg-[#16a34a] text-white rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-all disabled:opacity-50"
                    >
                      {markingDone === task.taskId
                        ? <span className="material-symbols-outlined animate-spin" style={{ fontSize: "14px" }}>autorenew</span>
                        : <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>check</span>
                      }
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Welcome */}
        {messages.length === 0 && !isThinking && (
          <div className="text-center py-8 space-y-4 px-4">
            <div className="w-20 h-20 bg-gradient-to-br from-[#1a56db] to-[#7c3aed] rounded-3xl flex items-center justify-center mx-auto shadow-xl">
              <span className="material-symbols-outlined text-white" style={{ fontSize: "40px", fontVariationSettings: "'FILL' 1" }}>smart_toy</span>
            </div>
            <div>
              <h2 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Tôi có thể giúp gì?</h2>
              <p className="text-[#737686] text-sm mt-1">Hỏi về kho, ghi nhận sự kiện, thêm vật liệu...</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-left">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q.label}
                  onClick={() => sendMessage(q.text)}
                  className="flex items-center gap-2 bg-white rounded-2xl p-3 shadow-sm border border-[#e9edff] active:scale-95 transition-all text-left"
                >
                  <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "20px" }}>{q.icon}</span>
                  <span className="text-sm font-bold text-[#141b2b]">{q.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => {
          if (msg.type === "user") {
            return (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] bg-[#1a56db] text-white px-4 py-3 rounded-t-2xl rounded-bl-2xl shadow-md">
                  <p className="text-sm leading-relaxed whitespace-pre-line">{msg.text}</p>
                </div>
              </div>
            );
          }

          if (msg.type === "answer") {
            return (
              <div key={i} className="flex justify-start gap-2">
                <div className="w-8 h-8 bg-gradient-to-br from-[#1a56db] to-[#7c3aed] rounded-full flex items-center justify-center shrink-0 mt-1">
                  <span className="material-symbols-outlined text-white" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>smart_toy</span>
                </div>
                <div className="max-w-[90%] bg-white px-4 py-3 rounded-t-2xl rounded-br-2xl shadow-sm border border-[#e9edff]">
                  <p className="text-sm text-[#141b2b] leading-relaxed whitespace-pre-line">{msg.text}</p>
                </div>
              </div>
            );
          }

          if (msg.type === "events") {
            return (
              <div key={i} className="space-y-2">
                <div className="flex justify-start gap-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-[#1a56db] to-[#7c3aed] rounded-full flex items-center justify-center shrink-0 mt-1">
                    <span className="material-symbols-outlined text-white" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>smart_toy</span>
                  </div>
                  <div className="max-w-[90%] bg-white px-4 py-3 rounded-2xl shadow-sm border border-[#e9edff]">
                    <p className="text-sm text-[#141b2b]">{msg.text}</p>
                  </div>
                </div>
                <EventConfirmCard
                  rows={msg.rows}
                  cats={cats}
                  onConfirm={(rows) => handleConfirmEvents(rows, i)}
                  onDiscard={() => setMessages((prev) => prev.map((m, idx) => idx === i ? { type: "answer", text: "Đã bỏ qua các mục trên." } : m))}
                  isConfirming={isConfirming}
                />
              </div>
            );
          }

          if (msg.type === "ask_material") {
            return (
              <div key={i} className="space-y-2">
                <div className="flex justify-start gap-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-[#1a56db] to-[#7c3aed] rounded-full flex items-center justify-center shrink-0 mt-1">
                    <span className="material-symbols-outlined text-white" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>smart_toy</span>
                  </div>
                  <div className="max-w-[90%] bg-white px-4 py-3 rounded-2xl shadow-sm border border-[#e9edff]">
                    <p className="text-sm text-[#141b2b] whitespace-pre-line">{msg.text}</p>
                    {msg.missing.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {msg.missing.map((f) => (
                          <span key={f} className="text-[10px] bg-[#f59e0b]/15 text-[#854d0e] px-2 py-0.5 rounded-full font-bold">
                            {FIELD_LABELS[f] ?? f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          if (msg.type === "confirm_material") {
            return (
              <div key={i} className="space-y-2">
                <div className="flex justify-start gap-2">
                  <div className="w-8 h-8 bg-gradient-to-br from-[#1a56db] to-[#7c3aed] rounded-full flex items-center justify-center shrink-0 mt-1">
                    <span className="material-symbols-outlined text-white" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>smart_toy</span>
                  </div>
                  <div className="max-w-[90%] bg-white px-4 py-3 rounded-2xl shadow-sm border border-[#e9edff]">
                    <p className="text-sm text-[#141b2b] whitespace-pre-line">{msg.text}</p>
                  </div>
                </div>
                <MaterialConfirmCard
                  material={msg.material}
                  onConfirm={(m) => handleSaveMaterial(m, i)}
                  onDiscard={() => setMessages((prev) => prev.map((m, idx) => idx === i ? { type: "answer", text: "Đã huỷ thêm vật liệu." } : m))}
                  isSaving={isSavingMaterial}
                />
              </div>
            );
          }

          if (msg.type === "error") {
            return (
              <div key={i} className="flex justify-start">
                <div className="bg-[#fff0ee] border border-[#ffb4ab] px-4 py-3 rounded-2xl max-w-[90%]">
                  <p className="text-sm text-[#ba1a1a] font-medium">{msg.text}</p>
                </div>
              </div>
            );
          }

          return null;
        })}

        {/* Thinking indicator */}
        {isThinking && (
          <div className="flex justify-start gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-[#1a56db] to-[#7c3aed] rounded-full flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-white" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>smart_toy</span>
            </div>
            <div className="bg-white px-4 py-3 rounded-2xl shadow-sm border border-[#e9edff] flex gap-1 items-center">
              <div className="w-2 h-2 bg-[#1a56db] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <div className="w-2 h-2 bg-[#1a56db] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <div className="w-2 h-2 bg-[#1a56db] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {/* Input bar */}
      <div className="fixed bottom-[88px] w-full z-40 px-4 pb-3 max-w-2xl mx-auto left-0 right-0">
        <div className="bg-white rounded-2xl shadow-xl border border-[#e9edff] flex items-end gap-2 px-3 py-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Hỏi về kho, nhập hàng, đặt hàng, thêm vật liệu..."
            rows={1}
            style={{ resize: "none", minHeight: "40px", maxHeight: "120px" }}
            className="flex-1 text-sm text-[#141b2b] bg-transparent focus:outline-none placeholder:text-[#9ea3b0] leading-relaxed py-1"
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isThinking}
            className="w-10 h-10 bg-[#1a56db] text-white rounded-xl flex items-center justify-center shrink-0 active:scale-90 transition-all disabled:opacity-40 shadow-md"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "20px", fontVariationSettings: "'FILL' 1" }}>send</span>
          </button>
        </div>
        <p className="text-center text-[10px] text-[#9ea3b0] mt-1.5 font-medium">Enter gửi · Shift+Enter xuống dòng</p>
      </div>

      <BottomNav />
    </div>
  );
}
