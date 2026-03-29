"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import { CategoryItem } from "@/types/schema";
import { getCategories, saveCategories, seedDefaultCategories } from "@/lib/services/settingsService";
import { useProject } from "@/lib/context/ProjectContext";

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export default function SettingsPage() {
  const router = useRouter();
  const { activeProjectId } = useProject();
  const [cats, setCats] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [newName, setNewName] = useState("");

  useEffect(() => {
    async function init() {
      setLoading(true);
      const data = await getCategories(activeProjectId);
      setCats(data);
      setLoading(false);
    }
    init();
  }, []);

  async function reload() {
    const data = await getCategories(activeProjectId);
    setCats(data);
  }

  async function handleSeedDefaults() {
    setSaving(true);
    await seedDefaultCategories(activeProjectId);
    await reload();
    setSaving(false);
  }

  async function handleAdd() {
    const name = newName.trim();
    if (!name) return;
    const updated = [...cats, { id: uid(), name }];
    setSaving(true);
    await saveCategories(activeProjectId, updated);
    setCats(updated);
    setNewName("");
    setSaving(false);
  }

  async function handleSaveEdit(id: string) {
    const name = editName.trim();
    if (!name) return;
    const updated = cats.map((c) => (c.id === id ? { ...c, name } : c));
    setSaving(true);
    await saveCategories(activeProjectId, updated);
    setCats(updated);
    setEditId(null);
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const updated = cats.filter((c) => c.id !== id);
    setSaving(true);
    await saveCategories(activeProjectId, updated);
    setCats(updated);
    setSaving(false);
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] pb-32">
      {/* Header */}
      <header className="fixed top-0 w-full z-40 bg-white/80 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <button onClick={() => router.back()} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all">
          <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
        </button>
        <h1 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Cài đặt dự án</h1>
      </header>

      <main className="pt-[80px] px-4 max-w-2xl mx-auto space-y-4">

        {/* Link to Vật liệu page */}
        <Link
          href="/vat-lieu"
          className="flex items-center justify-between bg-white rounded-2xl px-4 py-4 shadow-sm border border-[#c3c5d7]/20 active:scale-95 transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#e9edff] rounded-full flex items-center justify-center">
              <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "20px" }}>inventory_2</span>
            </div>
            <div>
              <p className="font-bold text-[#141b2b]">Danh mục vật liệu</p>
              <p className="text-xs text-[#737686]">Quản lý tên, đơn vị, giá, nhà cung cấp</p>
            </div>
          </div>
          <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "20px" }}>chevron_right</span>
        </Link>

        {/* Hạng mục section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Hạng mục thi công</h2>
            {cats.length === 0 && !loading && (
              <button
                onClick={handleSeedDefaults}
                disabled={saving}
                className="text-xs text-[#1a56db] font-bold active:scale-95 transition-all disabled:opacity-50"
              >
                Dùng mặc định
              </button>
            )}
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
            </div>
          ) : (
            <>
              {cats.length === 0 && (
                <div className="bg-[#e9edff] rounded-2xl p-5 text-center space-y-3">
                  <p className="text-[#434654] text-sm">Chưa có hạng mục nào</p>
                  <button
                    onClick={handleSeedDefaults}
                    disabled={saving}
                    className="px-5 py-2 bg-[#1a56db] text-white text-sm font-bold rounded-2xl active:scale-95 transition-all disabled:opacity-50"
                  >
                    Dùng danh sách mặc định
                  </button>
                </div>
              )}

              {cats.length > 0 && (
                <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-[#c3c5d7]/20">
                  {cats.map((cat, i) => (
                    <div key={cat.id} className={`flex items-center gap-3 px-4 py-3 ${i < cats.length - 1 ? "border-b border-[#f1f3ff]" : ""}`}>
                      <div className="w-8 h-8 bg-[#e9edff] rounded-full flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "16px" }}>label</span>
                      </div>
                      {editId === cat.id ? (
                        <input
                          autoFocus
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") handleSaveEdit(cat.id); if (e.key === "Escape") setEditId(null); }}
                          className="flex-1 px-3 py-1.5 bg-[#f1f3ff] rounded-xl text-sm font-bold border-none focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                        />
                      ) : (
                        <span className="flex-1 font-bold text-[#141b2b]">{cat.name}</span>
                      )}

                      {editId === cat.id ? (
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => handleSaveEdit(cat.id)} className="w-8 h-8 bg-[#1a56db] text-white rounded-full flex items-center justify-center active:scale-90">
                            <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>check</span>
                          </button>
                          <button onClick={() => setEditId(null)} className="w-8 h-8 bg-[#f1f3ff] rounded-full flex items-center justify-center active:scale-90">
                            <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "18px" }}>close</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => { setEditId(cat.id); setEditName(cat.name); }} className="w-8 h-8 bg-[#f1f3ff] rounded-full flex items-center justify-center active:scale-90">
                            <span className="material-symbols-outlined text-[#434654]" style={{ fontSize: "18px" }}>edit</span>
                          </button>
                          <button onClick={() => handleDelete(cat.id)} className="w-8 h-8 bg-[#fff0ee] rounded-full flex items-center justify-center active:scale-90">
                            <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "18px" }}>delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Add new */}
              <div className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
                  placeholder="Tên hạng mục mới..."
                  className="flex-1 h-12 px-4 bg-white border border-[#c3c5d7]/30 rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1] shadow-sm"
                />
                <button
                  onClick={handleAdd}
                  disabled={!newName.trim() || saving}
                  className="w-12 h-12 bg-[#1a56db] text-white rounded-2xl flex items-center justify-center active:scale-90 transition-all disabled:opacity-40 shadow-md"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "24px" }}>add</span>
                </button>
              </div>
            </>
          )}
        </div>
      </main>

      <BottomNav />
    </div>
  );
}
