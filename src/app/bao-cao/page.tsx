"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import ExportMenu from "@/components/ExportMenu";
import { SupplierDebtItem, BudgetItem } from "@/types/schema";
import { useProject } from "@/lib/context/ProjectContext";

interface FinanceOverview {
  total_spent: number;
  total_debt: number;
  total_income: number;
  lastUpdatedAt: string;
}

export default function ReportsPage() {
  const [overview, setOverview] = useState<FinanceOverview>({ total_spent: 0, total_debt: 0, total_income: 0, lastUpdatedAt: "" });
  const [suppliers, setSuppliers] = useState<SupplierDebtItem[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorHeader, setErrorHeader] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const router = useRouter();
  const { activeProjectId, activeProject } = useProject();

  useEffect(() => {
    async function fetchData() {
      try {
        const { getFinanceOverview, getSuppliersWithDebt, getBudgetsWithSpend } = await import("@/lib/services/financeService");
        const [ovData, supData, budgetData] = await Promise.all([
          getFinanceOverview(activeProjectId),
          getSuppliersWithDebt(activeProjectId),
          getBudgetsWithSpend(activeProjectId),
        ]);
        setOverview(ovData as FinanceOverview);
        setSuppliers(supData);
        setBudgets(budgetData);
      } catch (err) {
        console.error("Failed to fetch reports:", err);
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("not-found") || msg.includes("database")) {
          setErrorHeader("Chưa khởi tạo Firestore Database");
        }
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, []);

  const fmt = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  const projectName = activeProject?.name ?? "Du-an";

  async function handleExport(type: "excel" | "pdf") {
    setIsExporting(true);
    try {
      const { exportFinanceToExcel, exportFinanceToPDF } = await import("@/lib/export/exportUtils");
      if (type === "excel") {
        await exportFinanceToExcel(overview, suppliers, budgets, projectName);
      } else {
        await exportFinanceToPDF(overview, suppliers, budgets, projectName);
      }
    } catch (err) {
      console.error(err);
      alert("Xuất file thất bại. Vui lòng thử lại.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl shadow-sm flex justify-between items-center h-[64px] px-4">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] transition-colors active:scale-95">
            <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
          </button>
          <h1 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Báo cáo tài chính</h1>
        </div>
        <button
          onClick={() => setShowExport(true)}
          disabled={isLoading}
          className="flex items-center gap-1.5 border border-[#1a56db] text-[#1a56db] px-3 py-1.5 rounded-full text-sm font-bold active:scale-95 transition-all disabled:opacity-40"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>download</span>
          Xuất
        </button>
      </header>

      <ExportMenu
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        isExporting={isExporting}
        options={[
          { label: "Xuất Excel (Tài chính)", icon: "table_chart", color: "#16a34a", onPress: () => handleExport("excel") },
          { label: "Xuất PDF (Tài chính)", icon: "picture_as_pdf", color: "#ba1a1a", onPress: () => handleExport("pdf") },
        ]}
      />

      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-6">

        {/* Error state */}
        {errorHeader && (
          <div className="bg-white rounded-[1.5rem] p-8 text-center space-y-4 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "48px" }}>database_off</span>
            <p className="font-bold text-[#ba1a1a]">{errorHeader}</p>
            <p className="text-xs text-[#737686] px-4">Firebase Database chưa được tạo. Hãy nhấn <b>&quot;Create Database&quot;</b> trong Firebase Console.</p>
            <button onClick={() => window.location.reload()} className="text-sm font-bold text-[#003fb1] underline">Thử lại</button>
          </div>
        )}

        {/* Summary Cards Row */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#003fb1] p-5 rounded-[1.5rem] shadow-xl text-white relative overflow-hidden">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full" />
            <span className="material-symbols-outlined text-white/70" style={{ fontSize: "24px" }}>payments</span>
            <p className="text-white/80 text-xs mt-2 font-medium">Tổng chi tiêu</p>
            <p className="text-2xl font-bold mt-0.5" style={{ fontFamily: "var(--font-lexend)" }}>
              {isLoading ? "..." : fmt(overview.total_spent / 1_000_000)}
            </p>
            <p className="text-xs text-white/60 font-bold">Triệu ₫</p>
          </div>

          <div
            className="bg-[#ba1a1a] p-5 rounded-[1.5rem] shadow-xl text-white relative overflow-hidden cursor-pointer active:scale-95 transition-all"
            onClick={() => router.push("/cong-no")}
          >
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full" />
            <span className="material-symbols-outlined text-white/70" style={{ fontSize: "24px" }}>account_balance</span>
            <p className="text-white/80 text-xs mt-2 font-medium">Tổng công nợ</p>
            <p className="text-2xl font-bold mt-0.5" style={{ fontFamily: "var(--font-lexend)" }}>
              {isLoading ? "..." : fmt(overview.total_debt / 1_000_000)}
            </p>
            <p className="text-xs text-white/60 font-bold">Xem chi tiết →</p>
          </div>
        </div>

        {/* Budget vs Actual */}
        <section className="space-y-3">
          <h2 className="font-bold text-lg text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
            Ngân sách theo hạng mục
          </h2>
          <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
            {isLoading ? (
              <div className="p-8 text-center">
                <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
              </div>
            ) : budgets.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "48px" }}>pie_chart</span>
                <p className="text-[#737686] text-sm">Chưa có hạng mục nào</p>
                <p className="text-[10px] text-[#737686]">Nhập: &quot;Dự trù móng 500 triệu&quot;</p>
              </div>
            ) : (
              <div className="divide-y divide-[#f1f3ff]">
                {budgets.map((b) => {
                  const pct = b.allocated_budget > 0 ? Math.min((b.total_spent / b.allocated_budget) * 100, 100) : 0;
                  const isOver = b.total_spent > b.allocated_budget;
                  const isWarn = pct >= 80;
                  const barColor = isOver ? "#ba1a1a" : isWarn ? "#f59e0b" : "#16a34a";
                  return (
                    <div key={b.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 bg-[#e9edff] rounded-xl flex items-center justify-center">
                            <span className="material-symbols-outlined text-[#003fb1]" style={{ fontSize: "16px" }}>construction</span>
                          </div>
                          <span className="font-bold text-[#141b2b] text-base capitalize">{b.categoryName}</span>
                        </div>
                        {isOver && (
                          <span className="text-[10px] font-black text-[#ba1a1a] bg-[#fff3f3] px-2 py-0.5 rounded-full">VƯỢT NS</span>
                        )}
                      </div>

                      {/* Progress bar */}
                      <div className="w-full bg-[#f1f3ff] rounded-full h-2.5 overflow-hidden">
                        <div
                          className="h-2.5 rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: barColor }}
                        />
                      </div>

                      <div className="flex justify-between text-xs text-[#737686]">
                        <span>Đã dùng: <span className="font-bold" style={{ color: barColor }}>{fmt(b.total_spent / 1_000_000)}Tr</span></span>
                        <span>Ngân sách: <span className="font-bold text-[#434654]">{fmt(b.allocated_budget / 1_000_000)}Tr</span></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Supplier List (abbreviated) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
              Nhà cung cấp
            </h2>
            <button
              onClick={() => router.push("/cong-no")}
              className="text-sm font-bold text-[#003fb1] flex items-center gap-1"
            >
              Xem công nợ
              <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>arrow_forward</span>
            </button>
          </div>

          <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
            {isLoading ? (
              <div className="p-8 text-center">
                <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
              </div>
            ) : suppliers.length === 0 ? (
              <div className="p-12 text-center">
                <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>store</span>
                <p className="mt-2 text-[#737686] text-base">Chưa có nhà cung cấp nào</p>
              </div>
            ) : (
              <div className="divide-y divide-[#f1f3ff]">
                {suppliers.slice(0, 5).map((sup) => (
                  <div key={sup.id} className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 bg-[#ffddb8] rounded-2xl flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[#2a1700]" style={{ fontSize: "22px" }}>store</span>
                      </div>
                      <div>
                        <p className="font-bold text-[#141b2b] text-base leading-tight">{sup.companyName}</p>
                        <p className="text-xs text-[#737686]">Mua: {fmt(sup.total_billed / 1_000_000)}Tr</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold text-base ${sup.debt > 0 ? "text-[#ba1a1a]" : "text-[#16a34a]"}`}>
                        {sup.debt > 0 ? `-${fmt(sup.debt / 1_000_000)}` : `+${fmt(Math.abs(sup.debt) / 1_000_000)}`}Tr
                      </p>
                      <p className="text-[10px] font-black text-[#737686] uppercase">{sup.debt > 0 ? "Còn nợ" : "Dư cọc"}</p>
                    </div>
                  </div>
                ))}
                {suppliers.length > 5 && (
                  <div className="p-3 text-center">
                    <button onClick={() => router.push("/cong-no")} className="text-sm font-bold text-[#003fb1]">
                      Xem thêm {suppliers.length - 5} nhà cung cấp khác →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

      </main>

      <BottomNav />
    </div>
  );
}
