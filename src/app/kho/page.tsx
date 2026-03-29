"use client";

import { useEffect, useState } from "react";
import BottomNav from "@/components/BottomNav";
import { materialApi, transactionApi, taskApi } from "@/lib/api";
import { Material, Transaction, ConstructionTask } from "@/types";

type Tab = "ton-kho" | "lich-su";

export default function KhoPage() {
  const [items, setItems] = useState<Material[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("ton-kho");

  // Xuất kho drawer
  const [showXuatKho, setShowXuatKho] = useState(false);
  const [xuatItem, setXuatItem] = useState<Material | null>(null);
  const [xuatQty, setXuatQty] = useState("");
  const [xuatCategory, setXuatCategory] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Lấy danh sách nhiệm vụ đang pending để đổ vào Hạng mục xuất kho
  const [pendingTasks, setPendingTasks] = useState<ConstructionTask[]>([]);

  async function fetchData() {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const materials = await materialApi.getAll();
      setItems(materials);

      // Extract unique categories from materials
      const cats = Array.from(new Set(materials.map(m => m.category).filter(Boolean)));
      setCategories(cats);

      const tasks = await taskApi.getPendingTasks();
      setPendingTasks(tasks);
    } catch (err) {
      console.error("Failed to fetch data:", err);
      // Có thể là do chưa thiết lập index hoặc rule firebase
      setErrorMsg("Không lấy được dữ liệu từ Firebase. Vui lòng kiểm tra kết nối.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { fetchData(); }, []);

  const filteredItems = items.filter((item) =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  function openXuatKho(item: Material) {
    setXuatItem(item);
    setXuatQty("");
    setXuatCategory(pendingTasks[0]?.title ?? "");
    setShowXuatKho(true);
  }

  async function handleXuatKho() {
    if (!xuatItem || !xuatQty || isNaN(Number(xuatQty))) return;
    const qty = Number(xuatQty);
    if (qty <= 0) return;
    if (qty > xuatItem.currentInventory) {
      alert(`Kho chỉ còn ${xuatItem.currentInventory} ${xuatItem.unit}. Không thể xuất quá số lượng này.`);
      return;
    }
    if (!xuatCategory.trim()) {
      alert("Vui lòng chọn hạng mục (VD: Đổ móng).");
      return;
    }

    setIsSaving(true);
    try {
      // 1. Ghi Transaction Xuất kho mới
      // Status 'pending_review' để báo rằng đây là AI log hoặc user chủ động submit (nếu Human in the loop)
      // Nhưng ở đây là action trực tiếp nên ta có thể để 'confirmed' luôn (người thật thao tác).
      await transactionApi.create({
        type: "export",
        materialId: xuatItem.id,
        quantity: qty,
        usageTarget: xuatCategory.trim(),
        transactionDate: new Date().toISOString(),
        status: "confirmed",
        notes: `Xuất kho thủ công bằng nút`
      });

      // 2. Trừ tồn kho trong DB gốc Material
      const newInventory = xuatItem.currentInventory - qty;
      const newTotalUsed = xuatItem.totalUsed + qty;
      await materialApi.update(xuatItem.id, {
        currentInventory: newInventory,
        totalUsed: newTotalUsed
      });

      setShowXuatKho(false);
      setXuatItem(null);
      // Cập nhật lại list UI
      await fetchData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi không xác định";
      alert(msg);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <h1
          className="font-bold text-xl text-[#141b2b] flex-1"
          style={{ fontFamily: "var(--font-lexend)" }}
        >
          Kho vật tư
        </h1>
        <button
          onClick={() => { setXuatItem(items[0] ?? null); setXuatQty(""); setXuatCategory(pendingTasks[0]?.title ?? ""); setShowXuatKho(true); }}
          className="flex items-center gap-1.5 px-4 h-9 bg-[#ba1a1a] text-white text-xs font-bold rounded-full active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>output</span>
          Xuất kho
        </button>
      </header>

      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-3">
        {/* Tab switcher */}
        <div className="bg-white rounded-[1.25rem] p-1.5 shadow-sm border border-[#c3c5d7]/20 flex gap-1">
          <button
            onClick={() => setActiveTab("ton-kho")}
            className={`flex-1 h-9 rounded-xl text-sm font-bold transition-all ${
              activeTab === "ton-kho" ? "bg-[#1a56db] text-white shadow-md" : "text-[#737686]"
            }`}
          >
            Tồn kho
          </button>
          <button
            onClick={() => setActiveTab("lich-su")}
            className={`flex-1 h-9 rounded-xl text-sm font-bold transition-all ${
              activeTab === "lich-su" ? "bg-[#1a56db] text-white shadow-md" : "text-[#737686]"
            }`}
          >
            Lịch sử
          </button>
        </div>

        {activeTab === "ton-kho" && (
          <>
            {/* Search Bar */}
            <div className="flex items-center gap-2 bg-white rounded-2xl px-4 h-12 shadow-sm border border-[#c3c5d7]/20">
              <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "20px" }}>search</span>
              <input
                type="text"
                placeholder="Tìm vật tư..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex-1 bg-transparent text-sm text-[#141b2b] placeholder:text-[#c3c5d7] focus:outline-none"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm("")}>
                  <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "18px" }}>close</span>
                </button>
              )}
            </div>

            {/* Inventory List */}
            <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
              {isLoading ? (
                <div className="p-10 text-center">
                  <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
                </div>
              ) : errorMsg ? (
                <div className="p-8 text-center space-y-3">
                  <span className="material-symbols-outlined text-[#ba1a1a]" style={{ fontSize: "48px" }}>database_off</span>
                  <p className="font-bold text-[#ba1a1a]">{errorMsg}</p>
                  <button onClick={fetchData} className="text-sm font-bold text-[#003fb1] underline">Thử lại</button>
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>inventory_2</span>
                  <p className="text-[#737686] text-base">
                    {searchTerm ? "Không tìm thấy vật tư" : "Kho chưa có vật tư nào"}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#f1f3ff]">
                  {filteredItems.map((item) => {
                    const isLowStock = item.currentInventory <= item.minStockAlert;
                    return (
                      <button
                        key={item.id}
                        onClick={() => openXuatKho(item)}
                        className="w-full text-left p-4 flex items-center gap-4 hover:bg-[#f9f9ff] active:bg-[#f1f3ff] transition-colors"
                      >
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                          isLowStock ? "bg-[#fff3f3]" : "bg-[#e9edff]"
                        }`}>
                          <span
                            className={`material-symbols-outlined ${isLowStock ? "text-[#ba1a1a]" : "text-[#003fb1]"}`}
                            style={{ fontSize: "24px" }}
                          >
                            category
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-[#141b2b] text-base leading-tight truncate">{item.name}</p>
                          <p className="text-xs text-[#737686] mt-0.5">
                            {item.category ? `Danh mục: ${item.category}` : "Chưa phân loại"}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`font-bold text-xl ${isLowStock ? "text-[#ba1a1a]" : item.currentInventory <= 0 ? "text-[#737686]" : "text-[#003fb1]"}`}
                            style={{ fontFamily: "var(--font-lexend)" }}
                          >
                            {item.currentInventory.toLocaleString("vi-VN")}
                          </p>
                          <p className="text-[10px] font-bold uppercase text-[#737686]">{item.unit}</p>
                          {isLowStock && (
                            <p className="text-[9px] font-black text-[#ba1a1a] uppercase mt-0.5">Sắp hết</p>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "lich-su" && (
          <MovementHistory materialsMap={new Map(items.map(m => [m.id, m]))} />
        )}
      </main>

      {/* ── Xuất kho Drawer ───────────────────────────────────────────────────── */}
      {showXuatKho && (
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => !isSaving && setShowXuatKho(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="relative w-full bg-white rounded-t-[2rem] p-6 space-y-5 max-w-2xl mx-auto"
            style={{ marginBottom: "88px" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Handle */}
            <div className="w-12 h-1 bg-[#c3c5d7] rounded-full mx-auto" />

            {/* Title */}
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-xl text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
                  Xuất kho
                </p>
                <p className="text-sm text-[#737686] mt-0.5">Ghi nhận vật tư đưa vào thi công</p>
              </div>
              <button
                onClick={() => setShowXuatKho(false)}
                className="w-9 h-9 bg-[#f1f3ff] rounded-full flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[#434654]" style={{ fontSize: "18px" }}>close</span>
              </button>
            </div>

            {/* Material selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#737686] uppercase">Vật tư</label>
              <div className="relative">
                <select
                  value={xuatItem?.id ?? ""}
                  onChange={(e) => {
                    const found = items.find((i) => i.id === e.target.value) ?? null;
                    setXuatItem(found);
                    setXuatQty("");
                  }}
                  className="w-full h-12 px-4 pr-10 bg-[#f1f3ff] rounded-2xl text-sm font-bold text-[#141b2b] appearance-none focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                >
                  <option value="">-- Chọn vật tư --</option>
                  {items.filter((i) => i.currentInventory > 0).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.currentInventory.toLocaleString("vi-VN")} {i.unit})
                    </option>
                  ))}
                </select>
                <span className="material-symbols-outlined text-[#737686] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ fontSize: "20px" }}>expand_more</span>
              </div>
            </div>

            {/* Quantity */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#737686] uppercase">
                Số lượng {xuatItem ? `(tối đa ${xuatItem.currentInventory} ${xuatItem.unit})` : ""}
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  value={xuatQty}
                  onChange={(e) => setXuatQty(e.target.value)}
                  placeholder="0"
                  max={xuatItem?.currentInventory}
                  className="flex-1 h-14 px-4 bg-[#f1f3ff] rounded-2xl text-xl font-bold text-[#141b2b] border-none focus:outline-none focus:ring-2 focus:ring-[#ba1a1a]"
                />
                {xuatItem && (
                  <span className="text-sm font-bold text-[#737686]">{xuatItem.unit}</span>
                )}
              </div>
            </div>

            {/* Hạng mục (Usage Target) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#737686] uppercase">Hạng mục công trình</label>
              {pendingTasks.length > 0 ? (
                <div className="relative">
                  <select
                    value={xuatCategory}
                    onChange={(e) => setXuatCategory(e.target.value)}
                    className="w-full h-12 px-4 pr-10 bg-[#f1f3ff] rounded-2xl text-sm font-bold text-[#141b2b] appearance-none focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                  >
                    <option value="">-- Chọn nhiệm vụ thi công --</option>
                    {pendingTasks.map((t) => (
                      <option key={t.id} value={t.title}>{t.title}</option>
                    ))}
                    <option value="khac">Nhập Hạng mục khác...</option>
                  </select>
                  <span className="material-symbols-outlined text-[#737686] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ fontSize: "20px" }}>expand_more</span>
                </div>
              ) : null}
              
              {(pendingTasks.length === 0 || xuatCategory === "khac") && (
                <input
                  type="text"
                  value={xuatCategory === "khac" ? "" : xuatCategory}
                  onChange={(e) => setXuatCategory(e.target.value)}
                  placeholder="VD: Móng, Cột & Dầm, Sàn tầng 1..."
                  className="w-full h-12 px-4 bg-[#f1f3ff] rounded-2xl text-sm font-bold text-[#141b2b] mt-2 focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                />
              )}
            </div>

            {/* Confirm button */}
            <button
              onClick={handleXuatKho}
              disabled={!xuatItem || !xuatQty || !xuatCategory || isSaving}
              className="w-full h-14 bg-[#ba1a1a] text-white font-bold rounded-2xl text-base flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <span className="material-symbols-outlined animate-spin" style={{ fontSize: "22px" }}>autorenew</span>
                  Đang lưu...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>output</span>
                  Xác nhận xuất kho
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}

// ─── Lịch sử nhập/xuất ──────────────────────────────────────────

function MovementHistory({ materialsMap }: { materialsMap: Map<string, Material> }) {
  const [movements, setMovements] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    transactionApi.getAll()
      .then(setMovements)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-[1.5rem] p-10 text-center shadow-sm border border-[#c3c5d7]/20">
        <span className="material-symbols-outlined animate-spin text-[#003fb1]" style={{ fontSize: "32px" }}>autorenew</span>
      </div>
    );
  }

  if (movements.length === 0) {
    return (
      <div className="bg-white rounded-[1.5rem] p-12 text-center space-y-2 shadow-sm border border-[#c3c5d7]/20">
        <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>history</span>
        <p className="text-[#737686]">Chưa có lịch sử xuất nhập kho</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-[1.5rem] shadow-sm border border-[#c3c5d7]/20 overflow-hidden">
      <div className="divide-y divide-[#f1f3ff]">
        {movements.map((m) => {
          const material = m.materialId ? materialsMap.get(m.materialId) : undefined;
          const matName = material ? material.name : 'Chưa phân loại / Đã xóa';
          const matUnit = material ? material.unit : '';
          
          const isIn = m.type === "import";
          const date = new Date(m.transactionDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
          
          return (
            <div key={m.id} className="p-4 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${isIn ? "bg-[#dcfce7]" : "bg-[#fff3f3]"}`}>
                <span
                  className={`material-symbols-outlined ${isIn ? "text-[#16a34a]" : "text-[#ba1a1a]"}`}
                  style={{ fontSize: "20px" }}
                >
                  {isIn ? "move_to_inbox" : "output"}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-[#141b2b] text-sm truncate">{matName}</p>
                <p className="text-xs text-[#737686] truncate">
                  {date}
                  {m.type === "export" && m.usageTarget ? ` · ${m.usageTarget}` : ""}
                  {m.type === "import" && m.supplierId ? ` · NCC ID: ${m.supplierId}` : ""}
                </p>
              </div>
              <p className={`font-bold text-sm shrink-0 ${isIn ? "text-[#16a34a]" : "text-[#ba1a1a]"}`}>
                {isIn ? "+" : "-"}{(m.quantity ?? 0).toLocaleString("vi-VN")} {matUnit}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
