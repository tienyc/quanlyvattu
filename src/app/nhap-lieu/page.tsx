"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import { SystemEvent } from "@/types/schema";
import { confirmSystemEvent } from "@/lib/services/eventEngine";
import { useProject } from "@/lib/context/ProjectContext";
import { getInventoryItems, InventoryItem } from "@/lib/services/inventoryService";
import { getSuppliersWithDebt } from "@/lib/services/financeService";
import { SupplierDebtItem } from "@/types/schema";
import MoneyInput from "@/components/MoneyInput";

// ─── Types ────────────────────────────────────────────────────────────────────

type FormType =
  | "nhap-kho"
  | "xuat-kho"
  | "dat-hang"
  | "chi-phi"
  | "tra-no"
  | "thu-nhap"
  | "ngan-sach"
  | "nhac-nho"
  | null;

const FORM_CONFIG: Record<
  NonNullable<FormType>,
  { label: string; icon: string; color: string; bg: string }
> = {
  "nhap-kho":  { label: "Nhập kho",    icon: "move_to_inbox",         color: "#16a34a", bg: "#dcfce7" },
  "xuat-kho":  { label: "Xuất kho",    icon: "outbox",                color: "#003fb1", bg: "#e9edff" },
  "dat-hang":  { label: "Đặt hàng",    icon: "receipt_long",          color: "#7c3aed", bg: "#ede9fe" },
  "chi-phi":   { label: "Chi phí",     icon: "outbound",              color: "#ba1a1a", bg: "#fce8e8" },
  "tra-no":    { label: "Trả nợ",      icon: "payments",              color: "#f59e0b", bg: "#fef3c7" },
  "thu-nhap":  { label: "Thu nhập",    icon: "inbound",               color: "#0891b2", bg: "#e0f2fe" },
  "ngan-sach": { label: "Ngân sách",   icon: "pie_chart",             color: "#7c3aed", bg: "#ede9fe" },
  "nhac-nho":  { label: "Nhắc nhở",   icon: "notifications_active",  color: "#f59e0b", bg: "#fef3c7" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Field({
  label, required, children,
}: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-bold text-[#434654] uppercase tracking-wide">
        {label}{required && <span className="text-[#ba1a1a] ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full h-11 px-3 bg-[#f1f3ff] rounded-xl text-sm font-medium text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#1a56db]/40 focus:bg-white transition-all"
    />
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NhapLieuPage() {
  const router = useRouter();
  const { activeProjectId } = useProject();

  const [activeForm, setActiveForm] = useState<FormType>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Context data
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDebtItem[]>([]);

  // ── AI Chat mode ──
  const [showAI, setShowAI] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [aiMessages, setAiMessages] = useState<
    { id: string; role: "user" | "ai"; text: string }[]
  >([]);

  useEffect(() => {
    async function load() {
      const [inv, sups] = await Promise.all([
        getInventoryItems(activeProjectId),
        getSuppliersWithDebt(activeProjectId),
      ]);
      setInventory(inv);
      setSuppliers(sups);
    }
    load();
  }, [activeProjectId]);

  function showSuccess(msg: string) {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3000);
  }

  // ─── Submit helper ────────────────────────────────────────────────────────

  async function submit(event: SystemEvent) {
    setIsSaving(true);
    try {
      await confirmSystemEvent(event, activeProjectId);
      setActiveForm(null);
      // Refresh inventory after changes
      const inv = await getInventoryItems(activeProjectId);
      setInventory(inv);
    } finally {
      setIsSaving(false);
    }
  }

  // ─── Individual Forms ──────────────────────────────────────────────────────

  function NhapKhoForm() {
    const [material, setMaterial] = useState("");
    const [qty, setQty] = useState("");
    const [unit, setUnit] = useState("");
    const [supplier, setSupplier] = useState("");

    const matId = "mat-nhap";
    const supId = "sup-nhap";
    const existingMat = inventory.find(
      (m) => m.materialName.toLowerCase() === material.toLowerCase()
    );

    async function handleSubmit() {
      if (!material || !qty) { alert("Vui lòng điền tên vật tư và số lượng!"); return; }
      const quantity = Number(qty);
      if (!quantity || quantity <= 0) { alert("Số lượng không hợp lệ!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "material_delivery",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: {
          material: material.trim(),
          quantity,
          unit: unit || existingMat?.unit || "đơn vị",
          supplier: supplier || null,
        },
        confidence: 1,
      });
      showSuccess(`Đã nhập ${quantity} ${unit || "đơn vị"} ${material}`);
    }

    return (
      <FormShell type="nhap-kho" onSubmit={handleSubmit}>
        <Field label="Tên vật tư" required>
          <Input list={matId} value={material} onChange={(e) => {
            setMaterial(e.target.value);
            const m = inventory.find(i => i.materialName.toLowerCase() === e.target.value.toLowerCase());
            if (m) setUnit(m.unit);
          }} placeholder="Xi măng, Thép, Cát..." />
          <datalist id={matId}>{inventory.map((m) => <option key={m.id} value={m.materialName} />)}</datalist>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Số lượng" required>
            <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="100" min="0" />
          </Field>
          <Field label="Đơn vị">
            <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={existingMat?.unit || "bao, kg, m³..."} />
          </Field>
        </div>

        <Field label="Nhà cung cấp">
          <Input list={supId} value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Không bắt buộc" />
          <datalist id={supId}>{suppliers.map((s) => <option key={s.id} value={s.companyName} />)}</datalist>
        </Field>
      </FormShell>
    );
  }

  function XuatKhoForm() {
    const [material, setMaterial] = useState("");
    const [qty, setQty] = useState("");
    const [category, setCategory] = useState("");

    const matId = "mat-xuat";
    const existingMat = inventory.find(
      (m) => m.materialName.toLowerCase() === material.toLowerCase()
    );

    async function handleSubmit() {
      if (!material || !qty) { alert("Vui lòng điền tên vật tư và số lượng!"); return; }
      const quantity = Number(qty);
      if (!quantity || quantity <= 0) { alert("Số lượng không hợp lệ!"); return; }
      if (!existingMat) { alert(`"${material}" chưa có trong kho!`); return; }
      if (existingMat.quantity < quantity) {
        alert(`Kho chỉ còn ${existingMat.quantity} ${existingMat.unit} "${material}". Không đủ để xuất ${quantity}.`);
        return;
      }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "stock_out",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: {
          material: material.trim(),
          quantity,
          unit: existingMat.unit,
          category: category || null,
        },
        confidence: 1,
      });
      showSuccess(`Đã xuất ${quantity} ${existingMat.unit} ${material}`);
    }

    return (
      <FormShell type="xuat-kho" onSubmit={handleSubmit}>
        <Field label="Tên vật tư" required>
          <Input list={matId} value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Chọn vật tư trong kho..." />
          <datalist id={matId}>{inventory.map((m) => <option key={m.id} value={m.materialName} />)}</datalist>
          {existingMat && (
            <p className="text-xs text-[#16a34a] font-medium mt-1">
              Tồn kho: {existingMat.quantity} {existingMat.unit}
            </p>
          )}
          {material && !existingMat && (
            <p className="text-xs text-[#ba1a1a] font-medium mt-1">Vật tư này chưa có trong kho!</p>
          )}
        </Field>

        <Field label="Số lượng xuất" required>
          <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" min="0"
            max={existingMat?.quantity} />
        </Field>

        <Field label="Hạng mục thi công">
          <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Đổ móng, Cột tầng 1..." />
        </Field>
      </FormShell>
    );
  }

  function DatHangForm() {
    const [material, setMaterial] = useState("");
    const [qty, setQty] = useState("");
    const [unit, setUnit] = useState("");
    const [supplier, setSupplier] = useState("");
    const [unitPrice, setUnitPrice] = useState(0);
    const [expectedDate, setExpectedDate] = useState("");

    const matId = "mat-order";
    const supId = "sup-order";
    const existingMat = inventory.find(
      (m) => m.materialName.toLowerCase() === material.toLowerCase()
    );
    const totalAmount = (Number(qty) || 0) * unitPrice;

    async function handleSubmit() {
      if (!material || !qty || !supplier) { alert("Vui lòng điền đủ vật tư, số lượng và nhà cung cấp!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "purchase_order",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: {
          material: material.trim(),
          quantity: Number(qty),
          unit: unit || existingMat?.unit || "đơn vị",
          supplier: supplier.trim(),
          unit_price: unitPrice || null,
          total_amount: totalAmount || null,
          expected_date: expectedDate || null,
        },
        confidence: 1,
      });
      showSuccess(`Đã tạo đơn hàng ${material} từ ${supplier}`);
    }

    return (
      <FormShell type="dat-hang" onSubmit={handleSubmit}>
        <Field label="Vật tư" required>
          <Input list={matId} value={material} onChange={(e) => {
            setMaterial(e.target.value);
            const m = inventory.find(i => i.materialName.toLowerCase() === e.target.value.toLowerCase());
            if (m) setUnit(m.unit);
          }} placeholder="Tên vật tư cần đặt..." />
          <datalist id={matId}>{inventory.map((m) => <option key={m.id} value={m.materialName} />)}</datalist>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Số lượng" required>
            <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" min="0" />
          </Field>
          <Field label="Đơn vị">
            <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={existingMat?.unit || "bao, kg..."} />
          </Field>
        </div>

        <Field label="Nhà cung cấp" required>
          <Input list={supId} value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Tên nhà cung cấp..." />
          <datalist id={supId}>{suppliers.map((s) => <option key={s.id} value={s.companyName} />)}</datalist>
        </Field>

        <Field label="Đơn giá (VNĐ)">
          <MoneyInput value={unitPrice} onChange={setUnitPrice} placeholder="0" />
        </Field>

        {totalAmount > 0 && (
          <div className="bg-[#ede9fe] rounded-xl px-4 py-2.5 flex justify-between items-center">
            <span className="text-sm font-medium text-[#7c3aed]">Thành tiền</span>
            <span className="font-bold text-[#7c3aed]">{totalAmount.toLocaleString("vi-VN")} ₫</span>
          </div>
        )}

        <Field label="Ngày giao dự kiến">
          <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
        </Field>
      </FormShell>
    );
  }

  function ChiPhiForm() {
    const [amount, setAmount] = useState(0);
    const [purpose, setPurpose] = useState("");
    const [payee, setPayee] = useState("");
    const [notes, setNotes] = useState("");

    const supId = "sup-chi";

    async function handleSubmit() {
      if (!amount || !purpose) { alert("Vui lòng điền số tiền và mục đích!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "expense",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: {
          amount,
          total_amount: amount,
          payee_name: payee || null,
          category: purpose,
          notes: notes || null,
        },
        confidence: 1,
      });
      showSuccess(`Đã ghi chi phí ${amount.toLocaleString("vi-VN")} ₫`);
    }

    return (
      <FormShell type="chi-phi" onSubmit={handleSubmit}>
        <Field label="Số tiền (VNĐ)" required>
          <MoneyInput value={amount} onChange={setAmount} placeholder="0" />
        </Field>

        <Field label="Mục đích / Lý do" required>
          <Input value={purpose} onChange={(e) => setPurpose(e.target.value)}
            placeholder="Lương thợ, Vận chuyển, Ăn nhậu..." />
        </Field>

        <Field label="Người nhận / Tổ chức">
          <Input list={supId} value={payee} onChange={(e) => setPayee(e.target.value)}
            placeholder="Không bắt buộc" />
          <datalist id={supId}>{suppliers.map((s) => <option key={s.id} value={s.companyName} />)}</datalist>
        </Field>

        <Field label="Ghi chú">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Không bắt buộc" />
        </Field>
      </FormShell>
    );
  }

  function TraNoForm() {
    const [supplier, setSupplier] = useState("");
    const [amount, setAmount] = useState(0);
    const [type, setType] = useState<"payment" | "deposit">("payment");

    const supId = "sup-tra";
    const selectedSup = suppliers.find(
      (s) => s.companyName.toLowerCase() === supplier.toLowerCase()
    );

    async function handleSubmit() {
      if (!supplier || !amount) { alert("Vui lòng điền nhà cung cấp và số tiền!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: type,
        timestamp: new Date().toISOString(), status: "confirmed",
        data: { supplier: supplier.trim(), paid_amount: amount },
        confidence: 1,
      });
      showSuccess(`Đã ghi ${type === "deposit" ? "cọc" : "trả nợ"} ${amount.toLocaleString("vi-VN")} ₫ cho ${supplier}`);
    }

    return (
      <FormShell type="tra-no" onSubmit={handleSubmit}>
        {/* Toggle payment vs deposit */}
        <div className="grid grid-cols-2 gap-2">
          {(["payment", "deposit"] as const).map((t) => (
            <button key={t} onClick={() => setType(t)}
              className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                type === t ? "bg-[#f59e0b] text-white" : "bg-[#f1f3ff] text-[#434654]"
              }`}>
              {t === "payment" ? "Trả nợ" : "Cọc tiền"}
            </button>
          ))}
        </div>

        <Field label="Nhà cung cấp" required>
          <Input list={supId} value={supplier} onChange={(e) => setSupplier(e.target.value)}
            placeholder="Chọn nhà cung cấp..." />
          <datalist id={supId}>{suppliers.map((s) => <option key={s.id} value={s.companyName} />)}</datalist>
          {selectedSup && selectedSup.debt > 0 && (
            <p className="text-xs text-[#ba1a1a] font-medium mt-1">
              Còn nợ: {selectedSup.debt.toLocaleString("vi-VN")} ₫
            </p>
          )}
        </Field>

        <Field label="Số tiền (VNĐ)" required>
          <MoneyInput value={amount} onChange={setAmount} placeholder="0" />
        </Field>
      </FormShell>
    );
  }

  function ThuNhapForm() {
    const [amount, setAmount] = useState(0);
    const [source, setSource] = useState("");
    const [notes, setNotes] = useState("");

    async function handleSubmit() {
      if (!amount || !source) { alert("Vui lòng điền số tiền và nguồn thu!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "income",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: { amount, total_amount: amount, payee_name: source, notes: notes || null },
        confidence: 1,
      });
      showSuccess(`Đã ghi thu nhập ${amount.toLocaleString("vi-VN")} ₫`);
    }

    return (
      <FormShell type="thu-nhap" onSubmit={handleSubmit}>
        <Field label="Số tiền (VNĐ)" required>
          <MoneyInput value={amount} onChange={setAmount} placeholder="0" />
        </Field>
        <Field label="Nguồn thu" required>
          <Input value={source} onChange={(e) => setSource(e.target.value)}
            placeholder="Hoàn tiền vật tư, Thu tiền chủ đầu tư..." />
        </Field>
        <Field label="Ghi chú">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Không bắt buộc" />
        </Field>
      </FormShell>
    );
  }

  function NganSachForm() {
    const [category, setCategory] = useState("");
    const [budget, setBudget] = useState(0);

    async function handleSubmit() {
      if (!category || !budget) { alert("Vui lòng điền hạng mục và ngân sách!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "budget_set",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: { category, total_amount: budget, price: budget },
        confidence: 1,
      });
      showSuccess(`Đã đặt ngân sách ${category}: ${budget.toLocaleString("vi-VN")} ₫`);
    }

    return (
      <FormShell type="ngan-sach" onSubmit={handleSubmit}>
        <Field label="Hạng mục" required>
          <Input value={category} onChange={(e) => setCategory(e.target.value)}
            placeholder="Móng, Cột & Dầm, Hoàn thiện..." />
        </Field>
        <Field label="Ngân sách (VNĐ)" required>
          <MoneyInput value={budget} onChange={setBudget} placeholder="0" />
        </Field>
      </FormShell>
    );
  }

  function NhacNhoForm() {
    const [taskName, setTaskName] = useState("");
    const [targetDate, setTargetDate] = useState("");
    const [material, setMaterial] = useState("");
    const [qty, setQty] = useState("");
    const [notes, setNotes] = useState("");

    const matId = "mat-task";
    const existingMat = inventory.find(
      (m) => m.materialName.toLowerCase() === material.toLowerCase()
    );

    async function handleSubmit() {
      if (!taskName) { alert("Vui lòng điền nội dung nhắc nhở!"); return; }
      await submit({
        version: "1.0", event_id: uuidv4(), raw_id: "form",
        event_type: "task_schedule",
        timestamp: new Date().toISOString(), status: "confirmed",
        data: {
          task_name: taskName,
          target_date: targetDate || new Date().toISOString().split("T")[0],
          material: material || null,
          quantity: qty ? Number(qty) : null,
          unit: existingMat?.unit || null,
          notes: notes || null,
        },
        confidence: 1,
      });
      showSuccess(`Đã tạo nhắc nhở: ${taskName}`);
    }

    return (
      <FormShell type="nhac-nho" onSubmit={handleSubmit}>
        <Field label="Nội dung công việc" required>
          <Input value={taskName} onChange={(e) => setTaskName(e.target.value)}
            placeholder="Đổ móng tầng 1, Kiểm tra vật tư..." />
        </Field>

        <Field label="Ngày thực hiện">
          <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </Field>

        <p className="text-xs font-bold text-[#737686] uppercase tracking-wide">Vật tư cần dùng (tuỳ chọn)</p>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tên vật tư">
            <Input list={matId} value={material} onChange={(e) => setMaterial(e.target.value)}
              placeholder="Không bắt buộc" />
            <datalist id={matId}>{inventory.map((m) => <option key={m.id} value={m.materialName} />)}</datalist>
          </Field>
          <Field label="Số lượng">
            <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
          </Field>
        </div>

        {existingMat && qty && Number(qty) > existingMat.quantity && (
          <div className="bg-[#fef3c7] rounded-xl px-4 py-2.5 flex items-center gap-2">
            <span className="material-symbols-outlined text-[#f59e0b]" style={{ fontSize: "18px" }}>warning</span>
            <p className="text-xs font-bold text-[#855300]">
              Kho chỉ còn {existingMat.quantity} {existingMat.unit} — thiếu {Number(qty) - existingMat.quantity}
            </p>
          </div>
        )}

        <Field label="Ghi chú">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Không bắt buộc" />
        </Field>
      </FormShell>
    );
  }

  // ─── Form Shell (shared wrapper with submit button) ───────────────────────

  function FormShell({
    type, onSubmit, children,
  }: { type: NonNullable<FormType>; onSubmit: () => Promise<void>; children: React.ReactNode }) {
    const cfg = FORM_CONFIG[type];
    return (
      <div className="fixed inset-0 z-50 flex flex-col justify-end">
        <div className="absolute inset-0 bg-black/40" onClick={() => !isSaving && setActiveForm(null)} />
        <div className="relative bg-white rounded-t-[2rem] shadow-2xl max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-white rounded-t-[2rem] px-6 pt-4 pb-3 border-b border-[#f1f3ff] z-10">
            <div className="w-10 h-1 bg-[#c3c5d7] rounded-full mx-auto mb-3" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: cfg.bg }}>
                <span className="material-symbols-outlined" style={{ fontSize: "22px", color: cfg.color }}>{cfg.icon}</span>
              </div>
              <h2 className="font-bold text-lg text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
                {cfg.label}
              </h2>
              <button onClick={() => setActiveForm(null)} className="ml-auto w-8 h-8 flex items-center justify-center rounded-full bg-[#f1f3ff] active:scale-90">
                <span className="material-symbols-outlined text-[#737686]" style={{ fontSize: "18px" }}>close</span>
              </button>
            </div>
          </div>

          <div className="px-6 py-5 space-y-4">
            {children}

            <button
              onClick={onSubmit}
              disabled={isSaving}
              className="w-full py-3.5 rounded-2xl text-white font-bold text-base flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-60"
              style={{ backgroundColor: cfg.color }}
            >
              {isSaving ? (
                <span className="material-symbols-outlined animate-spin" style={{ fontSize: "20px" }}>autorenew</span>
              ) : (
                <>
                  <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>check_circle</span>
                  Lưu
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── AI Panel ──────────────────────────────────────────────────────────────

  async function handleAiSend() {
    if (!aiInput.trim() || isAiProcessing) return;
    const text = aiInput.trim();
    setAiInput("");
    setAiMessages((prev) => [...prev, { id: Date.now().toString(), role: "user", text }]);
    setIsAiProcessing(true);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      setAiMessages((prev) => [
        ...prev,
        { id: (Date.now() + 1).toString(), role: "ai", text: data.replyMessage || "Đã phân tích xong." },
      ]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        { id: (Date.now() + 1).toString(), role: "ai", text: "AI đang bận. Hãy dùng Form bên trên để nhập liệu nhé!" },
      ]);
    } finally {
      setIsAiProcessing(false);
    }
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  const quickActions: NonNullable<FormType>[] = [
    "nhap-kho", "xuat-kho", "dat-hang", "chi-phi", "tra-no", "thu-nhap", "ngan-sach", "nhac-nho",
  ];

  return (
    <div className="min-h-screen bg-[#f9f9ff] pb-8">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <button onClick={() => router.back()}
          className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all">
          <span className="material-symbols-outlined text-[#141b2b]" style={{ fontSize: "24px" }}>arrow_back</span>
        </button>
        <h1 className="font-bold text-xl text-[#141b2b] flex-1" style={{ fontFamily: "var(--font-lexend)" }}>
          Nhập liệu
        </h1>
        {/* Toggle AI */}
        <button
          onClick={() => setShowAI(!showAI)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold transition-all active:scale-95 ${
            showAI ? "bg-[#ffddb8] text-[#2a1700]" : "bg-[#f1f3ff] text-[#434654]"
          }`}
        >
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>smart_toy</span>
          AI
        </button>
      </header>

      <main className="px-4 max-w-2xl mx-auto">
        {/* Success toast */}
        {successMsg && (
          <div className="fixed top-[72px] left-1/2 -translate-x-1/2 z-50 bg-[#16a34a] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-sm font-bold">
            <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>check_circle</span>
            {successMsg}
          </div>
        )}

        {/* Quick actions grid */}
        <section className="mt-5">
          <p className="text-xs font-bold text-[#737686] uppercase tracking-widest mb-3">Chọn loại giao dịch</p>
          <div className="grid grid-cols-4 gap-3">
            {quickActions.map((type) => {
              const cfg = FORM_CONFIG[type];
              return (
                <button
                  key={type}
                  onClick={() => setActiveForm(type)}
                  className="flex flex-col items-center gap-2 active:scale-90 transition-transform"
                >
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm"
                    style={{ backgroundColor: cfg.bg }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: "28px", color: cfg.color }}>
                      {cfg.icon}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-[#141b2b] text-center leading-tight">
                    {cfg.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Inventory quick view */}
        {inventory.length > 0 && (
          <section className="mt-6">
            <p className="text-xs font-bold text-[#737686] uppercase tracking-widest mb-3">Tồn kho hiện tại</p>
            <div className="bg-white rounded-2xl overflow-hidden border border-[#e9edff] shadow-sm">
              {inventory.slice(0, 5).map((item, i) => (
                <div key={item.id}
                  className={`flex items-center justify-between px-4 py-3 ${i < inventory.length - 1 && i < 4 ? "border-b border-[#f1f3ff]" : ""}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${item.isLowStock ? "bg-[#f59e0b]" : "bg-[#16a34a]"}`} />
                    <span className="text-sm font-medium text-[#141b2b]">{item.materialName}</span>
                  </div>
                  <span className={`text-sm font-bold ${item.isLowStock ? "text-[#f59e0b]" : "text-[#16a34a]"}`}>
                    {item.quantity} {item.unit}
                  </span>
                </div>
              ))}
              {inventory.length > 5 && (
                <button onClick={() => router.push("/kho")}
                  className="w-full py-3 text-center text-sm text-[#1a56db] font-bold border-t border-[#f1f3ff]">
                  Xem tất cả {inventory.length} vật tư →
                </button>
              )}
            </div>
          </section>
        )}

        {/* AI Panel */}
        {showAI && (
          <section className="mt-6">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 bg-[#ffddb8] rounded-full flex items-center justify-center">
                <span className="material-symbols-outlined text-[#2a1700]" style={{ fontSize: "14px" }}>smart_toy</span>
              </div>
              <p className="text-xs font-bold text-[#737686] uppercase tracking-widest">Trợ lý AI (thử nghiệm)</p>
            </div>

            <div className="bg-white rounded-2xl border border-[#e9edff] shadow-sm overflow-hidden">
              {/* Messages */}
              <div className="p-4 space-y-3 min-h-[120px] max-h-[240px] overflow-y-auto">
                {aiMessages.length === 0 ? (
                  <p className="text-sm text-[#737686] text-center py-4">
                    Nhắn tin để AI hỗ trợ phân tích. Vd: "Nhập 100 bao xi măng Hà Tiên"
                  </p>
                ) : (
                  aiMessages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm ${
                        m.role === "user"
                          ? "bg-[#003fb1] text-white rounded-br-sm"
                          : "bg-[#f1f3ff] text-[#141b2b] rounded-bl-sm"
                      }`}>
                        {m.text}
                      </div>
                    </div>
                  ))
                )}
                {isAiProcessing && (
                  <div className="flex justify-start">
                    <div className="bg-[#f1f3ff] px-4 py-3 rounded-2xl flex gap-1.5">
                      {[0, 150, 300].map((d) => (
                        <div key={d} className="w-1.5 h-1.5 bg-[#737686] rounded-full animate-bounce"
                          style={{ animationDelay: `${d}ms` }} />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Input */}
              <div className="border-t border-[#f1f3ff] p-3 flex gap-2">
                <input
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAiSend()}
                  placeholder="Nhắn tin cho AI..."
                  className="flex-1 h-10 px-4 bg-[#f1f3ff] rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-[#1a56db]/30"
                />
                <button onClick={handleAiSend} disabled={!aiInput.trim() || isAiProcessing}
                  className="w-10 h-10 bg-[#003fb1] text-white rounded-full flex items-center justify-center disabled:opacity-40 active:scale-90 transition-all">
                  <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>send</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Form Drawers */}
      {activeForm === "nhap-kho"  && <NhapKhoForm />}
      {activeForm === "xuat-kho"  && <XuatKhoForm />}
      {activeForm === "dat-hang"  && <DatHangForm />}
      {activeForm === "chi-phi"   && <ChiPhiForm />}
      {activeForm === "tra-no"    && <TraNoForm />}
      {activeForm === "thu-nhap"  && <ThuNhapForm />}
      {activeForm === "ngan-sach" && <NganSachForm />}
      {activeForm === "nhac-nho"  && <NhacNhoForm />}
    </div>
  );
}
