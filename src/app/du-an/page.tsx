"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import type { Project } from "@/types/project";

const PROJECT_COLORS = [
  "#1a56db", "#7c3aed", "#16a34a", "#f59e0b", "#ba1a1a",
  "#0891b2", "#be185d", "#65a30d",
];

export default function DuAnPage() {
  const router = useRouter();
  const { projects, activeProjectId, switchProject, refreshProjects } = useProject();

  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newColor, setNewColor] = useState(PROJECT_COLORS[0]);
  const [isSaving, setIsSaving] = useState(false);

  async function handleCreate() {
    if (!newName.trim()) return;
    setIsSaving(true);
    try {
      const { createProject } = await import("@/lib/services/projectService");
      const project = await createProject(newName.trim(), newAddress.trim() || undefined, newColor);
      await refreshProjects();
      switchProject(project.projectId);
      setShowForm(false);
      setNewName("");
      setNewAddress("");
      setNewColor(PROJECT_COLORS[0]);
      router.push("/");
    } catch (err) {
      console.error(err);
      alert("Có lỗi khi tạo dự án. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  }

  function handleSelect(project: Project) {
    switchProject(project.projectId);
    router.push("/");
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-8">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <button
          onClick={() => router.back()}
          className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
        </button>
        <h1 className="font-bold text-xl text-[#141b2b] flex-1" style={{ fontFamily: "var(--font-lexend)" }}>
          Dự án
        </h1>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 bg-[#1a56db] text-white px-4 py-2 rounded-full text-sm font-bold active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>add</span>
          Thêm
        </button>
      </header>

      <main className="px-4 mt-4 space-y-3 max-w-lg mx-auto w-full">
        {/* Project list */}
        {projects.map((p) => {
          const isActive = p.projectId === activeProjectId;
          return (
            <button
              key={p.projectId}
              onClick={() => handleSelect(p)}
              className="w-full bg-white rounded-2xl p-4 shadow-sm border border-[#e9edff] flex items-center gap-4 active:scale-[0.98] transition-all text-left"
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: p.color + "22" }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: "24px", color: p.color }}>
                  home_work
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-[#141b2b] truncate" style={{ fontFamily: "var(--font-lexend)" }}>
                  {p.name}
                </p>
                {p.address && (
                  <p className="text-xs text-[#737686] truncate mt-0.5">{p.address}</p>
                )}
              </div>
              {isActive && (
                <div className="shrink-0 flex items-center gap-1.5 bg-[#e9edff] px-3 py-1.5 rounded-full">
                  <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "16px", fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                  <span className="text-xs font-bold text-[#1a56db]">Đang chọn</span>
                </div>
              )}
            </button>
          );
        })}

        {projects.length === 0 && (
          <div className="py-16 text-center space-y-2">
            <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "48px" }}>domain</span>
            <p className="text-[#737686] text-sm">Chưa có dự án nào</p>
          </div>
        )}
      </main>

      {/* New project form sheet */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowForm(false)} />
          <div className="relative bg-white rounded-t-[2rem] p-6 space-y-5 shadow-2xl">
            <div className="w-10 h-1 bg-[#c3c5d7] rounded-full mx-auto -mt-1" />
            <h2 className="font-bold text-lg text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
              Tạo dự án mới
            </h2>

            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-[#434654]">Tên dự án *</label>
              <input
                className="w-full border border-[#c3c5d7] rounded-xl px-4 py-3 text-base focus:outline-none focus:border-[#1a56db] focus:ring-2 focus:ring-[#1a56db]/20"
                placeholder="Vd: Nhà Quận 9, Biệt thự Bình Dương..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
              />
            </div>

            {/* Address */}
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-[#434654]">Địa chỉ (tuỳ chọn)</label>
              <input
                className="w-full border border-[#c3c5d7] rounded-xl px-4 py-3 text-base focus:outline-none focus:border-[#1a56db] focus:ring-2 focus:ring-[#1a56db]/20"
                placeholder="Vd: 123 Nguyễn Văn A, Quận 9..."
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
              />
            </div>

            {/* Color picker */}
            <div className="space-y-1.5">
              <label className="text-sm font-bold text-[#434654]">Màu đại diện</label>
              <div className="flex gap-2 flex-wrap">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setNewColor(c)}
                    className="w-9 h-9 rounded-full border-4 transition-all active:scale-90"
                    style={{
                      backgroundColor: c,
                      borderColor: newColor === c ? c : "transparent",
                      outline: newColor === c ? `3px solid ${c}40` : "none",
                    }}
                  />
                ))}
              </div>
            </div>

            <button
              onClick={handleCreate}
              disabled={!newName.trim() || isSaving}
              className="w-full bg-[#1a56db] text-white font-bold py-3.5 rounded-2xl text-base active:scale-95 transition-all disabled:opacity-50"
            >
              {isSaving ? "Đang tạo..." : "Tạo dự án"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
