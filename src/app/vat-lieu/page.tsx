"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import MoneyInput from "@/components/MoneyInput";
import { CategoryItem, MaterialMaster } from "@/types/schema";
import {
  getCategories, getMaterials, saveMaterial, deleteMaterial,
} from "@/lib/services/settingsService";
import { useProject } from "@/lib/context/ProjectContext";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function fmtPrice(n: number) {
  if (!n) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} tr`;
  return `${n.toLocaleString("vi-VN")} đ`;
}

const UNITS = ["bao", "tấn", "kg", "thùng", "m2", "m3", "khối", "viên", "thanh", "cây", "bộ", "lít", "cuộn"];

function emptyForm(): Omit<MaterialMaster, "materialId" | "updatedAt"> {
  return { name: "", aliases: [], unit: "bao", unitPrice: 0, supplierName: "", supplierId: "", category: null };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function VatLieuPage() {
  const router = useRouter();
  const { activeProjectId } = useProject();
  const [materials, setMaterials] = useState<MaterialMaster[]>([]);
  const [cats, setCats] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [aliasInput, setAliasInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function init() {
      setLoading(true);
      const [mats, categories] = await Promise.all([getMaterials(activeProjectId), getCategories(activeProjectId)]);
      setMaterials(mats);
      setCats(categories);
      setLoading(false);
    }
    init();
  }, []);

  async function reload() {
    const [mats, categories] = await Promise.all([getMaterials(activeProjectId), getCategories(activeProjectId)]);
    setMaterials(mats);
    setCats(categories);
  }

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm());
    setAliasInput("");
    setDrawerOpen(true);
  }

  function openEdit(m: MaterialMaster) {
    setEditingId(m.materialId);
    setForm({
      name: m.name, aliases: m.aliases, unit: m.unit,
      unitPrice: m.unitPrice, supplierName: m.supplierName,
      supplierId: m.supplierId, category: m.category,
    });
    setAliasInput(m.aliases.join(", "));
    setDrawerOpen(true);
  }

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    const aliases = aliasInput.split(",").map((s) => s.trim()).filter(Boolean);
    const id = editingId ?? uid();
    const mat: MaterialMaster = {
      ...form,
      name: form.name.trim(),
      supplierName: form.supplierName.trim(),
      supplierId: form.supplierId || form.supplierName.toLowerCase().replace(/\s+/g, "_"),
      aliases,
      materialId: id,
      updatedAt: new Date().toISOString(),
    };
    await saveMaterial(activeProjectId, mat);
    await reload();
    setSaving(false);
    setDrawerOpen(false);
  }

  async function handleDelete(id: string) {
    await deleteMaterial(activeProjectId, id);
    setMaterials((prev) => prev.filter((m) => m.materialId !== id));
  }

  const filtered = materials.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    m.supplierName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#f9f9ff] pb-32">
      {/* Header */}
      <header className="fixed top-0 w-full z-40 bg-white/80 backdrop-blur-xl shadow-sm flex items-center justify-between h-[64px] px-4">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all">
            <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
          </button>
          <h1 className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>Danh mục vật liệu</h1>
        </div>
        <button
          onClick={openAdd}
          className="w-10 h-10 bg-[#1a56db] text-white rounded-full flex items-center justify-center shadow-md active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>add</span>
        </button>
      </header>

      <main className="pt-[80px] px-4 max-w-2xl mx-auto space-y-4">
        {/* Search */}
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-[#737686]" style={{ fontSize: "20px" }}>search</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm vật liệu, nhà cung cấp..."
            className="w-full h-12 pl-12 pr-4 bg-white border border-[#c3c5d7]/20 rounded-2xl text-sm focus:ring-2 focus:ring-[#003fb1] focus:outline-none shadow-sm"
          />
        </div>

        {/* Summary */}
        {!loading && materials.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#c3c5d7]/20 flex items-center gap-3">
              <div className="w-10 h-10 bg-[#dbe1ff] rounded-full flex items-center justify-center">
                <span className="material-symbols-outlined text-[#003fb1]" style={{ fontSize: "20px" }}>category</span>
              </div>
              <div>
                <p className="text-xs text-[#737686] font-medium">Loại vật liệu</p>
                <p className="font-bold text-2xl text-[#003fb1]" style={{ fontFamily: "var(--font-lexend)" }}>{materials.length}</p>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#c3c5d7]/20 flex items-center gap-3">
              <div className="w-10 h-10 bg-[#dbe1ff] rounded-full flex items-center justify-center">
                <span className="material-symbols-outlined text-[#003fb1]" style={{ fontSize: "20px" }}>store</span>
              </div>
              <div>
                <p className="text-xs text-[#737686] font-medium">Nhà cung cấp</p>
                <p className="font-bold text-2xl text-[#003fb1]" style={{ fontFamily: "var(--font-lexend)" }}>
                  {new Set(materials.map((m) => m.supplierId).filter(Boolean)).size}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-16">
            <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center space-y-3 shadow-sm border border-[#c3c5d7]/20">
            <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "56px" }}>inventory_2</span>
            <p className="text-[#737686] text-sm font-medium">
              {search ? "Không tìm thấy vật liệu nào" : "Chưa có vật liệu trong danh mục"}
            </p>
            {!search && (
              <button onClick={openAdd} className="px-6 py-2.5 bg-[#1a56db] text-white font-bold rounded-2xl text-sm active:scale-95 transition-all">
                Thêm vật liệu đầu tiên
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-[#c3c5d7]/20">
            {filtered.map((m, i) => (
              <div key={m.materialId} className={`flex items-center gap-3 px-4 py-3.5 ${i < filtered.length - 1 ? "border-b border-[#f1f3ff]" : ""}`}>
                <div className="w-10 h-10 bg-[#e9edff] rounded-full flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[#1a56db]" style={{ fontSize: "20px" }}>category</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[#141b2b]">{m.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-[#737686]">{m.unit}</span>
                    <span className="text-xs text-[#003fb1] font-bold">{fmtPrice(m.unitPrice)}</span>
                    {m.supplierName && (
                      <span className="text-xs bg-[#e9edff] text-[#434654] px-2 py-0.5 rounded-full font-medium truncate max-w-[120px]">{m.supplierName}</span>
                    )}
                  </div>
                  {m.category && (
                    <span className="text-[10px] text-[#737686] font-medium">{m.category}</span>
                  )}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button onClick={() => openEdit(m)} className="w-8 h-8 bg-[#f1f3ff] rounded-full flex items-center justify-center active:scale-90">
                    <span className="material-symbols-outlined text-[#434654]" style={{ fontSize: "18px" }}>edit</span>
                  </button>
                  <button onClick={() => handleDelete(m.materialId)} className="w-8 h-8 bg-[#fff0ee] rounded-full flex items-center justify-center active:scale-90">
                    <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "18px" }}>delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Add / Edit Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => !saving && setDrawerOpen(false)} />
          <div className="relative w-full bg-white rounded-t-3xl shadow-2xl flex flex-col" style={{ maxHeight: "calc(100vh - 96px)", marginBottom: "88px" }}>
            {/* Drag handle */}
            <div className="pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 bg-[#c3c5d7] rounded-full" />
            </div>

            {/* Scrollable content */}
            <div className="overflow-y-auto px-5 pb-6 space-y-4" style={{ flex: 1 }}>
              <h2 className="font-bold text-xl text-[#141b2b] pt-1" style={{ fontFamily: "var(--font-lexend)" }}>
                {editingId ? "Sửa vật liệu" : "Thêm vật liệu"}
              </h2>

              {/* Name */}
              <div>
                <label className="text-xs text-[#737686] font-bold uppercase">Tên vật liệu <span className="text-[#ba1a1a]">*</span></label>
                <input
                  autoFocus
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="VD: Xi măng Hà Tiên"
                  className="w-full mt-1 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                />
              </div>

              {/* Aliases */}
              <div>
                <label className="text-xs text-[#737686] font-bold uppercase">Tên khác (cách nhau bằng dấu phẩy)</label>
                <input
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  placeholder="xi mang, ximang, xi măng"
                  className="w-full mt-1 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                />
              </div>

              {/* Unit + Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-[#737686] font-bold uppercase">Đơn vị <span className="text-[#ba1a1a]">*</span></label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full mt-1 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1] appearance-none"
                  >
                    {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-[#737686] font-bold uppercase">Đơn giá / {form.unit}</label>
                  <MoneyInput
                    value={form.unitPrice}
                    onChange={(n) => setForm({ ...form, unitPrice: n })}
                    placeholder="95,000"
                    suffix={`/ ${form.unit}`}
                    className="w-full mt-1 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1] pr-16"
                  />
                </div>
              </div>

              {/* Supplier */}
              <div>
                <label className="text-xs text-[#737686] font-bold uppercase">Nhà cung cấp</label>
                <input
                  value={form.supplierName}
                  onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                  placeholder="VD: Cty VLXD An Phúc"
                  className="w-full mt-1 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                />
              </div>

              {/* Category */}
              <div>
                <label className="text-xs text-[#737686] font-bold uppercase">Hạng mục thường dùng</label>
                <select
                  value={form.category ?? ""}
                  onChange={(e) => setForm({ ...form, category: e.target.value || null })}
                  className="w-full mt-1 px-4 py-3 bg-[#f1f3ff] rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#003fb1] appearance-none"
                >
                  <option value="">— Không chọn —</option>
                  {cats.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
            </div>

            {/* Sticky action buttons */}
            <div className="shrink-0 px-5 py-4 border-t border-[#f1f3ff] flex gap-3 bg-white">
              <button
                onClick={() => setDrawerOpen(false)}
                disabled={saving}
                className="flex-1 h-12 bg-[#f1f3ff] text-[#434654] font-bold rounded-2xl active:scale-95 transition-all disabled:opacity-50"
              >
                Huỷ
              </button>
              <button
                onClick={handleSave}
                disabled={!form.name.trim() || saving}
                className="flex-1 h-12 bg-[#1a56db] text-white font-bold rounded-2xl active:scale-95 transition-all disabled:opacity-50 shadow-md"
              >
                {saving ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
