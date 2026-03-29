"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import BottomNav from "@/components/BottomNav";
import MoneyInput from "@/components/MoneyInput";
import { SupplierDebtItem } from "@/types/schema";
import { SupplierTransaction } from "@/lib/services/financeService";
import { useProject } from "@/lib/context/ProjectContext";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtVND(n: number) {
  if (!n) return "0 ₫";
  if (Math.abs(n) >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;
  return `${n.toLocaleString("vi-VN")} ₫`;
}

function fmtDate(iso: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

const TX_LABELS: Record<string, { label: string; icon: string; color: string; sign: 1 | -1 }> = {
  material_purchase: { label: "Mua hàng",  icon: "shopping_cart",  color: "text-[#ba1a1a]", sign: -1 },
  purchase_order:    { label: "Đặt hàng",  icon: "receipt_long",   color: "text-[#7c3aed]", sign: -1 },
  stock_in:          { label: "Nhập kho",  icon: "move_to_inbox",  color: "text-[#ba1a1a]", sign: -1 },
  payment:           { label: "Trả nợ",    icon: "payments",       color: "text-[#16a34a]", sign:  1 },
  deposit:           { label: "Cọc tiền",  icon: "savings",        color: "text-[#1a56db]", sign:  1 },
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CongNoPage() {
  const [suppliers, setSuppliers] = useState<SupplierDebtItem[]>([]);
  const [totalDebt, setTotalDebt] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Detail sheet
  const [detail, setDetail] = useState<SupplierDebtItem | null>(null);
  const [transactions, setTransactions] = useState<SupplierTransaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(false);

  // Payment mini-form (shown inside detail sheet)
  const [payType, setPayType] = useState<"payment" | "deposit" | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const router = useRouter();
  const { activeProjectId } = useProject();

  async function fetchData() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { getSuppliersWithDebt, getFinanceOverview } = await import("@/lib/services/financeService");
      const [sups, overview] = await Promise.all([getSuppliersWithDebt(activeProjectId), getFinanceOverview(activeProjectId)]);
      setSuppliers(sups);
      setTotalDebt(overview.total_debt ?? 0);
    } catch (err) {
      console.error(err);
      setErrorMsg("Không tải được dữ liệu. Vui lòng thử lại.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { fetchData(); }, []);

  async function openDetail(sup: SupplierDebtItem) {
    setDetail(sup);
    setPayType(null);
    setPayAmount(0);
    setLoadingTx(true);
    try {
      const { getSupplierTransactions } = await import("@/lib/services/financeService");
      const txs = await getSupplierTransactions(activeProjectId, sup.companyName);
      setTransactions(txs);
    } catch {
      setTransactions([]);
    } finally {
      setLoadingTx(false);
    }
  }

  async function handleRecordPayment() {
    if (!detail || !payAmount || !payType) return;
    setIsSaving(true);
    try {
      const { confirmSystemEvent } = await import("@/lib/services/eventEngine");
      await confirmSystemEvent({
        version: "1.0",
        event_id: uuidv4(),
        raw_id: `raw_${Date.now()}`,
        event_type: payType,
        timestamp: new Date().toISOString(),
        status: "pending_review",
        data: {
          supplier: detail.companyName,
          paid_amount: payAmount,
          notes: `${payType === "deposit" ? "Cọc tiền" : "Thanh toán nợ"} ${detail.companyName}`,
        },
        confidence: 1,
      }, activeProjectId);
      // Refresh list + reopen detail with fresh data
      await fetchData();
      const { getSuppliersWithDebt } = await import("@/lib/services/financeService");
      const sups = await getSuppliersWithDebt(activeProjectId);
      const updated = sups.find((s) => s.id === detail.id) ?? detail;
      await openDetail(updated);
    } catch (err) {
      console.error(err);
      alert("Có lỗi khi lưu. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <button
          onClick={() => router.back()}
          className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
        </button>
        <h1 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Công nợ</h1>
      </header>

      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-4">
        {/* Total Debt Card */}
        <div className="bg-[#ba1a1a] p-6 rounded-[1.5rem] shadow-xl text-white relative overflow-hidden">
          <div className="absolute -right-6 -top-6 w-36 h-36 bg-white/10 rounded-full" />
          <p className="text-white/80 font-medium text-sm">Tổng công nợ hiện tại</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-4xl font-bold" style={{ fontFamily: "var(--font-lexend)" }}>
              {(totalDebt / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
            </span>
            <span className="text-xl font-bold opacity-80">Triệu ₫</span>
          </div>
          <p className="mt-3 text-xs text-white/60">{suppliers.filter((s) => s.debt > 0).length} nhà cung cấp còn nợ</p>
        </div>

        {/* Supplier List */}
        <section className="space-y-3">
          <h2 className="font-bold text-lg text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
            Chi tiết theo nhà cung cấp
          </h2>
          <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
            {isLoading ? (
              <div className="p-8 text-center">
                <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
              </div>
            ) : errorMsg ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-[#ba1a1a] font-bold">{errorMsg}</p>
                <button onClick={fetchData} className="text-sm font-bold text-[#003fb1] underline">Thử lại</button>
              </div>
            ) : suppliers.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>handshake</span>
                <p className="text-[#737686] text-base">Chưa có nhà cung cấp nào</p>
              </div>
            ) : (
              <div className="divide-y divide-[#f1f3ff]">
                {suppliers.map((sup) => (
                  <div
                    key={sup.id}
                    className="p-4 active:bg-[#f9f9ff] transition-colors cursor-pointer"
                    onClick={() => openDetail(sup)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${sup.debt > 0 ? "bg-[#ffddb8]" : "bg-[#dcfce7]"}`}>
                          <span className={`material-symbols-outlined ${sup.debt > 0 ? "text-[#2a1700]" : "text-[#166534]"}`} style={{ fontSize: "24px" }}>store</span>
                        </div>
                        <div>
                          <p className="font-bold text-[#141b2b] text-base leading-tight">{sup.companyName}</p>
                          <p className={`font-bold text-base mt-0.5 ${sup.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>
                            {sup.debt > 0 ? `Còn nợ ${fmtVND(sup.debt)}` : `Dư cọc ${fmtVND(Math.abs(sup.debt))}`}
                          </p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "20px" }}>chevron_right</span>
                    </div>
                    {/* Mini breakdown */}
                    <div className="mt-2.5 ml-15 flex gap-2">
                      <span className="text-xs text-[#737686]">Mua: <b className="text-[#141b2b]">{fmtVND(sup.total_billed)}</b></span>
                      <span className="text-[#c3c5d7]">·</span>
                      <span className="text-xs text-[#737686]">Đã trả: <b className="text-[#16a34a]">{fmtVND(sup.total_paid)}</b></span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* ── Supplier Detail Sheet ─────────────────────────────────────────────── */}
      {detail && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => !isSaving && setDetail(null)} />
          <div
            className="relative w-full bg-white rounded-t-[2rem] flex flex-col max-w-2xl mx-auto"
            style={{ maxHeight: "calc(100vh - 80px)", marginBottom: "88px" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag handle */}
            <div className="pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 bg-[#c3c5d7] rounded-full" />
            </div>

            {/* Header */}
            <div className="px-5 pb-3 shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
                    {detail.companyName}
                  </h2>
                  <p className={`font-bold text-sm ${detail.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>
                    {detail.debt > 0 ? `Còn nợ ${fmtVND(detail.debt)}` : `Dư cọc ${fmtVND(Math.abs(detail.debt))}`}
                  </p>
                </div>
                <button onClick={() => setDetail(null)} className="w-8 h-8 bg-[#f1f3ff] rounded-full flex items-center justify-center">
                  <span className="material-symbols-outlined text-[#434654]" style={{ fontSize: "18px" }}>close</span>
                </button>
              </div>

              {/* Summary chips */}
              <div className="flex gap-2 mt-3">
                <div className="flex-1 bg-[#f9f9ff] rounded-2xl px-3 py-2 text-center border border-[#f1f3ff]">
                  <p className="text-[10px] text-[#737686] font-bold uppercase">Tiền mua</p>
                  <p className="text-sm font-bold text-[#141b2b]">{fmtVND(detail.total_billed)}</p>
                </div>
                {detail.total_deposit > 0 && (
                  <div className="flex-1 bg-[#eff6ff] rounded-2xl px-3 py-2 text-center border border-[#dbeafe]">
                    <p className="text-[10px] text-[#1a56db] font-bold uppercase">Đã cọc</p>
                    <p className="text-sm font-bold text-[#1a56db]">{fmtVND(detail.total_deposit)}</p>
                  </div>
                )}
                <div className="flex-1 bg-[#f0fdf4] rounded-2xl px-3 py-2 text-center border border-[#bbf7d0]">
                  <p className="text-[10px] text-[#16a34a] font-bold uppercase">Đã trả</p>
                  <p className="text-sm font-bold text-[#16a34a]">{fmtVND(detail.total_paid)}</p>
                </div>
              </div>
            </div>

            {/* Transaction list (scrollable) */}
            <div className="flex-1 overflow-y-auto px-5 space-y-1 min-h-0">
              <p className="text-xs font-bold text-[#737686] uppercase mb-2">Lịch sử giao dịch</p>
              {loadingTx ? (
                <div className="py-8 flex justify-center">
                  <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "28px" }}>autorenew</span>
                </div>
              ) : transactions.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-[#737686] text-sm">Chưa có giao dịch nào</p>
                </div>
              ) : (
                transactions.map((tx) => {
                  const meta = TX_LABELS[tx.event_type] ?? { label: tx.event_type, icon: "info", color: "text-[#737686]", sign: 1 as const };
                  const amount = tx.paid_amount ?? tx.total_amount ?? 0;
                  const isIncome = meta.sign === 1;
                  return (
                    <div key={tx.event_id} className="flex items-center gap-3 py-2.5 border-b border-[#f1f3ff] last:border-0">
                      <div className="w-9 h-9 rounded-full bg-[#f1f3ff] flex items-center justify-center shrink-0">
                        <span className={`material-symbols-outlined ${meta.color}`} style={{ fontSize: "18px" }}>{meta.icon}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[#141b2b] truncate">
                          {tx.material ? `${tx.material}${tx.quantity ? ` · ${tx.quantity} ${tx.unit ?? ""}` : ""}` : meta.label}
                        </p>
                        <p className="text-[11px] text-[#737686]">{fmtDate(tx.timestamp)} · {meta.label}</p>
                      </div>
                      {amount > 0 && (
                        <p className={`text-sm font-bold shrink-0 ${isIncome ? "text-[#16a34a]" : "text-[#ba1a1a]"}`}>
                          {isIncome ? "+" : "-"}{fmtVND(amount)}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* ── Payment mini-form ──────────────────────────────────────────── */}
            <div className="shrink-0 px-5 py-4 border-t border-[#f1f3ff] bg-white space-y-3">
              {payType === null ? (
                /* Action buttons */
                <div className="flex gap-3">
                  <button
                    onClick={() => { setPayType("payment"); setPayAmount(0); }}
                    className="flex-1 h-12 bg-[#16a34a] text-white font-bold rounded-2xl flex items-center justify-center gap-2 text-sm active:scale-95 transition-all shadow-sm"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>payments</span>
                    Trả nợ
                  </button>
                  <button
                    onClick={() => { setPayType("deposit"); setPayAmount(0); }}
                    className="flex-1 h-12 bg-[#1a56db] text-white font-bold rounded-2xl flex items-center justify-center gap-2 text-sm active:scale-95 transition-all shadow-sm"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>savings</span>
                    Cọc tiền
                  </button>
                </div>
              ) : (
                /* Amount input + confirm */
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-[#141b2b]">
                      {payType === "deposit" ? "💰 Cọc tiền" : "💳 Trả nợ"} — {detail.companyName}
                    </p>
                    <button onClick={() => setPayType(null)} className="text-xs text-[#737686] font-bold">Huỷ</button>
                  </div>
                  <MoneyInput
                    value={payAmount}
                    onChange={setPayAmount}
                    placeholder="Nhập số tiền VNĐ"
                    autoFocus
                    className="w-full h-13 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-lg font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                  />
                  <button
                    onClick={handleRecordPayment}
                    disabled={!payAmount || isSaving}
                    className={`w-full h-12 text-white font-bold rounded-2xl flex items-center justify-center gap-2 text-sm active:scale-95 transition-all disabled:opacity-50 ${payType === "deposit" ? "bg-[#1a56db]" : "bg-[#16a34a]"}`}
                  >
                    {isSaving
                      ? <><span className="material-symbols-outlined animate-spin" style={{ fontSize: "18px" }}>autorenew</span> Đang lưu...</>
                      : <><span className="material-symbols-outlined" style={{ fontSize: "18px" }}>{payType === "deposit" ? "savings" : "payments"}</span> Xác nhận {fmtVND(payAmount)}</>
                    }
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
