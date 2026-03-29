"use client";

import { useEffect, useState, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import BottomNav from "@/components/BottomNav";
import MoneyInput from "@/components/MoneyInput";
import ExportMenu from "@/components/ExportMenu";
import { SupplierDebtItem, BudgetItem } from "@/types/schema";
import { SupplierTransaction } from "@/lib/services/financeService";
import { useProject } from "@/lib/context/ProjectContext";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtVND(n: number) {
  if (!n) return "0 ₫";
  if (Math.abs(n) >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;
  return `${n.toLocaleString("vi-VN")} ₫`;
}

function fmtMil(n: number) {
  return (n / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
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
  expense:           { label: "Chi phí",   icon: "outbound",       color: "text-[#ba1a1a]", sign: -1 },
  income:            { label: "Thu nhập",  icon: "inbound",        color: "text-[#16a34a]", sign:  1 },
};

interface FinanceOverview {
  total_spent: number;
  total_debt: number;
  total_income: number;
  lastUpdatedAt: string;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface TransactionListProps {
  transactions: SupplierTransaction[];
  loading: boolean;
}

function TransactionList({ transactions, loading }: TransactionListProps) {
  if (loading) {
    return (
      <div className="py-6 flex justify-center">
        <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "28px" }}>autorenew</span>
      </div>
    );
  }
  if (transactions.length === 0) {
    return (
      <div className="py-6 text-center">
        <p className="text-[#737686] text-sm">Chưa có giao dịch nào</p>
      </div>
    );
  }
  return (
    <div className="space-y-0">
      {transactions.map((tx) => {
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
      })}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TaiChinhPage() {
  // Data
  const [overview, setOverview] = useState<FinanceOverview>({ total_spent: 0, total_debt: 0, total_income: 0, lastUpdatedAt: "" });
  const [suppliers, setSuppliers] = useState<SupplierDebtItem[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState<"cong-ty" | "hang-muc" | "so-quy">("cong-ty");

  // Company filter
  const [selectedSupplier, setSelectedSupplier] = useState<string>("all");

  // Accordion expand state (supplier id → expanded?)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [txMap, setTxMap] = useState<Record<string, SupplierTransaction[]>>({});
  const [loadingTxIds, setLoadingTxIds] = useState<Set<string>>(new Set());

  // Detail sheet (single supplier view when filter selected)
  const [detailTxs, setDetailTxs] = useState<SupplierTransaction[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // General Ledger
  const [allTxs, setAllTxs] = useState<SupplierTransaction[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);

  // Payment drawer
  const [paySupplier, setPaySupplier] = useState<SupplierDebtItem | null>(null);
  const [payType, setPayType] = useState<"payment" | "deposit" | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  const { activeProjectId, activeProject } = useProject();
  const [showExport, setShowExport] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { getFinanceOverview, getSuppliersWithDebt, getBudgetsWithSpend, getAllTransactions } = await import("@/lib/services/financeService");
      const [ov, sups, buds, txs] = await Promise.all([
        getFinanceOverview(activeProjectId),
        getSuppliersWithDebt(activeProjectId),
        getBudgetsWithSpend(activeProjectId),
        getAllTransactions(activeProjectId, 50),
      ]);
      setOverview(ov as FinanceOverview);
      setSuppliers(sups);
      setBudgets(buds);
      setAllTxs(txs);
    } catch (err) {
      console.error(err);
      setErrorMsg("Không tải được dữ liệu. Vui lòng thử lại.");
    } finally {
      setIsLoading(false);
    }
  }, [activeProjectId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // When selected supplier changes, load detail transactions
  useEffect(() => {
    if (selectedSupplier === "all") {
      setDetailTxs([]);
      return;
    }
    const sup = suppliers.find((s) => s.id === selectedSupplier);
    if (!sup) return;
    setLoadingDetail(true);
    import("@/lib/services/financeService")
      .then(({ getSupplierTransactions }) => getSupplierTransactions(activeProjectId, sup.companyName))
      .then(setDetailTxs)
      .catch(() => setDetailTxs([]))
      .finally(() => setLoadingDetail(false));
  }, [selectedSupplier, suppliers]);

  // ── Accordion toggle ───────────────────────────────────────────────────────

  async function toggleExpand(sup: SupplierDebtItem) {
    const id = sup.id;
    if (expandedIds.has(id)) {
      setExpandedIds((prev) => { const s = new Set(prev); s.delete(id); return s; });
      return;
    }
    setExpandedIds((prev) => new Set(prev).add(id));
    if (!txMap[id]) {
      setLoadingTxIds((prev) => new Set(prev).add(id));
      try {
        const { getSupplierTransactions } = await import("@/lib/services/financeService");
        const txs = await getSupplierTransactions(activeProjectId, sup.companyName);
        setTxMap((prev) => ({ ...prev, [id]: txs }));
      } catch {
        setTxMap((prev) => ({ ...prev, [id]: [] }));
      } finally {
        setLoadingTxIds((prev) => { const s = new Set(prev); s.delete(id); return s; });
      }
    }
  }

  // ── Payment ────────────────────────────────────────────────────────────────

  async function handleRecordPayment() {
    if (!paySupplier || !payAmount || !payType) return;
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
          supplier: paySupplier.companyName,
          paid_amount: payAmount,
          notes: `${payType === "deposit" ? "Cọc tiền" : "Thanh toán nợ"} ${paySupplier.companyName}`,
        },
        confidence: 1,
      }, activeProjectId);
      setPaySupplier(null);
      setPayType(null);
      setPayAmount(0);
      // Invalidate tx cache for this supplier
      setTxMap((prev) => { const n = { ...prev }; delete n[paySupplier.id]; return n; });
      setExpandedIds((prev) => { const s = new Set(prev); s.delete(paySupplier.id); return s; });
      await fetchData();
    } catch (err) {
      console.error(err);
      alert("Có lỗi khi lưu. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  }

  // ── Derived ────────────────────────────────────────────────────────────────

  const totalDebt = suppliers.reduce((s, sup) => s + sup.debt, 0);
  const selectedSupData = suppliers.find((s) => s.id === selectedSupplier) ?? null;
  const projectName = activeProject?.name ?? "Du-an";

  async function handleExportTransactions() {
    setIsExporting(true);
    try {
      const { exportTransactionsToExcel } = await import("@/lib/export/exportUtils");
      await exportTransactionsToExcel(allTxs, projectName);
    } catch (err) {
      console.error(err);
      alert("Xuất file thất bại. Vui lòng thử lại.");
    } finally {
      setIsExporting(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">

      <ExportMenu
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        isExporting={isExporting}
        options={[
          { label: "Xuất Excel (Sổ giao dịch)", icon: "table_chart", color: "#16a34a", onPress: handleExportTransactions },
        ]}
      />

      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-xl shadow-sm flex items-center justify-between h-[64px] px-4">
        <h1 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Tài chính</h1>
        <button
          onClick={() => setShowExport(true)}
          disabled={isLoading}
          className="flex items-center gap-1.5 border border-[#1a56db] text-[#1a56db] px-3 py-1.5 rounded-full text-sm font-bold active:scale-95 transition-all disabled:opacity-40"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>download</span>
          Xuất
        </button>
      </header>

      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-4">

        {/* Error */}
        {errorMsg && (
          <div className="bg-white rounded-[1.5rem] p-6 text-center space-y-3 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "40px" }}>error_outline</span>
            <p className="text-[#ba1a1a] font-bold text-sm">{errorMsg}</p>
            <button onClick={fetchData} className="text-sm font-bold text-[#003fb1] underline">Thử lại</button>
          </div>
        )}

        {/* ── SECTION 1: Summary cards ────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3">
          {/* Đã chi */}
          <div className="bg-[#003fb1] p-4 rounded-[1.25rem] shadow-lg text-white relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/10 rounded-full" />
            <span className="material-symbols-outlined text-white/70" style={{ fontSize: "20px" }}>payments</span>
            <p className="text-white/75 text-[10px] mt-1.5 font-semibold leading-tight uppercase">Tổng Chi (Vật tư + Lương...)</p>
            <p className="text-xl font-bold mt-0.5 leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>
              {isLoading ? "..." : fmtMil(overview.total_spent)}
            </p>
            <p className="text-[9px] text-white/60 font-bold">Triệu ₫</p>
          </div>

          {/* Còn nợ */}
          <div className="bg-[#ba1a1a] p-4 rounded-[1.25rem] shadow-lg text-white relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-20 h-20 bg-white/10 rounded-full" />
            <span className="material-symbols-outlined text-white/70" style={{ fontSize: "20px" }}>account_balance</span>
            <p className="text-white/75 text-[10px] mt-1.5 font-semibold leading-tight uppercase">Tổng nợ công ty</p>
            <p className="text-xl font-bold mt-0.5 leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>
              {isLoading ? "..." : fmtMil(totalDebt)}
            </p>
            <p className="text-[9px] text-white/60 font-bold">Triệu ₫</p>
          </div>

          {/* Đã trả */}
          <div className="bg-white p-4 rounded-[1.25rem] shadow-sm border border-[#c3c5d7]/30 relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-20 h-20 bg-[#f0fdf4] rounded-full" />
            <span className="material-symbols-outlined text-[#16a34a]" style={{ fontSize: "20px" }}>check_circle</span>
            <p className="text-[#16a34a] text-[10px] mt-1.5 font-semibold leading-tight uppercase">Thực tế đã trả</p>
            <p className="text-xl font-bold mt-0.5 text-[#141b2b] leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>
              {isLoading ? "..." : fmtMil(Math.max(0, overview.total_spent - totalDebt))}
            </p>
            <p className="text-[9px] text-[#737686] font-bold">Triệu ₫</p>
          </div>

          {/* Thu nhập */}
          <div className="bg-white p-4 rounded-[1.25rem] shadow-sm border border-[#c3c5d7]/30 relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-20 h-20 bg-[#eff6ff] rounded-full" />
            <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "20px" }}>account_balance_wallet</span>
            <p className="text-[#1a56db] text-[10px] mt-1.5 font-semibold leading-tight uppercase">Tổng thu/Hoàn tiền</p>
            <p className="text-xl font-bold mt-0.5 text-[#141b2b] leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>
              {isLoading ? "..." : fmtMil(overview.total_income)}
            </p>
            <p className="text-[9px] text-[#737686] font-bold">Triệu ₫</p>
          </div>
        </div>

        {/* ── SECTION 2: Tabs ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-[1.25rem] p-1.5 shadow-sm border border-[#c3c5d7]/20 flex gap-1">
          <button
            onClick={() => setActiveTab("cong-ty")}
            className={`flex-1 h-10 rounded-xl text-sm font-bold transition-all ${
              activeTab === "cong-ty"
                ? "bg-[#1a56db] text-white shadow-md"
                : "text-[#737686] hover:bg-[#f1f3ff]"
            }`}
          >
            Theo công ty
          </button>
          <button
            onClick={() => setActiveTab("hang-muc")}
            className={`flex-1 h-10 rounded-xl text-sm font-bold transition-all ${
              activeTab === "hang-muc"
                ? "bg-[#1a56db] text-white shadow-md"
                : "text-[#737686] hover:bg-[#f1f3ff]"
            }`}
          >
            Hạng mục
          </button>
          <button
            onClick={() => setActiveTab("so-quy")}
            className={`flex-1 h-10 rounded-xl text-sm font-bold transition-all ${
              activeTab === "so-quy"
                ? "bg-[#1a56db] text-white shadow-md"
                : "text-[#737686] hover:bg-[#f1f3ff]"
            }`}
          >
            Sổ quỹ
          </button>
        </div>

        {/* ── Tab: Theo công ty ────────────────────────────────────────────────── */}
        {activeTab === "cong-ty" && (
          <section className="space-y-3">

            {/* Filter dropdown */}
            <div className="relative">
              <select
                value={selectedSupplier}
                onChange={(e) => setSelectedSupplier(e.target.value)}
                className="w-full h-12 px-4 pr-10 bg-white rounded-[1rem] border border-[#c3c5d7]/40 text-[#141b2b] font-semibold text-sm shadow-sm appearance-none focus:outline-none focus:ring-2 focus:ring-[#1a56db]"
              >
                <option value="all">Tất cả nhà cung cấp</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.companyName}</option>
                ))}
              </select>
              <span
                className="material-symbols-outlined text-[#737686] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ fontSize: "20px" }}
              >expand_more</span>
            </div>

            {/* Loading */}
            {isLoading && (
              <div className="bg-white rounded-[1.5rem] p-10 flex justify-center shadow-sm border border-[#c3c5d7]/20">
                <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "36px" }}>autorenew</span>
              </div>
            )}

            {/* Empty */}
            {!isLoading && suppliers.length === 0 && (
              <div className="bg-white rounded-[1.5rem] p-12 text-center space-y-2 shadow-sm border border-[#c3c5d7]/20">
                <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>handshake</span>
                <p className="text-[#737686] text-base">Chưa có nhà cung cấp nào</p>
              </div>
            )}

            {/* ALL suppliers list (accordion) */}
            {!isLoading && selectedSupplier === "all" && suppliers.length > 0 && (
              <div className="space-y-3">
                {suppliers.map((sup) => {
                  const expanded = expandedIds.has(sup.id);
                  const loadingTx = loadingTxIds.has(sup.id);
                  const txs = txMap[sup.id] ?? [];
                  return (
                    <div key={sup.id} className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
                      {/* Card header */}
                      <div
                        className="p-4 cursor-pointer active:bg-[#f9f9ff] transition-colors"
                        onClick={() => toggleExpand(sup)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${sup.debt > 0 ? "bg-[#ffddb8]" : "bg-[#dcfce7]"}`}>
                              <span className={`material-symbols-outlined ${sup.debt > 0 ? "text-[#2a1700]" : "text-[#166534]"}`} style={{ fontSize: "24px" }}>store</span>
                            </div>
                            <div>
                              <p className="font-bold text-[#141b2b] text-base leading-tight">{sup.companyName}</p>
                              <p className={`text-xs font-semibold mt-0.5 ${sup.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>
                                {sup.debt > 0 ? `Còn nợ ${fmtVND(sup.debt)}` : "Không còn nợ"}
                              </p>
                            </div>
                          </div>
                          <span
                            className="material-symbols-outlined text-[#c3c5d7] transition-transform duration-200"
                            style={{ fontSize: "22px", transform: expanded ? "rotate(180deg)" : "rotate(0deg)" }}
                          >expand_more</span>
                        </div>

                        {/* Stats row */}
                        <div className="mt-3 grid grid-cols-4 gap-1.5">
                          <div className="bg-[#f9f9ff] rounded-xl px-2 py-1.5 text-center">
                            <p className="text-[9px] text-[#737686] font-semibold uppercase">Đã mua</p>
                            <p className="text-xs font-bold text-[#141b2b] mt-0.5">{fmtVND(sup.total_billed)}</p>
                          </div>
                          <div className="bg-[#eff6ff] rounded-xl px-2 py-1.5 text-center">
                            <p className="text-[9px] text-[#1a56db] font-semibold uppercase">Đã cọc</p>
                            <p className="text-xs font-bold text-[#1a56db] mt-0.5">{fmtVND(sup.total_deposit)}</p>
                          </div>
                          <div className="bg-[#f0fdf4] rounded-xl px-2 py-1.5 text-center">
                            <p className="text-[9px] text-[#16a34a] font-semibold uppercase">Đã trả</p>
                            <p className="text-xs font-bold text-[#16a34a] mt-0.5">{fmtVND(sup.total_paid)}</p>
                          </div>
                          <div className={`rounded-xl px-2 py-1.5 text-center ${sup.debt > 0 ? "bg-[#fff3f3]" : "bg-[#f0fdf4]"}`}>
                            <p className={`text-[9px] font-semibold uppercase ${sup.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>Còn nợ</p>
                            <p className={`text-xs font-bold mt-0.5 ${sup.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>{fmtVND(sup.debt)}</p>
                          </div>
                        </div>
                      </div>

                      {/* Expanded: transactions + payment buttons */}
                      {expanded && (
                        <div className="border-t border-[#f1f3ff]">
                          <div className="px-4 pt-3 pb-1">
                            <p className="text-[10px] font-bold text-[#737686] uppercase mb-2">Lịch sử giao dịch</p>
                            <TransactionList transactions={txs} loading={loadingTx} />
                          </div>
                          {/* Payment buttons */}
                          <div className="px-4 py-3 flex gap-2 border-t border-[#f1f3ff]">
                            <button
                              onClick={(e) => { e.stopPropagation(); setPaySupplier(sup); setPayType("payment"); setPayAmount(0); }}
                              className="flex-1 h-11 bg-[#16a34a] text-white font-bold rounded-2xl flex items-center justify-center gap-1.5 text-xs active:scale-95 transition-all shadow-sm"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>payments</span>
                              Ghi thanh toán
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setPaySupplier(sup); setPayType("deposit"); setPayAmount(0); }}
                              className="flex-1 h-11 bg-[#1a56db] text-white font-bold rounded-2xl flex items-center justify-center gap-1.5 text-xs active:scale-95 transition-all shadow-sm"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>savings</span>
                              Ghi cọc
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Single supplier detail */}
            {!isLoading && selectedSupplier !== "all" && selectedSupData && (
              <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
                {/* Company header */}
                <div className="p-5 border-b border-[#f1f3ff]">
                  <div className="flex items-center gap-3">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${selectedSupData.debt > 0 ? "bg-[#ffddb8]" : "bg-[#dcfce7]"}`}>
                      <span className={`material-symbols-outlined ${selectedSupData.debt > 0 ? "text-[#2a1700]" : "text-[#166534]"}`} style={{ fontSize: "28px" }}>store</span>
                    </div>
                    <div>
                      <h2 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>{selectedSupData.companyName}</h2>
                      <p className={`text-sm font-bold mt-0.5 ${selectedSupData.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>
                        {selectedSupData.debt > 0 ? `Còn nợ ${fmtVND(selectedSupData.debt)}` : "Không còn nợ"}
                      </p>
                    </div>
                  </div>

                  {/* Summary chips */}
                  <div className="grid grid-cols-4 gap-2 mt-4">
                    <div className="bg-[#f9f9ff] rounded-2xl px-2 py-2.5 text-center border border-[#f1f3ff]">
                      <p className="text-[9px] text-[#737686] font-bold uppercase">Đã mua</p>
                      <p className="text-sm font-bold text-[#141b2b] mt-0.5">{fmtVND(selectedSupData.total_billed)}</p>
                    </div>
                    <div className="bg-[#eff6ff] rounded-2xl px-2 py-2.5 text-center border border-[#dbeafe]">
                      <p className="text-[9px] text-[#1a56db] font-bold uppercase">Đã cọc</p>
                      <p className="text-sm font-bold text-[#1a56db] mt-0.5">{fmtVND(selectedSupData.total_deposit)}</p>
                    </div>
                    <div className="bg-[#f0fdf4] rounded-2xl px-2 py-2.5 text-center border border-[#bbf7d0]">
                      <p className="text-[9px] text-[#16a34a] font-bold uppercase">Đã trả</p>
                      <p className="text-sm font-bold text-[#16a34a] mt-0.5">{fmtVND(selectedSupData.total_paid)}</p>
                    </div>
                    <div className={`rounded-2xl px-2 py-2.5 text-center border ${selectedSupData.debt > 0 ? "bg-[#fff3f3] border-[#fecaca]" : "bg-[#f0fdf4] border-[#bbf7d0]"}`}>
                      <p className={`text-[9px] font-bold uppercase ${selectedSupData.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>Còn nợ</p>
                      <p className={`text-sm font-bold mt-0.5 ${selectedSupData.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>{fmtVND(selectedSupData.debt)}</p>
                    </div>
                  </div>
                </div>

                {/* Transactions */}
                <div className="px-5 pt-4 pb-2">
                  <p className="text-[10px] font-bold text-[#737686] uppercase mb-3">Lịch sử giao dịch</p>
                  <TransactionList transactions={detailTxs} loading={loadingDetail} />
                </div>

                {/* Payment buttons */}
                <div className="px-5 py-4 flex gap-3 border-t border-[#f1f3ff]">
                  <button
                    onClick={() => { setPaySupplier(selectedSupData); setPayType("payment"); setPayAmount(0); }}
                    className="flex-1 h-12 bg-[#16a34a] text-white font-bold rounded-2xl flex items-center justify-center gap-2 text-sm active:scale-95 transition-all shadow-sm"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>payments</span>
                    Ghi thanh toán
                  </button>
                  <button
                    onClick={() => { setPaySupplier(selectedSupData); setPayType("deposit"); setPayAmount(0); }}
                    className="flex-1 h-12 bg-[#1a56db] text-white font-bold rounded-2xl flex items-center justify-center gap-2 text-sm active:scale-95 transition-all shadow-sm"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>savings</span>
                    Ghi cọc
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── Tab: Theo hạng mục ───────────────────────────────────────────────── */}
        {activeTab === "hang-muc" && (
          <section className="space-y-3">
            {isLoading ? (
              <div className="bg-white rounded-[1.5rem] p-10 flex justify-center shadow-sm border border-[#c3c5d7]/20">
                <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "36px" }}>autorenew</span>
              </div>
            ) : budgets.length === 0 ? (
              <div className="bg-white rounded-[1.5rem] p-12 text-center space-y-2 shadow-sm border border-[#c3c5d7]/20">
                <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>pie_chart</span>
                <p className="text-[#737686] text-base">Chưa có hạng mục nào</p>
                <p className="text-[11px] text-[#737686]">Nhập: &quot;Dự trù móng 500 triệu&quot;</p>
              </div>
            ) : (
              <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
                <div className="divide-y divide-[#f1f3ff]">
                  {budgets.map((b) => {
                    const hasBudget = b.allocated_budget > 0;
                    const pct = hasBudget ? Math.min((b.total_spent / b.allocated_budget) * 100, 100) : 0;
                    const isOver = hasBudget && b.total_spent > b.allocated_budget;
                    const isWarn = pct >= 80;
                    const barColor = isOver ? "#ba1a1a" : isWarn ? "#f59e0b" : "#1a56db";
                    const remaining = hasBudget ? b.allocated_budget - b.total_spent : 0;
                    return (
                      <div key={b.id} className="p-4 space-y-2.5">
                        {/* Name + badge */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 bg-[#e9edff] rounded-xl flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "18px" }}>construction</span>
                            </div>
                            <span className="font-bold text-[#141b2b] text-base capitalize">{b.categoryName}</span>
                          </div>
                          {isOver && (
                            <span className="text-[9px] font-black text-[#ba1a1a] bg-[#fff3f3] px-2 py-0.5 rounded-full">VƯỢT NS</span>
                          )}
                        </div>

                        {/* Progress bar */}
                        {hasBudget && (
                          <div className="w-full bg-[#f1f3ff] rounded-full h-2.5 overflow-hidden">
                            <div
                              className="h-2.5 rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, backgroundColor: barColor }}
                            />
                          </div>
                        )}

                        {/* Stats */}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#737686]">
                          <span>
                            Đã chi: <span className="font-bold" style={{ color: barColor }}>
                              {fmtMil(b.total_spent)} Tr
                            </span>
                          </span>
                          <span>
                            Ngân sách: <span className="font-bold text-[#434654]">
                              {hasBudget ? `${fmtMil(b.allocated_budget)} Tr` : "Chưa đặt"}
                            </span>
                          </span>
                          {hasBudget && (
                            <span>
                              Còn lại: <span className={`font-bold ${remaining >= 0 ? "text-[#16a34a]" : "text-[#ba1a1a]"}`}>
                                {fmtMil(Math.abs(remaining))} Tr
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── Tab: Sổ quỹ ──────────────────────────────────────────────────────── */}
        {activeTab === "so-quy" && (
          <section className="space-y-3">
             <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-[#141b2b]">Nhật ký thu chi</h3>
                  <div className="px-2.5 py-1 bg-[#f1f3ff] rounded-lg text-[10px] font-bold text-[#003fb1]">50 GẦN NHẤT</div>
                </div>
                <TransactionList transactions={allTxs} loading={isLoading} />
             </div>
          </section>
        )}

      </main>

      {/* ── Payment Drawer ────────────────────────────────────────────────────── */}
      {paySupplier && payType !== null && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => !isSaving && (setPaySupplier(null), setPayType(null))} />
          <div
            className="relative w-full bg-white rounded-t-[2rem] flex flex-col max-w-2xl mx-auto"
            style={{ marginBottom: "88px" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag handle */}
            <div className="pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 bg-[#c3c5d7] rounded-full" />
            </div>

            <div className="px-5 pt-2 pb-6 space-y-4">
              {/* Title */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-base font-bold text-[#141b2b]">
                    {payType === "deposit" ? "Ghi cọc" : "Ghi thanh toán"}
                  </p>
                  <p className="text-sm text-[#737686] mt-0.5">{paySupplier.companyName}</p>
                </div>
                <button
                  onClick={() => { setPaySupplier(null); setPayType(null); }}
                  className="w-9 h-9 bg-[#f1f3ff] rounded-full flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[#434654]" style={{ fontSize: "18px" }}>close</span>
                </button>
              </div>

              {/* Toggle Trả nợ / Cọc */}
              <div className="bg-[#f1f3ff] rounded-[1rem] p-1 flex gap-1">
                <button
                  onClick={() => { setPayType("payment"); setPayAmount(0); }}
                  className={`flex-1 h-10 rounded-xl text-sm font-bold transition-all ${payType === "payment" ? "bg-[#16a34a] text-white shadow" : "text-[#737686]"}`}
                >
                  Trả nợ
                </button>
                <button
                  onClick={() => { setPayType("deposit"); setPayAmount(0); }}
                  className={`flex-1 h-10 rounded-xl text-sm font-bold transition-all ${payType === "deposit" ? "bg-[#1a56db] text-white shadow" : "text-[#737686]"}`}
                >
                  Cọc tiền
                </button>
              </div>

              {/* Amount input */}
              <MoneyInput
                value={payAmount}
                onChange={setPayAmount}
                placeholder="Nhập số tiền VNĐ"
                autoFocus
                className="w-full h-14 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-lg font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
              />

              {/* Confirm */}
              <button
                onClick={handleRecordPayment}
                disabled={!payAmount || isSaving}
                className={`w-full h-12 text-white font-bold rounded-2xl flex items-center justify-center gap-2 text-sm active:scale-95 transition-all disabled:opacity-50 ${payType === "deposit" ? "bg-[#1a56db]" : "bg-[#16a34a]"}`}
              >
                {isSaving ? (
                  <>
                    <span className="material-symbols-outlined animate-spin" style={{ fontSize: "18px" }}>autorenew</span>
                    Đang lưu...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>{payType === "deposit" ? "savings" : "payments"}</span>
                    Xác nhận {fmtVND(payAmount)}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
