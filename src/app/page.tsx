"use client";

import { useEffect, useState } from "react";
import BottomNav from "@/components/BottomNav";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardData } from "@/lib/services/dashboardService";
import { TaskItem } from "@/types/schema";
import { useProject } from "@/lib/context/ProjectContext";

const eventTypeLabel: Record<string, { label: string; icon: string; color: string }> = {
  material_delivery: { label: "Nhập kho",   icon: "inventory_2",    color: "text-[#16a34a]" },
  material_usage:    { label: "Xuất kho",   icon: "outbox",         color: "text-[#003fb1]" },
  material_purchase: { label: "Mua hàng",   icon: "shopping_cart",  color: "text-[#003fb1]" },
  purchase_order:    { label: "Đặt hàng",   icon: "receipt_long",   color: "text-[#7c3aed]" },
  stock_in:          { label: "Nhập kho",   icon: "move_to_inbox",  color: "text-[#16a34a]" },
  stock_out:         { label: "Xuất kho",   icon: "outbox",         color: "text-[#003fb1]" },
  budget_set:        { label: "Ngân sách",  icon: "pie_chart",      color: "text-[#f59e0b]" },
  task_schedule:     { label: "Nhắc nhở",   icon: "notifications",  color: "text-[#f59e0b]" },
  payment:           { label: "Trả nợ",     icon: "payments",       color: "text-[#16a34a]" },
  deposit:           { label: "Cọc tiền",   icon: "savings",        color: "text-[#16a34a]" },
  expense:           { label: "Chi phí",    icon: "outbound",       color: "text-[#ba1a1a]" },
  income:            { label: "Thu nhập",   icon: "inbound",        color: "text-[#16a34a]" },
};

