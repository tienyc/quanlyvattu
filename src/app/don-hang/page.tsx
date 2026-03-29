"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import BottomNav from "@/components/BottomNav";
import { PurchaseOrderItem, OrderStatus } from "@/types/schema";
import { useProject } from "@/lib/context/ProjectContext";

type FilterTab = "pending" | "all" | "complete";

const statusConfig: Record<OrderStatus, { label: string; color: string; bg: string; icon: string }> = {
  pending:   { label: "Chờ giao",    color: "text-[#f59e0b]",  bg: "bg-[#fef3c7]", icon: "pending" },
  partial:   { label: "Giao một phần", color: "text-[#003fb1]", bg: "bg-[#e9edff]", icon: "local_shipping" },
  complete:  { label: "Hoàn tất",    color: "text-[#16a34a]",  bg: "bg-[#dcfce7]", icon: "task_alt" },
  cancelled: { label: "Đã huỷ",      color: "text-[#737686]",  bg: "bg-[#f1f3ff]", icon: "cancel" },
};

function fmt(n: number) {
  return n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("vi-VN");
}

export default function DonHangPage() {
  const [orders, setOrders] = useState<PurchaseOrderItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>("pending");

  // Drawer: ghi nhận nhập kho từ đơn hàng
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrderItem | null>(null);
  const [receiveQty, setReceiveQty] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const router = useRouter();
  const { activeProjectId } = useProject();

  async function fetchOrders() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { getPurchaseOrders } = await import("@/lib/services/purchaseOrderService");
      setOrders(await getPurchaseOrders(activeProjectId));
    } catch (err) {
      console.error(err);
      setErrorMsg("Không tải được danh sách đơn hàng.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { fetchOrders(); }, []);

  async function handleRecordStockIn() {
    if (!selectedOrder || !receiveQty || isNaN(Number(receiveQty))) return;
    const qty = Number(receiveQty);
    if (qty > selectedOrder.pendingQty) {
      alert(`Chỉ còn ${selectedOrder.pendingQty} ${selectedOrder.unit} chưa được giao. Vui lòng nhập số lượng ≤ ${selectedOrder.pendingQty}.`);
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

  const filterTabs: { key: FilterTab; label: string; icon: string }[] = [
    { key: "pending", label: "Chờ giao",  icon: "pending" },
    { key: "all",     label: "Tất cả",    icon: "list" },
    { key: "complete",label: "Hoàn tất",  icon: "task_alt" },
  ];

  const filteredOrders = orders.filter((o) => {
    if (filter === "pending") return o.status === "pending" || o.status === "partial";
    if (filter === "complete") return o.status === "complete";
    return true;
  });

  const pendingCount = orders.filter((o) => o.status === "pending" || o.status === "partial").length;

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <button onClick={() => router.back()} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all">
          <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
        </button>
        <h1 className="font-bold text-xl text-[#141b2b] flex-1" style={{ fontFamily: "var(--font-lexend)" }}>
          Đơn hàng
        </h1>
        {pendingCount > 0 && (
          <span className="bg-[#ba1a1a] text-white text-xs font-black px-2.5 py-1 rounded-full">
            {pendingCount} chờ
          </span>
        )}
        <button
          onClick={() => router.push("/nhap-lieu")}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[#003fb1] hover:bg-[#1a56db] active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-white" style={{ fontSize: "22px" }}>add</span>
        </button>
      </header>

      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-4">
        {/* Filter Tabs */}
        <div className="flex gap-2 bg-white rounded-2xl p-1.5 shadow-sm border border-[#c3c5d7]/20">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold text-sm transition-all ${
                filter === tab.key ? "bg-[#003fb1] text-white shadow-md" : "text-[#737686] hover:bg-[#f1f3ff]"
              }`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Orders List */}
        {isLoading ? (
          <div className="bg-white rounded-[1.5rem] p-8 text-center shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "36px" }}>autorenew</span>
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-[1.5rem] p-8 text-center shadow-sm border border-[#c3c5d7]/20 space-y-3">
            <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "48px" }}>error</span>
            <p className="text-[#ba1a1a] font-bold">{errorMsg}</p>
            <button onClick={fetchOrders} className="text-sm font-bold text-[#003fb1] underline">Thử lại</button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white rounded-[1.5rem] p-12 text-center shadow-sm border border-[#c3c5d7]/20 space-y-3">
            <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>shopping_bag</span>
            <p className="text-[#737686] text-base font-medium">
              {filter === "pending" ? "Không có đơn nào đang chờ" : "Chưa có đơn hàng nào"}
            </p>
            <button
              onClick={() => router.push("/nhap-lieu")}
              className="mt-2 px-6 py-3 bg-[#003fb1] text-white font-bold rounded-2xl text-sm active:scale-95 transition-all"
            >
              + Tạo đơn hàng
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const st = statusConfig[order.status];
              const receivedPct = order.orderedQty > 0
                ? Math.round((order.receivedQty / order.orderedQty) * 100)
                : 0;
              const debt = order.totalAmount > 0 ? Math.max(0, order.totalAmount - order.paidAmount) : null;
              const overpaid = order.totalAmount > 0 ? Math.max(0, order.paidAmount - order.totalAmount) : 0;

              return (
                <div key={order.orderId} className="bg-white rounded-[1.5rem] p-4 shadow-sm border border-[#c3c5d7]/20 space-y-3">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-lg text-[#141b2b] leading-tight">{order.material}</p>
                      <p className="text-sm text-[#737686] mt-0.5 flex items-center gap-1">
                        <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>store</span>
                        {order.supplierName}
                      </p>
                    </div>
                    <span className={`shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${st.bg} ${st.color}`}>
                      <span className="material-symbols-outlined" style={{ fontSize: "13px" }}>{st.icon}</span>
                      {st.label}
                    </span>
                  </div>

                  {/* Quantity progress */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-[#737686]">
                        Đã nhận: <span className="font-bold text-[#003fb1]">{order.receivedQty} {order.unit}</span>
                        {" / "}{order.orderedQty} {order.unit}
                      </span>
                      <span className="font-bold text-[#434654]">{receivedPct}%</span>
                    </div>
                    <div className="w-full bg-[#f1f3ff] rounded-full h-2.5 overflow-hidden">
                      <div
                        className="h-2.5 rounded-full transition-all"
                        style={{
                          width: `${receivedPct}%`,
                          backgroundColor: receivedPct === 100 ? "#16a34a" : "#003fb1",
                        }}
                      />
                    </div>
                    {order.pendingQty > 0 && (
                      <p className="text-xs text-[#f59e0b] font-bold">
                        ⏳ Còn chờ: {order.pendingQty} {order.unit}
                      </p>
                    )}
                  </div>

                  {/* Finance row */}
                  <div className="flex gap-3 text-sm">
                    <div className="flex-1 bg-[#f9f9ff] rounded-xl p-2.5 text-center">
                      <p className="text-[#737686] text-xs">Tổng tiền</p>
                      <p className="font-bold text-[#141b2b]">{fmt(order.totalAmount / 1_000_000)}Tr</p>
                    </div>
                    <div className="flex-1 bg-[#f9f9ff] rounded-xl p-2.5 text-center">
                      <p className="text-[#737686] text-xs">Đã trả</p>
                      <p className="font-bold text-[#16a34a]">{fmt(order.paidAmount / 1_000_000)}Tr</p>
                    </div>
                    <div className={`flex-1 rounded-xl p-2.5 text-center ${debt != null && debt > 0 ? "bg-[#fff3f3]" : overpaid > 0 ? "bg-[#f0fdf4]" : "bg-[#f9f9ff]"}`}>
                      <p className="text-[#737686] text-xs">{overpaid > 0 ? "Dư cọc" : "Còn nợ"}</p>
                      <p className={`font-bold ${debt != null && debt > 0 ? "text-[#ba1a1a]" : overpaid > 0 ? "text-[#16a34a]" : "text-[#737686]"}`}>
                        {debt === null ? "Chưa có giá" : overpaid > 0 ? `${fmt(overpaid / 1_000_000)}Tr` : `${fmt(debt / 1_000_000)}Tr`}
                      </p>
                    </div>
                  </div>

                  {/* Date + category */}
                  <div className="flex items-center justify-between text-xs text-[#737686]">
                    <span>
                      Đặt: {formatDate(order.orderDate)}
                      {order.expectedDate ? ` · Giao: ${formatDate(order.expectedDate)}` : ""}
                    </span>
                    {order.category && (
                      <span className="bg-[#e9edff] text-[#003fb1] px-2 py-0.5 rounded-full font-bold capitalize">
                        {order.category}
                      </span>
                    )}
                  </div>

                  {/* Action button — chỉ hiện khi chưa hoàn tất */}
                  {(order.status === "pending" || order.status === "partial") && (
                    <button
                      onClick={() => { setSelectedOrder(order); setReceiveQty(""); }}
                      className="w-full py-3 bg-[#003fb1] text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 active:scale-95 transition-all"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>move_to_inbox</span>
                      Ghi nhận nhập kho
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Stock-in Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => setSelectedOrder(null)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="relative w-full bg-white rounded-t-[2rem] p-6 space-y-5 max-w-2xl mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1 bg-[#c3c5d7] rounded-full mx-auto" />

            <div>
              <p className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
                Ghi nhận hàng về
              </p>
              <p className="text-[#434654] text-sm mt-1">
                {selectedOrder.material} · {selectedOrder.supplierName}
              </p>
            </div>

            <div className="bg-[#f1f3ff] rounded-2xl p-4 grid grid-cols-3 text-center gap-2">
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

            <div className="space-y-2">
              <label className="text-sm font-bold text-[#434654] uppercase">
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
            </div>

            <button
              onClick={handleRecordStockIn}
              disabled={!receiveQty || isSaving}
              className="w-full py-4 bg-[#003fb1] text-white font-bold rounded-2xl text-lg active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSaving ? (
                <><span className="material-symbols-outlined animate-spin" style={{ fontSize: "22px" }}>autorenew</span> Đang lưu...</>
              ) : (
                <><span className="material-symbols-outlined" style={{ fontSize: "22px" }}>move_to_inbox</span> Xác nhận nhập kho</>
              )}
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
