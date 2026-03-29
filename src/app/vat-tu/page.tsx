"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import BottomNav from "@/components/BottomNav";
import { PurchaseOrderItem, OrderStatus } from "@/types/schema";
import { useProject } from "@/lib/context/ProjectContext";

const statusConfig: Record<OrderStatus, { label: string; color: string; bg: string; icon: string }> = {
  pending:   { label: "Chờ giao",      color: "text-[#f59e0b]",  bg: "bg-[#fef3c7]", icon: "pending" },
  partial:   { label: "Giao 1 phần",   color: "text-[#003fb1]",  bg: "bg-[#e9edff]", icon: "local_shipping" },
  complete:  { label: "Hoàn tất",      color: "text-[#16a34a]",  bg: "bg-[#dcfce7]", icon: "task_alt" },
  cancelled: { label: "Đã huỷ",        color: "text-[#737686]",  bg: "bg-[#f1f3ff]", icon: "cancel" },
};

/** Format số tiền: >= 1tr → "X,X tr", < 1tr → "XXX,XXX đ" */
function fmtMoney(n: number): string {
  if (n >= 1_000_000) {
    const tr = n / 1_000_000;
    return tr % 1 === 0
      ? `${tr.toLocaleString("vi-VN")} tr`
      : `${tr.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;
  }
  return `${n.toLocaleString("vi-VN")} đ`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("vi-VN");
}

export default function VatTuPage() {
  const { activeProjectId } = useProject();
  const [orders, setOrders] = useState<PurchaseOrderItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");

  // Drawer
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrderItem | null>(null);
  const [receiveQty, setReceiveQty] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const router = useRouter();

  async function fetchOrders() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { getPurchaseOrders } = await import("@/lib/services/purchaseOrderService");
      setOrders(await getPurchaseOrders(activeProjectId));
    } catch (err) {
      console.error(err);
      setErrorMsg("Không tải được danh sách vật tư.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { fetchOrders(); }, []);

  // Derived: unique companies from data
  const companies = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => { if (o.supplierName) set.add(o.supplierName); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [orders]);

  // Filtered list
  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase().trim();
    return orders.filter((o) => {
      const matchSearch =
        !q ||
        o.material.toLowerCase().includes(q) ||
        o.supplierName.toLowerCase().includes(q);
      const matchCompany =
        companyFilter === "all" || o.supplierName === companyFilter;
      return matchSearch && matchCompany;
    });
  }, [orders, search, companyFilter]);

  // Summary (after filter)
  const summary = useMemo(() => {
    let totalAmount = 0;
    let paidAmount = 0;
    let debt = 0;
    filteredOrders.forEach((o) => {
      totalAmount += o.totalAmount ?? 0;
      paidAmount += o.paidAmount ?? 0;
      debt += Math.max(0, (o.totalAmount ?? 0) - (o.paidAmount ?? 0));
    });
    return { totalAmount, paidAmount, debt };
  }, [filteredOrders]);

  async function handleRecordStockIn() {
    if (!selectedOrder || !receiveQty || isNaN(Number(receiveQty))) return;
    const qty = Number(receiveQty);
    if (qty > selectedOrder.pendingQty) {
      alert(
        `Chỉ còn ${selectedOrder.pendingQty} ${selectedOrder.unit} chưa được giao. Vui lòng nhập ≤ ${selectedOrder.pendingQty}.`
      );
      return;
    }
    if (qty <= 0) return;

    setIsSaving(true);
    try {
      const { confirmSystemEvent } = await import("@/lib/services/eventEngine");
      await confirmSystemEvent({
        version: "1.0",
        event_id: uuidv4(),
        raw_id: `raw_${Date.now()}`,
        event_type: "stock_in",
        timestamp: new Date().toISOString(),
        status: "pending_review",
        data: {
          material: selectedOrder.material,
          quantity: qty,
          unit: selectedOrder.unit,
          supplier: selectedOrder.supplierName,
          order_id: selectedOrder.orderId,
          category: selectedOrder.category,
          notes: `Nhận hàng từ đơn ${selectedOrder.orderId.slice(0, 8)}`,
        },
        confidence: 1,
      }, activeProjectId);
      setSelectedOrder(null);
      setReceiveQty("");
      await fetchOrders();
    } catch (err) {
      console.error(err);
      alert("Có lỗi khi lưu. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">
      {/* ── Header ── */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <h1
          className="font-bold text-xl text-[#141b2b] flex-1"
          style={{ fontFamily: "var(--font-lexend)" }}
        >
          Vật tư
        </h1>
        <button
          onClick={() => router.push("/tro-ly")}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[#003fb1] hover:bg-[#1a56db] active:scale-95 transition-all"
          title="Tạo đơn mới qua AI"
        >
          <span className="material-symbols-outlined text-white" style={{ fontSize: "22px" }}>
            add
          </span>
        </button>
      </header>

      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-3">
        {/* ── Search + Company filter ── */}
        <div className="space-y-2">
          {/* Search input */}
          <div className="flex items-center gap-2 bg-white rounded-2xl px-4 h-12 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "20px" }}>
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm vật tư hoặc công ty..."
              className="flex-1 bg-transparent text-sm text-[#141b2b] placeholder:text-[#c3c5d7] focus:outline-none"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="text-[#737686] hover:text-[#141b2b] transition-colors"
              >
                <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>close</span>
              </button>
            )}
          </div>

          {/* Company filter select */}
          <div className="flex items-center gap-2 bg-white rounded-2xl px-4 h-12 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "20px" }}>
              store
            </span>
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="flex-1 bg-transparent text-sm text-[#141b2b] focus:outline-none appearance-none"
            >
              <option value="all">Tất cả công ty</option>
              {companies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "18px" }}>
              expand_more
            </span>
          </div>
        </div>

        {/* ── Summary bar ── */}
        {!isLoading && !errorMsg && (
          <div className="flex gap-2">
            <div className="flex-1 bg-white rounded-2xl px-3 py-2.5 text-center shadow-sm border border-[#c3c5d7]/20">
              <p className="text-[10px] text-[#737686] font-medium leading-tight">Tổng tiền</p>
              <p className="font-bold text-[#141b2b] text-sm leading-tight mt-0.5">
                {fmtMoney(summary.totalAmount)}
              </p>
            </div>
            <div className="flex-1 bg-white rounded-2xl px-3 py-2.5 text-center shadow-sm border border-[#c3c5d7]/20">
              <p className="text-[10px] text-[#737686] font-medium leading-tight">Đã trả</p>
              <p className="font-bold text-[#16a34a] text-sm leading-tight mt-0.5">
                {fmtMoney(summary.paidAmount)}
              </p>
            </div>
            <div className="flex-1 bg-white rounded-2xl px-3 py-2.5 text-center shadow-sm border border-[#c3c5d7]/20">
              <p className="text-[10px] text-[#737686] font-medium leading-tight">Còn nợ</p>
              <p
                className={`font-bold text-sm leading-tight mt-0.5 ${
                  summary.debt > 0 ? "text-[#ba1a1a]" : "text-[#737686]"
                }`}
              >
                {fmtMoney(summary.debt)}
              </p>
            </div>
          </div>
        )}

        {/* ── Content ── */}
        {isLoading ? (
          <div className="bg-white rounded-[1.5rem] p-10 text-center shadow-sm border border-[#c3c5d7]/20">
            <span
              className="material-symbols-outlined animate-spin text-[#003fb1]"
              style={{ fontSize: "36px" }}
            >
              autorenew
            </span>
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-[1.5rem] p-8 text-center shadow-sm border border-[#c3c5d7]/20 space-y-3">
            <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "48px" }}>
              error
            </span>
            <p className="text-[#ba1a1a] font-bold">{errorMsg}</p>
            <button
              onClick={fetchOrders}
              className="text-sm font-bold text-[#003fb1] underline"
            >
              Thử lại
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white rounded-[1.5rem] p-12 text-center shadow-sm border border-[#c3c5d7]/20 space-y-3">
            <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>
              inventory_2
            </span>
            <p className="text-[#737686] text-base font-medium">
              {search || companyFilter !== "all" ? "Không tìm thấy kết quả" : "Chưa có giao dịch vật tư nào"}
            </p>
            {!search && companyFilter === "all" && (
              <button
                onClick={() => router.push("/tro-ly")}
                className="mt-2 px-6 py-3 bg-[#003fb1] text-white font-bold rounded-2xl text-sm active:scale-95 transition-all"
              >
                + Tạo đơn mua hàng
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-0 bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
            {filteredOrders.map((order, idx) => {
              const st = statusConfig[order.status];
              const debt = Math.max(0, (order.totalAmount ?? 0) - (order.paidAmount ?? 0));
              const dateStr = formatDate(order.orderDate);
              const isLast = idx === filteredOrders.length - 1;

              return (
                <button
                  key={order.orderId}
                  onClick={() => { setSelectedOrder(order); setReceiveQty(""); }}
                  className={`w-full text-left px-4 py-3.5 active:bg-[#f1f3ff] transition-colors ${
                    !isLast ? "border-b border-[#c3c5d7]/20" : ""
                  }`}
                >
                  {/* Row: date + material + status */}
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[10px] text-[#737686] shrink-0">{dateStr}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${st.bg} ${st.color}`}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: "11px" }}>
                            {st.icon}
                          </span>
                          {st.label}
                        </span>
                      </div>
                      <p className="font-bold text-[#141b2b] text-sm leading-snug truncate">
                        {order.material}
                      </p>
                      <p className="text-xs text-[#737686] truncate">{order.supplierName}</p>
                    </div>

                    {/* Right: amounts */}
                    <div className="text-right shrink-0">
                      <p className="font-bold text-[#141b2b] text-sm">
                        {fmtMoney(order.totalAmount ?? 0)}
                      </p>
                      <p className="text-xs text-[#16a34a]">↑ {fmtMoney(order.paidAmount ?? 0)}</p>
                      {debt > 0 && (
                        <p className="text-xs text-[#ba1a1a]">↓ {fmtMoney(debt)}</p>
                      )}
                    </div>
                  </div>

                  {/* Row: unit + unitPrice */}
                  <div className="flex items-center gap-3 text-xs text-[#737686]">
                    {order.unit && (
                      <span className="flex items-center gap-1">
                        <span className="material-symbols-outlined" style={{ fontSize: "12px" }}>
                          straighten
                        </span>
                        ĐVT: <span className="font-medium text-[#434654]">{order.unit}</span>
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined" style={{ fontSize: "12px" }}>
                        sell
                      </span>
                      Đơn giá:{" "}
                      <span className="font-medium text-[#434654]">
                        {order.unitPrice && order.unitPrice > 0
                          ? fmtMoney(order.unitPrice)
                          : "—"}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* ── Detail Drawer ── */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end"
          onClick={() => setSelectedOrder(null)}
        >
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="relative w-full bg-white rounded-t-[2rem] p-6 space-y-5 max-w-2xl mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Handle */}
            <div className="w-12 h-1 bg-[#c3c5d7] rounded-full mx-auto" />

            {/* Title */}
            <div>
              <p
                className="font-bold text-xl text-[#141b2b]"
                style={{ fontFamily: "var(--font-lexend)" }}
              >
                Chi tiết đơn hàng
              </p>
              <p className="text-[#434654] text-sm mt-1">
                {selectedOrder.material} · {selectedOrder.supplierName}
              </p>
            </div>

            {/* Detail grid */}
            <div className="bg-[#f9f9ff] rounded-2xl p-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#737686]">Ngày đặt</span>
                <span className="font-bold text-[#141b2b]">{formatDate(selectedOrder.orderDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737686]">ĐVT</span>
                <span className="font-bold text-[#141b2b]">{selectedOrder.unit || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737686]">Đơn giá</span>
                <span className="font-bold text-[#141b2b]">
                  {selectedOrder.unitPrice && selectedOrder.unitPrice > 0
                    ? fmtMoney(selectedOrder.unitPrice)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737686]">Thành tiền</span>
                <span className="font-bold text-[#141b2b]">{fmtMoney(selectedOrder.totalAmount ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737686]">Đã trả</span>
                <span className="font-bold text-[#16a34a]">{fmtMoney(selectedOrder.paidAmount ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737686]">Còn nợ</span>
                <span
                  className={`font-bold ${
                    Math.max(0, (selectedOrder.totalAmount ?? 0) - (selectedOrder.paidAmount ?? 0)) > 0
                      ? "text-[#ba1a1a]"
                      : "text-[#737686]"
                  }`}
                >
                  {fmtMoney(
                    Math.max(0, (selectedOrder.totalAmount ?? 0) - (selectedOrder.paidAmount ?? 0))
                  )}
                </span>
              </div>
              {selectedOrder.expectedDate && (
                <div className="flex justify-between">
                  <span className="text-[#737686]">Ngày giao dự kiến</span>
                  <span className="font-bold text-[#141b2b]">{formatDate(selectedOrder.expectedDate)}</span>
                </div>
              )}
              {selectedOrder.notes && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#737686] shrink-0">Ghi chú</span>
                  <span className="font-medium text-[#434654] text-right">{selectedOrder.notes}</span>
                </div>
              )}
              {/* Quantity summary */}
              <div className="pt-2 border-t border-[#c3c5d7]/30 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-xs text-[#737686]">Đặt</p>
                  <p className="font-bold text-[#141b2b]">{selectedOrder.orderedQty} {selectedOrder.unit}</p>
                </div>
                <div>
                  <p className="text-xs text-[#737686]">Đã nhận</p>
                  <p className="font-bold text-[#16a34a]">{selectedOrder.receivedQty} {selectedOrder.unit}</p>
                </div>
                <div>
                  <p className="text-xs text-[#737686]">Còn chờ</p>
                  <p className="font-bold text-[#f59e0b]">{selectedOrder.pendingQty} {selectedOrder.unit}</p>
                </div>
              </div>
            </div>

            {/* Receive stock-in section — only if pending/partial */}
            {(selectedOrder.status === "pending" || selectedOrder.status === "partial") && (
              <div className="space-y-3">
                <label className="text-sm font-bold text-[#434654] uppercase tracking-wide">
                  Số lượng nhận lần này ({selectedOrder.unit})
                </label>
                <input
                  type="number"
                  value={receiveQty}
                  onChange={(e) => setReceiveQty(e.target.value)}
                  placeholder={`Tối đa ${selectedOrder.pendingQty} ${selectedOrder.unit}`}
                  max={selectedOrder.pendingQty}
                  className="w-full h-14 px-4 bg-[#f1f3ff] rounded-2xl text-xl font-bold text-[#141b2b] border-none focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                  autoFocus
                />
                <button
                  onClick={handleRecordStockIn}
                  disabled={!receiveQty || isSaving}
                  className="w-full py-4 bg-[#003fb1] text-white font-bold rounded-2xl text-lg active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSaving ? (
                    <>
                      <span
                        className="material-symbols-outlined animate-spin"
                        style={{ fontSize: "22px" }}
                      >
                        autorenew
                      </span>
                      Đang lưu...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>
                        move_to_inbox
                      </span>
                      Ghi nhận hàng về
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