function formatRelativeTime(iso: string): string {
  if (!iso) return "---";
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 2) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} giờ trước`;
  return d.toLocaleDateString("vi-VN");
}

function formatTaskDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((d.getTime() - today.setHours(0,0,0,0)) / 86_400_000);
  if (diff === 0) return "Hôm nay";
  if (diff === 1) return "Ngày mai";
  if (diff > 0) return `${diff} ngày nữa`;
  return "Đã qua";
}

export default function HomePage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const { activeProjectId, activeProject } = useProject();

  useEffect(() => {
    async function fetchData() {
      try {
        const { getDashboardData } = await import("@/lib/services/dashboardService");
        const result = await getDashboardData(activeProjectId);
        setData(result);
      } catch (err) {
        console.error("Dashboard fetch failed:", err);
        // Non-blocking: show zeros on error
        setData({ total_spent: 0, total_debt: 0, total_income: 0, inventoryCount: 0, upcomingTasks: [], pendingOrders: [], recentActivities: [] });
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, []);

  const fmt = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  const nextTask: TaskItem | undefined = data?.upcomingTasks?.[0];

  return (
    <div className="min-h-screen pb-32 bg-[#f9f9ff]">
      {/* TopAppBar */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl shadow-xl shadow-black/5 flex justify-between items-center h-[72px] px-6">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "28px" }}>menu</span>
          <div className="flex flex-col">
            <h1 className="font-bold text-[#1a56db] tracking-tight text-[1.375rem]" style={{ fontFamily: "var(--font-lexend)" }}>
              Architectural Ledger
            </h1>
            <div className="flex items-center gap-1">
              <Link href="/du-an" className="flex items-center gap-1">
                <span className="text-[#434654] text-sm font-medium">
                  {activeProject?.name ?? "Chọn dự án"}
                </span>
                <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>expand_more</span>
              </Link>
            </div>
          </div>
        </div>
        <button
          onClick={() => router.push("/nhiem-vu")}
          className="relative active:scale-95 transition-transform"
        >
          <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "28px" }}>notifications</span>
          {(data?.upcomingTasks?.length ?? 0) > 0 && (
            <div className="absolute top-0 right-0 w-2.5 h-2.5 bg-[#ba1a1a] rounded-full border-2 border-white" />
          )}
        </button>
      </header>

      <main className="mt-[88px] px-5 space-y-6 max-w-2xl mx-auto">
        {/* Summary Cards */}
        <section className="grid grid-cols-2 gap-3">
          {/* Tồn kho */}
          <div className="col-span-2 bg-white p-4 rounded-[1rem] shadow-sm border border-[#c3c5d7]/20 flex items-center justify-between">
            <div>
              <span className="text-[#434654] font-medium text-sm block">Loại vật tư trong kho</span>
              <div className="flex items-baseline gap-2">
                {isLoading ? (
                  <span className="font-bold text-4xl text-[#003fb1]" style={{ fontFamily: "var(--font-lexend)" }}>...</span>
                ) : (
                  <span className="font-bold text-4xl text-[#003fb1]" style={{ fontFamily: "var(--font-lexend)" }}>
                    {data?.inventoryCount ?? 0}
                  </span>
                )}
                <span className="text-[#434654] text-sm font-medium">loại</span>
              </div>
            </div>
            <div className="w-12 h-12 bg-[#dbe1ff] rounded-full flex items-center justify-center">
              <span className="material-symbols-outlined text-[#003fb1]" style={{ fontSize: "24px" }}>inventory</span>
            </div>
          </div>

          {/* Chi tiêu */}
          <div
            className="bg-white p-4 rounded-[1rem] shadow-sm border border-[#c3c5d7]/20 flex flex-col justify-center h-24 cursor-pointer active:scale-95 transition-all"
            onClick={() => router.push("/bao-cao")}
          >
            <span className="text-[#434654] font-medium text-sm">Chi tiêu</span>
            <div className="flex items-baseline gap-1">
              <span className="font-bold text-2xl text-[#003fb1]" style={{ fontFamily: "var(--font-lexend)" }}>
                {isLoading ? "..." : fmt((data?.total_spent ?? 0) / 1_000_000)}
              </span>
              <span className="text-[#003fb1] font-bold text-sm">Tr</span>
            </div>
          </div>

          {/* Công nợ */}
          <div
            className="bg-white p-4 rounded-[1rem] shadow-sm border border-[#c3c5d7]/20 flex flex-col justify-center h-24 cursor-pointer active:scale-95 transition-all"
            onClick={() => router.push("/tai-chinh")}
          >
            <span className="text-[#434654] font-medium text-sm">Công nợ</span>
            <div className="flex items-baseline gap-1">
              <span className="font-bold text-2xl text-[#ba1a1a]" style={{ fontFamily: "var(--font-lexend)" }}>
                {isLoading ? "..." : fmt((data?.total_debt ?? 0) / 1_000_000)}
              </span>
              <span className="text-[#ba1a1a] font-bold text-sm">Tr</span>
            </div>
          </div>

          {/* Thu nhập */}
          <div
            className="bg-white p-4 rounded-[1rem] shadow-sm border border-[#c3c5d7]/20 flex flex-col justify-center h-24 cursor-pointer active:scale-95 transition-all"
            onClick={() => router.push("/tai-chinh")}
          >
            <span className="text-[#434654] font-medium text-sm">Thu nhập</span>
            <div className="flex items-baseline gap-1">
              <span className="font-bold text-2xl text-[#16a34a]" style={{ fontFamily: "var(--font-lexend)" }}>
                {isLoading ? "..." : fmt((data?.total_income ?? 0) / 1_000_000)}
              </span>
              <span className="text-[#16a34a] font-bold text-sm">Tr</span>
            </div>
          </div>
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-4 gap-3">
          {[
            { icon: "inventory_2",   label: "Nhập",  href: "/tro-ly", color: "bg-[#1a56db]" },
            { icon: "outbox",        label: "Xuất",  href: "/tro-ly", color: "bg-[#1a56db]" },
            { icon: "receipt_long",  label: "Đơn",   href: "/don-hang", color: "bg-[#7c3aed]" },
            { icon: "smart_toy",     label: "AI",    href: "/tro-ly", color: "bg-[#fea619]" },
          ].map((action) => (
            <Link href={action.href} key={action.label} className="flex flex-col items-center gap-1.5 active:scale-90 transition-transform">
              <div className={`w-14 h-14 rounded-xl ${action.color} flex items-center justify-center text-white shadow-lg`}>
                <span className="material-symbols-outlined" style={{ fontSize: "24px" }}>{action.icon}</span>
              </div>
              <span className="text-xs font-bold text-[#141b2b] tracking-wide">{action.label}</span>
            </Link>
          ))}
        </section>

        {/* Pending Orders Banner — only shows if there are pending orders */}
        {!isLoading && (data?.pendingOrders?.length ?? 0) > 0 && (
          <section
            className="bg-[#7c3aed] rounded-[1rem] p-4 shadow-xl flex items-center justify-between text-white cursor-pointer active:scale-95 transition-all"
            onClick={() => router.push("/don-hang")}
          >
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-full">
                <span className="material-symbols-outlined" style={{ fontSize: "20px", fontVariationSettings: "'FILL' 1" }}>receipt_long</span>
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>
                  {data!.pendingOrders.length} đơn đang chờ giao
                </span>
                <span className="text-sm opacity-90 font-medium">
                  {data!.pendingOrders[0]?.material} · {data!.pendingOrders[0]?.supplierName}
                </span>
              </div>
            </div>
            <div className="bg-white text-[#7c3aed] px-4 py-2 rounded-full font-bold shadow-md text-sm whitespace-nowrap">
              Xem
            </div>
          </section>
        )}

        {/* Reminder Banner — only shows if there's a pending task */}
        {!isLoading && nextTask && (
          <section
            className="bg-[#f59e0b] rounded-[1rem] p-4 shadow-xl flex items-center justify-between text-white relative overflow-hidden cursor-pointer active:scale-95 transition-all"
            onClick={() => router.push("/nhiem-vu")}
          >
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-full">
                <span className="material-symbols-outlined" style={{ fontSize: "20px", fontVariationSettings: "'FILL' 1" }}>notifications_active</span>
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg leading-tight" style={{ fontFamily: "var(--font-lexend)" }}>
                  {nextTask.task_name}
                </span>
                <span className="text-sm opacity-90 font-medium">
                  {nextTask.material ? `${nextTask.quantity} ${nextTask.unit ?? ""} ${nextTask.material} · ` : ""}
                  {formatTaskDate(nextTask.target_date)}
                </span>
              </div>
            </div>
            <div className="bg-white text-[#855300] px-4 py-2 rounded-full font-bold shadow-md text-sm whitespace-nowrap">
              Xem
            </div>
          </section>
        )}

        {/* Recent Activity */}
        <section className="space-y-4 pb-4">
          <div className="flex justify-between items-center">
            <h2 className="font-bold text-xl" style={{ fontFamily: "var(--font-lexend)" }}>Hoạt động gần đây</h2>
            <Link href="/nhiem-vu" className="text-[#003fb1] font-bold text-sm">Nhắc nhở</Link>
          </div>

          <div className="bg-white rounded-[1rem] overflow-hidden border border-[#c3c5d7]/10 shadow-sm">
            {isLoading ? (
              <div className="p-8 text-center">
                <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
              </div>
            ) : (data?.recentActivities ?? []).length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "48px" }}>history</span>
                <p className="text-[#737686] text-sm">Chưa có hoạt động nào</p>
                <Link href="/nhap-lieu" className="inline-block mt-2 px-5 py-2.5 bg-[#003fb1] text-white font-bold rounded-2xl text-sm">
                  Bắt đầu nhập liệu
                </Link>
              </div>
            ) : (
              (data?.recentActivities ?? []).map((act, i) => {
                const meta = eventTypeLabel[act.event_type] ?? { label: act.event_type, icon: "info", color: "text-[#737686]" };
                const name = act.material || act.task_name || act.supplier || "Giao dịch";
                const isMoney = act.event_type === "expense" || act.event_type === "income" || act.event_type === "payment" || act.event_type === "deposit";
                const detail = isMoney 
                  ? `${fmt((act.quantity ?? 0) / 1_000_000)} Tr`
                  : [act.quantity, act.unit].filter(Boolean).join(" ");
                return (
                  <div
                    key={act.event_id}
                    className={`flex items-center justify-between px-4 py-3 bg-white ${i < (data?.recentActivities?.length ?? 0) - 1 ? "border-b border-[#e9edff]" : ""}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#e9edff] flex items-center justify-center shrink-0">
                        <span className={`material-symbols-outlined ${meta.color}`} style={{ fontSize: "20px" }}>{meta.icon}</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-base leading-tight truncate max-w-[160px]">{name}</span>
                        <span className="text-[12px] text-[#737686] font-medium">
                          {formatRelativeTime(act.timestamp)} · {meta.label}
                        </span>
                      </div>
                    </div>
                    {detail ? (
                      <div className="text-right shrink-0 ml-2">
                        <div className="font-bold text-sm text-[#141b2b]">{detail}</div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
