"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import { TaskItem } from "@/types/schema";
import { useProject } from "@/lib/context/ProjectContext";

type Filter = "upcoming" | "all" | "done";

function formatDate(iso: string): string {
  if (!iso) return "Chưa có ngày";
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((d.getTime() - today.setHours(0, 0, 0, 0)) / 86_400_000);
  const dayNames = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const weekday = dayNames[d.getDay()];
  const dateStr = d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });

  if (diff === 0) return `Hôm nay · ${dateStr}`;
  if (diff === 1) return `Ngày mai · ${dateStr}`;
  if (diff < 0) return `Đã qua · ${dateStr}`;
  if (diff <= 7) return `${weekday} · ${dateStr} (còn ${diff} ngày)`;
  return `${weekday} · ${dateStr}`;
}

function isOverdue(iso: string): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

export default function NhiemVuPage() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [inventoryStatus, setInventoryStatus] = useState<Record<string, { sufficient: boolean; currentQty: number }>>({});
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const router = useRouter();
  const { activeProjectId } = useProject();

  async function fetchTasks() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { getAllTasks, checkInventoryForTask } = await import("@/lib/services/taskService");
      const all = await getAllTasks(activeProjectId);
      setTasks(all);

      // Kiểm tra tồn kho cho từng task có vật tư
      const statuses: Record<string, { sufficient: boolean; currentQty: number }> = {};
      await Promise.all(
        all
          .filter((t) => t.material && t.quantity)
          .map(async (t) => {
            const result = await checkInventoryForTask(activeProjectId, t);
            statuses[t.taskId] = result;
          })
      );
      setInventoryStatus(statuses);
    } catch (err) {
      console.error(err);
      setErrorMsg("Không tải được danh sách nhắc nhở.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleMarkDone(taskId: string) {
    try {
      const { markTaskDone } = await import("@/lib/services/taskService");
      await markTaskDone(activeProjectId, taskId);
      setTasks((prev) =>
        prev.map((t) => (t.taskId === taskId ? { ...t, status: "done" } : t))
      );
    } catch (err) {
      console.error(err);
      alert("Có lỗi xảy ra. Vui lòng thử lại.");
    }
  }

  useEffect(() => { fetchTasks(); }, []);

  const filteredTasks = tasks.filter((t) => {
    if (filter === "upcoming") return t.status === "pending";
    if (filter === "done") return t.status === "done";
    return true; // all
  });

  const filterTabs: { key: Filter; label: string; icon: string }[] = [
    { key: "upcoming", label: "Sắp tới", icon: "schedule" },
    { key: "all", label: "Tất cả", icon: "list" },
    { key: "done", label: "Xong", icon: "task_alt" },
  ];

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
        <h1 className="font-bold text-xl text-[#141b2b] flex-1" style={{ fontFamily: "var(--font-lexend)" }}>
          Nhắc nhở & Kế hoạch
        </h1>
        <button
          onClick={() => router.push("/nhap-lieu")}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[#003fb1] hover:bg-[#1a56db] active:scale-95 transition-all"
          title="Thêm nhắc nhở mới"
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
                filter === tab.key
                  ? "bg-[#003fb1] text-white shadow-md"
                  : "text-[#737686] hover:bg-[#f1f3ff]"
              }`}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Task List */}
        {isLoading ? (
          <div className="bg-white rounded-[1.5rem] p-8 text-center space-y-3 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "36px" }}>autorenew</span>
            <p className="text-[#737686]">Đang tải...</p>
          </div>
        ) : errorMsg ? (
          <div className="bg-white rounded-[1.5rem] p-8 text-center space-y-3 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "48px" }}>error</span>
            <p className="text-[#ba1a1a] font-bold">{errorMsg}</p>
            <button onClick={fetchTasks} className="text-sm font-bold text-[#003fb1] underline">Thử lại</button>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="bg-white rounded-[1.5rem] p-12 text-center space-y-3 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>
              {filter === "done" ? "task_alt" : "calendar_today"}
            </span>
            <p className="text-[#737686] text-base font-medium">
              {filter === "done" ? "Chưa có nhắc nhở nào hoàn thành" : "Chưa có nhắc nhở nào"}
            </p>
            {filter === "upcoming" && (
              <button
                onClick={() => router.push("/nhap-lieu")}
                className="mt-2 px-6 py-3 bg-[#003fb1] text-white font-bold rounded-2xl text-sm active:scale-95 transition-all"
              >
                + Tạo nhắc nhở
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const inv = inventoryStatus[task.taskId];
              const overdue = isOverdue(task.target_date) && task.status === "pending";

              return (
                <div
                  key={task.taskId}
                  className={`bg-white rounded-[1.5rem] p-4 shadow-sm border transition-all ${
                    task.status === "done"
                      ? "border-[#16a34a]/20 opacity-70"
                      : overdue
                      ? "border-[#ba1a1a]/30"
                      : "border-[#c3c5d7]/20"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Status icon */}
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        task.status === "done"
                          ? "bg-[#dcfce7]"
                          : overdue
                          ? "bg-[#fff3f3]"
                          : "bg-[#e9edff]"
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined ${
                          task.status === "done"
                            ? "text-[#16a34a]"
                            : overdue
                            ? "text-[#ba1a1a]"
                            : "text-[#003fb1]"
                        }`}
                        style={{ fontSize: "24px" }}
                      >
                        {task.status === "done" ? "task_alt" : overdue ? "warning" : "notifications"}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className={`font-bold text-base leading-tight ${task.status === "done" ? "line-through text-[#737686]" : "text-[#141b2b]"}`}>
                        {task.task_name}
                      </p>

                      {/* Date */}
                      <p className={`text-sm mt-1 font-medium ${overdue ? "text-[#ba1a1a]" : "text-[#737686]"}`}>
                        <span className="material-symbols-outlined align-[-3px]" style={{ fontSize: "14px" }}>calendar_month</span>
                        {" "}{formatDate(task.target_date)}
                      </p>

                      {/* Material info */}
                      {task.material && task.quantity && (
                        <div className="mt-2 flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 bg-[#f1f3ff] px-3 py-1 rounded-full text-xs font-bold text-[#003fb1]">
                            <span className="material-symbols-outlined" style={{ fontSize: "13px" }}>inventory_2</span>
                            {task.quantity} {task.unit ?? ""} {task.material}
                          </span>

                          {inv && (
                            <span
                              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
                                inv.sufficient
                                  ? "bg-[#dcfce7] text-[#16a34a]"
                                  : "bg-[#fff3f3] text-[#ba1a1a]"
                              }`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: "13px" }}>
                                {inv.sufficient ? "check_circle" : "error"}
                              </span>
                              {inv.sufficient
                                ? `Đủ hàng (${inv.currentQty} ${task.unit ?? ""})`
                                : `Thiếu ${(task.quantity! - inv.currentQty).toFixed(1)} ${task.unit ?? ""}`}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Category */}
                      {task.category && (
                        <p className="mt-1 text-xs text-[#737686]">
                          Hạng mục: <span className="font-bold text-[#434654]">{task.category}</span>
                        </p>
                      )}

                      {/* Notes */}
                      {task.notes && (
                        <p className="mt-1 text-xs text-[#737686] italic">{task.notes}</p>
                      )}
                    </div>
                  </div>

                  {/* Action button */}
                  {task.status === "pending" && (
                    <button
                      onClick={() => handleMarkDone(task.taskId)}
                      className="mt-3 w-full py-3 bg-[#f1f3ff] text-[#003fb1] font-bold rounded-2xl text-sm flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-[#e9edff]"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>check_circle</span>
                      Đánh dấu hoàn thành
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
