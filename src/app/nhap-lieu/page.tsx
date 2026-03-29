"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { materialApi, transactionApi, taskApi, supplierApi, orderApi } from "@/lib/api";
import { Material, ConstructionTask, Supplier } from "@/types";
import { v4 as uuidv4 } from "uuid";
import { SystemEvent } from "@/types/schema";
import { confirmSystemEvent } from "@/lib/services/eventEngine";
import { useProject } from "@/lib/context/ProjectContext";

type ChatMessage = 
  | { id: string; type: "user"; text: string }
  | { id: string; type: "ai"; text: string }
  | { 
      id: string; 
      type: "form"; 
      intent: "import" | "export" | "order" | "payment" | "expense" | "income" | "planning" | "query" | "unknown";
      data: any; 
      missingFields: string[];
      isConfirmed: boolean;
      isCreatingNewMaterial?: boolean;
    };

export default function NhapLieuPage() {
  const [textInput, setTextInput] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const router = useRouter();
  const { activeProjectId } = useProject();

  // Dữ liệu gợi ý (Datalist)
  const [materials, setMaterials] = useState<Material[]>([]);
  const [tasks, setTasks] = useState<ConstructionTask[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [financeOverview, setFinanceOverview] = useState<any>(null);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      const { materialApi, taskApi, supplierApi } = await import("@/lib/api");
      const { getFinanceOverview } = await import("@/lib/services/financeService");
      const { getDashboardData } = await import("@/lib/services/dashboardService");

      const [mats, tsks, sups, fin, dash] = await Promise.all([
        materialApi.getAll(),
        taskApi.getPendingTasks(),
        supplierApi.getAll(),
        getFinanceOverview(activeProjectId),
        getDashboardData(activeProjectId)
      ]);

      setMaterials(mats);
      setTasks(tsks);
      setSuppliers(sups);
      setFinanceOverview(fin);
      setRecentActivities(dash.recentActivities);
    };

    fetchData();
  }, []);

  const handleSendText = async () => {
    if (!textInput.trim() || isProcessing) return;
    const userText = textInput.trim();
    setTextInput("");
    
    const userMsgId = Date.now().toString();
    setChatHistory(prev => [...prev, { id: userMsgId, type: "user", text: userText }]);
    setIsProcessing(true);

    try {
      // Chuẩn bị ngữ cảnh (Context) cho AI
      const contextObj = {
        tonKho: materials.map(m => ({ ten: m.name, kho: m.currentInventory, donVi: m.unit })),
        congNo: suppliers.map(s => ({ ten: s.name, no: s.currentDebt })),
        taiChinh: financeOverview,
        hoatDongGanDay: recentActivities.slice(0, 5).map(a => `${a.event_type}: ${a.material || a.task_name || "Giao dịch"} (${a.timestamp})`)
      };

      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userText, contextString: JSON.stringify(contextObj) }),
      });

      if (!res.ok) throw new Error("API Error");
      
      const parsedData = await res.json();

      const aiMsgId = (Date.now() + 1).toString();
      const formMsgId = (Date.now() + 2).toString();

      setChatHistory(prev => {
        const newHistory: ChatMessage[] = [
          ...prev,
          { id: aiMsgId, type: "ai", text: parsedData.replyMessage || "Thông tin đã được phân tích:" }
        ];

        // Nếu là query hoặc không rõ ý thì chỉ trả lời chay, không vẽ form
        if (parsedData.intent !== "query" && parsedData.intent !== "unknown") {
          newHistory.push({ 
            id: formMsgId, 
            type: "form", 
            intent: parsedData.intent,
            data: parsedData.extracted_data || {},
            missingFields: parsedData.missing_fields || [],
            isConfirmed: false
          });
        }
        return newHistory;
      });
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [...prev, { id: Date.now().toString(), type: "ai", text: "Xin lỗi, AI đang gặp sự cố kết nối. Vui lòng thử lại sau." }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const updateFormData = (formId: string, field: string, value: any) => {
    setChatHistory(prev => prev.map(msg => {
      if (msg.id === formId && msg.type === "form") {
        // Loại bỏ field khỏi missingFields nếu user đã điền
        const newMissing = msg.missingFields.filter(f => f !== field);
        return { 
          ...msg, 
          data: { ...msg.data, [field]: value },
          missingFields: value ? newMissing : msg.missingFields
        };
      }
      return msg;
    }));
  };

  const handleConfirmForm = async (msg: Extract<ChatMessage, { type: "form" }>) => {
    const { intent, data } = msg;
    
    // Validate trước theo nhóm intent
    const isMaterialIntent = ["import", "export", "order"].includes(intent);
    const isFinanceIntent = ["expense", "income", "payment"].includes(intent);

    if (isMaterialIntent && (!data.materialName || !data.quantity)) {
      alert("Vui lòng điền ĐẦY ĐỦ số lượng và tên vật tư!");
      return;
    }

    if (isFinanceIntent && !data.price) {
      alert("Vui lòng điền Số Tiền!");
      return;
    }

    setIsProcessing(true);
    try {
      let materialId = "";
      let existingMat = materials.find(m => m.name.toLowerCase() === data.materialName?.toLowerCase());
      
      // CHẶN XUẤT KHỐNG
      if (intent === "export" && !existingMat) {
        alert("⚠️ VẬT TƯ CHƯA TỒN TẠI.\nKhông thể xuất vật tư lạ chưa từng nhập kho. Vui lòng nhập kho trước!");
        setIsProcessing(false);
        return;
      }
      
      if (isMaterialIntent && !existingMat) {
        const newMatRef = await materialApi.create({
          name: data.materialName,
          unit: data.unit || "Cái",
          category: data.newCategory || data.usageTarget || "Chưa phân loại",
          totalOrdered: 0,
          totalImported: 0,
          totalUsed: 0,
          currentInventory: 0,
          minStockAlert: Number(data.minStockAlert) || 10
        });
        materialId = newMatRef;
        const updatedMats = await materialApi.getAll();
        setMaterials(updatedMats);
        existingMat = updatedMats.find(m => m.id === materialId);
      } else if (existingMat) {
        materialId = existingMat.id;
      }

      // Chuẩn bị Event Object
      const eventId = uuidv4();
      const event: SystemEvent = {
        version: "1.0",
        event_id: eventId,
        raw_id: msg.id,
        event_type: "unknown",
        timestamp: new Date().toISOString(),
        status: "confirmed",
        data: {
          material: data.materialName,
          quantity: Number(data.quantity) || 0,
          unit: data.unit || "Cái",
          price: Number(data.price) || 0,
          total_amount: Number(data.price) || 0,
          paid_amount: Number(data.price) || 0,
          supplier: data.supplierName || null,
          payee_name: data.payeeName || data.supplierName || null,
          amount: Number(data.price) || 0,
          usage_target: data.usageTarget || null,
          notes: "Ghi nhận từ AI Chat"
        },
        confidence: 1
      };

      // Map Intent sang EventType
      if (intent === "import") event.event_type = "stock_in";
      else if (intent === "export") event.event_type = "stock_out";
      else if (intent === "planning") event.event_type = "task_schedule";
      else if (intent === "expense") event.event_type = "expense";
      else if (intent === "income") event.event_type = "income";
      else if (intent === "order") event.event_type = "purchase_order";
      else if (intent === "payment") event.event_type = "payment";

      // SMART CHECK CHO PLANNING
      if (intent === "planning" && existingMat) {
        const reqQty = Number(data.quantity) || 0;
        if (existingMat.currentInventory < reqQty) {
          event.data.notes = `⚠️ Cảnh báo: Kho hiện chỉ còn ${existingMat.currentInventory} ${existingMat.unit}. Thiếu ${reqQty - existingMat.currentInventory}.`;
        } else {
          event.data.notes = `✅ Kho đủ vật tư (${existingMat.currentInventory} ${existingMat.unit})`;
        }
        event.data.target_date = data.date || null;
        event.data.task_name = data.usageTarget || null;
      }

      // GỌI EVENT ENGINE (Xử lý tập trung Inventory + Finance + Task)
      await confirmSystemEvent(event, activeProjectId);

      // Đánh dấu form đã xác nhận
      setChatHistory(prev => prev.map(m => m.id === msg.id ? { ...m, isConfirmed: true } : m));
      
      // Thêm message thông báo thành công
      setChatHistory(prev => [...prev, { id: Date.now().toString(), type: "ai", text: "✅ Đã lưu vào Database thành công!" }]);

    } catch (err) {
      console.error(err);
      alert("Có lỗi xảy ra khi lưu Database!");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f9f9ff] flex flex-col pb-28">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/95 backdrop-blur-xl shadow-sm flex items-center h-[64px] px-4 gap-3">
        <button onClick={() => router.back()} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[#e9edff] active:scale-95 transition-all text-[#141b2b]">
          <span className="material-symbols-outlined" style={{ fontSize: "24px" }}>arrow_back</span>
        </button>
        <h1 className="font-bold text-xl text-[#141b2b] flex-1" style={{ fontFamily: "var(--font-lexend)" }}>
          Trợ lý AI
        </h1>
      </header>

      {/* Chat Area */}
      <main className="flex-1 pt-[80px] px-4 max-w-2xl mx-auto w-full space-y-4">
        {chatHistory.length === 0 && (
          <div className="text-center py-10 space-y-3 px-4">
            <span className="material-symbols-outlined text-[#c3c5d7]" style={{ fontSize: "64px" }}>smart_toy</span>
            <p className="text-[#141b2b] font-bold text-base">Trợ lý công trình xin chào!</p>
            <p className="text-[#737686] text-sm">Hãy nhắn cho tôi biết bạn vừa nhập/xuất gì nhé. Ví dụ:</p>
            <div className="bg-[#e9edff] rounded-2xl p-4 text-left space-y-2 inline-block">
              <p className="text-[#003fb1] font-bold text-sm">"Hôm nay nhập 100 bao xi măng Hà Tiên"</p>
              <p className="text-[#003fb1] font-bold text-sm">"Thợ vừa lấy 2 tấn thép đi làm móng"</p>
            </div>
          </div>
        )}

        {chatHistory.map((msg) => {
          if (msg.type === "user") {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] bg-[#003fb1] text-white p-4 rounded-t-2xl rounded-bl-2xl shadow-sm">
                  <p className="text-sm leading-snug">{msg.text}</p>
                </div>
              </div>
            );
          }
          
          if (msg.type === "ai") {
            return (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[90%] bg-white p-4 rounded-t-2xl rounded-br-2xl shadow-sm border border-[#e9edff]">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-7 h-7 bg-[#ffddb8] flex items-center justify-center rounded-full">
                      <span className="material-symbols-outlined text-[#2a1700]" style={{ fontSize: "16px" }}>smart_toy</span>
                    </div>
                    <span className="font-bold text-[#141b2b] text-sm" style={{ fontFamily: "var(--font-lexend)" }}>AI</span>
                  </div>
                  <p className="text-sm text-[#434654]">{msg.text}</p>
                </div>
              </div>
            );
          }

          if (msg.type === "form") {
            return (
              <div key={msg.id} className="flex justify-start w-full">
                <div className="w-full bg-white p-4 rounded-2xl shadow-md border border-[#c3c5d7]/30">
                  {/* Tiêu đề thẻ (Intent) */}
                  <div className="flex items-center gap-2 mb-4 border-b border-[#f1f3ff] pb-3">
                    <span className={`material-symbols-outlined ${
                      msg.intent === "import" ? "text-[#16a34a]" : 
                      msg.intent === "export" ? "text-[#ba1a1a]" : 
                      ["expense", "payment"].includes(msg.intent) ? "text-[#eab308]" :
                      msg.intent === "income" ? "text-[#16a34a]" : 
                      msg.intent === "planning" ? "text-[#8b5cf6]" : "text-[#003fb1]"
                    }`}>
                      {msg.intent === "import" ? "move_to_inbox" : 
                       msg.intent === "export" ? "output" : 
                       ["expense", "payment"].includes(msg.intent) ? "payments" :
                       msg.intent === "income" ? "account_balance_wallet" : 
                       msg.intent === "planning" ? "calendar_clock" : "assignment"}
                    </span>
                    <span className="font-bold text-base text-[#141b2b]" style={{ fontFamily: "var(--font-lexend)" }}>
                      {msg.intent === "import" ? "Phiếu Nhập Kho" : 
                       msg.intent === "export" ? "Phiếu Xuất Kho" : 
                       msg.intent === "expense" ? "Phiếu Chi Tiền" : 
                       msg.intent === "income" ? "Phiếu Thu Tiền" : 
                       msg.intent === "payment" ? "Phiếu Trả Nợ/Cọc" : 
                       msg.intent === "planning" ? "Dự Toán Tiến Độ" : "Phiếu Ghi Nhận"}
                    </span>
                    {msg.isConfirmed && (
                      <span className="ml-auto text-xs font-bold text-[#16a34a] bg-[#dcfce7] px-2 py-1 rounded-full">Đã xác nhận</span>
                    )}
                  </div>

                  {/* Xử lý lọc chéo dữ liệu */}
                  {(() => {
                    const typedMaterial = (msg.data.materialName || "").toLowerCase();
                    const typedSupplier = (msg.data.supplierName || "").toLowerCase();

                    // Tìm nhà cung cấp nếu user đã gõ đúng tên
                    const selectedSup = suppliers.find(s => s.name.toLowerCase() === typedSupplier);
                    
                    // Lọc vật tư: Nếu đã chọn Nhà cung cấp -> Chỉ hiện vật tư của nhà cung cấp đó. Ngược lại hiện tất cả.
                    const availableMaterials = selectedSup && selectedSup.suppliedMaterials && selectedSup.suppliedMaterials.length > 0
                      ? materials.filter(m => selectedSup.suppliedMaterials!.some(sm => sm.toLowerCase() === m.name.toLowerCase()))
                      : materials;

                    // Lọc nhà cung cấp: Nếu đã gõ vật tư -> Ưu tiên hiện nhà cung cấp có vật tư đó.
                    const availableSuppliers = typedMaterial 
                      ? suppliers.filter(s => s.suppliedMaterials && s.suppliedMaterials.some(sm => sm.toLowerCase() === typedMaterial))
                      : suppliers;
                    
                    // Nếu vật tư này chưa có ai cung cấp bao giờ, hiện gợi ý toàn bộ nhà cung cấp để user có thể assign mới
                    const finalSuppliersList = availableSuppliers.length > 0 ? availableSuppliers : suppliers;

                    const matDataListId = `mats-${msg.id}`;
                    const supDataListId = `sups-${msg.id}`;

                    return (
                      <div className="space-y-3">
                        {/* Nhóm Vật Tư (Hiển thị cho Import, Export, Order, Planning) */}
                        {["import", "export", "order", "planning"].includes(msg.intent) && (
                          <div className="grid grid-cols-2 gap-3">
                            <div className={msg.missingFields.includes("materialName") ? "p-1 bg-[#fff3f3] rounded-xl border border-[#ba1a1a]" : ""}>
                              <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">Vật tư</label>
                              <input 
                                disabled={msg.isConfirmed}
                                list={matDataListId}
                                value={msg.data.materialName || ""}
                                onChange={(e) => updateFormData(msg.id, "materialName", e.target.value)}
                                className="w-full h-10 px-3 bg-[#f1f3ff] rounded-lg text-sm font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                                placeholder="Bắt buộc"
                              />
                              <datalist id={matDataListId}>
                                {availableMaterials.map(m => <option key={m.id} value={m.name} />)}
                              </datalist>
                            </div>
                            
                            <div className="flex gap-2">
                              <div className={`flex-1 ${msg.missingFields.includes("quantity") ? "p-1 bg-[#fff3f3] rounded-xl border border-[#ba1a1a]" : ""}`}>
                                <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">Số lượng</label>
                                <input 
                                  disabled={msg.isConfirmed}
                                  type="number"
                                  value={msg.data.quantity || ""}
                                  onChange={(e) => updateFormData(msg.id, "quantity", e.target.value)}
                                  className="w-full h-10 px-3 bg-[#f1f3ff] rounded-lg text-sm font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                                  placeholder="Thực tế"
                                />
                              </div>
                              <div className={`w-20 ${msg.missingFields.includes("unit") ? "p-1 bg-[#fff3f3] rounded-xl border border-[#ba1a1a]" : ""}`}>
                                <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">Đơn vị</label>
                                <input 
                                  disabled={msg.isConfirmed}
                                  type="text"
                                  value={msg.data.unit || ""}
                                  onChange={(e) => updateFormData(msg.id, "unit", e.target.value)}
                                  className="w-full h-10 px-3 bg-[#f1f3ff] rounded-lg text-sm font-bold text-[#141b2b] focus:outline-none text-center focus:ring-2 focus:ring-[#003fb1]"
                                  placeholder="kg/tấn"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Nút Khuyến nghị tạo vật tư mới CHỈ CÓ HIỆU LỰC VỚI IMPORT / PLANNING */}
                        {!msg.isConfirmed && ["import", "planning", "order"].includes(msg.intent) && typedMaterial && !materials.some(m => m.name.toLowerCase() === typedMaterial) && !msg.isCreatingNewMaterial && (
                          <div className="bg-[#fff3f3] p-3 rounded-xl border border-[#ba1a1a]/20 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-[#ba1a1a]">
                              <span className="material-symbols-outlined" style={{fontSize: "18px"}}>info</span>
                              <span className="text-xs font-bold">Vật tư này hoàn toàn mới</span>
                            </div>
                            <button 
                              onClick={() => setChatHistory(prev => prev.map(m => m.id === msg.id ? {...m, isCreatingNewMaterial: true} : m))}
                              className="px-3 py-1.5 bg-[#ba1a1a] text-white text-xs font-bold rounded-lg active:scale-95"
                            >
                              + Khai báo mới
                            </button>
                          </div>
                        )}

                        {msg.isCreatingNewMaterial && !msg.isConfirmed && (
                           <div className="bg-[#fff3f3] p-4 rounded-2xl border-2 border-[#ba1a1a]/30 space-y-3 mt-2">
                              <p className="text-xs font-bold text-[#ba1a1a] uppercase">-- Tạo Hồ Sơ Vật Tư Mới --</p>
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">Nhóm vật liệu</label>
                                  <input 
                                    value={msg.data.newCategory || ""}
                                    onChange={(e) => updateFormData(msg.id, "newCategory", e.target.value)}
                                    className="w-full h-10 px-3 bg-white rounded-lg text-sm font-bold text-[#141b2b] border border-[#f1f3ff] focus:outline-none focus:ring-2 focus:ring-[#ba1a1a]"
                                    placeholder="Thép, Xi măng, Cát..."
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">Mức tồn tối thiểu</label>
                                  <input 
                                    type="number"
                                    value={msg.data.minStockAlert || ""}
                                    onChange={(e) => updateFormData(msg.id, "minStockAlert", e.target.value)}
                                    className="w-full h-10 px-3 bg-white rounded-lg text-sm font-bold text-[#141b2b] border border-[#f1f3ff] focus:outline-none focus:ring-2 focus:ring-[#ba1a1a]"
                                    placeholder="Ví dụ: 10"
                                  />
                                </div>
                              </div>
                           </div>
                        )}

                        {/* Nhóm Tài Chính (Expense, Income, Payment, Import Optional) */}
                        <div className="grid grid-cols-2 gap-3">
                          {["expense", "income", "payment", "import", "order"].includes(msg.intent) && (
                            <div className={msg.missingFields.includes("payeeName") || msg.missingFields.includes("supplierName") ? "p-1 bg-[#fff3f3] rounded-xl border border-[#f59e0b]" : ""}>
                              <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">
                                {["expense", "income"].includes(msg.intent) ? "Người/Tổ chức nhận" : "Nhà cung cấp"}
                              </label>
                              <input 
                                disabled={msg.isConfirmed}
                                list={supDataListId}
                                value={msg.data.payeeName || msg.data.supplierName || ""}
                                onChange={(e) => {
                                  updateFormData(msg.id, "payeeName", e.target.value);
                                  updateFormData(msg.id, "supplierName", e.target.value);
                                }}
                                className="w-full h-10 px-3 bg-[#f1f3ff] rounded-lg text-sm font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                                placeholder={["expense", "payment", "income"].includes(msg.intent) ? "Bắt buộc" : "Không bắt buộc"}
                              />
                              <datalist id={supDataListId}>
                                {finalSuppliersList.map(s => <option key={s.id} value={s.name} />)}
                              </datalist>
                            </div>
                          )}

                          {["expense", "income", "payment", "order", "planning"].includes(msg.intent) && (
                            <div>
                              <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">
                                {msg.intent === "planning" ? "Ngày Dự Kiến" : "Số tiền (VNĐ)"}
                              </label>
                              <input 
                                disabled={msg.isConfirmed}
                                type={msg.intent === "planning" ? "text" : "number"}
                                value={msg.intent === "planning" ? msg.data.date || "" : msg.data.price || ""}
                                onChange={(e) => updateFormData(msg.id, msg.intent === "planning" ? "date" : "price", e.target.value)}
                                className="w-full h-10 px-3 bg-[#f1f3ff] rounded-lg text-sm font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                                placeholder={msg.intent === "planning" ? "Ví dụ: 3 ngày nữa" : "Nhập số tiền..."}
                              />
                            </div>
                          )}
                        </div>

                        {/* Hạng mục thi công / Mục đích chung */}
                        {["export", "expense", "income", "planning"].includes(msg.intent) && (
                          <div className={msg.missingFields.includes("usageTarget") ? "p-1 bg-[#fff3f3] rounded-xl border border-[#f59e0b]" : ""}>
                            <label className="text-[10px] text-[#737686] font-bold uppercase ml-1">
                               {msg.intent === "expense" ? "Mục đích chi (Lý do)" : msg.intent === "income" ? "Lý do thu" : "Hạng mục thi công"}
                            </label>
                            <input 
                              disabled={msg.isConfirmed}
                              list="tasks-list"
                              value={msg.data.usageTarget || ""}
                              onChange={(e) => updateFormData(msg.id, "usageTarget", e.target.value)}
                              className="w-full h-10 px-3 bg-[#f1f3ff] rounded-lg text-sm font-bold text-[#141b2b] focus:outline-none focus:ring-2 focus:ring-[#003fb1]"
                              placeholder={msg.intent === "expense" ? "Ví dụ: Ăn nhậu, Đền bù..." : "Ví dụ: Đổ móng"}
                            />
                            <datalist id="tasks-list">
                              {tasks.map(t => <option key={t.id} value={t.title} />)}
                            </datalist>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Nút Xác nhận */}
                  {!msg.isConfirmed && (
                    <button 
                      onClick={() => handleConfirmForm(msg)}
                      disabled={isProcessing}
                      className="mt-4 w-full h-12 bg-[#003fb1] text-white font-bold rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all text-sm"
                    >
                      {isProcessing ? (
                        <span className="material-symbols-outlined ring-animate" style={{ fontSize: "20px" }}>autorenew</span>
                      ) : (
                        <>
                          <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>check_circle</span>
                          Xác nhận lưu Database
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          }
          return null;
        })}

        {/* Loading Indicator for AI typing */}
        {isProcessing && chatHistory[chatHistory.length - 1]?.type === "user" && (
          <div className="flex justify-start">
            <div className="bg-white p-3 rounded-2xl shadow-sm border border-[#e9edff] flex items-center gap-2">
               <div className="w-2 h-2 bg-[#003fb1] rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
               <div className="w-2 h-2 bg-[#003fb1] rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
               <div className="w-2 h-2 bg-[#003fb1] rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
            </div>
          </div>
        )}
      </main>

      {/* Input Box Fixed Bottom */}
      <div className="fixed bottom-0 w-full z-50 bg-white/95 backdrop-blur-2xl shadow-[0_-8px_30px_rgba(20,27,43,0.08)] border-t border-[#f1f3ff]">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="flex-1 relative">
            <input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSendText()}
              placeholder="Nhập vật tư, xuất kho..."
              className="w-full h-14 pl-5 pr-14 bg-[#f1f3ff] rounded-full text-base focus:outline-none focus:ring-2 focus:ring-[#003fb1] text-[#141b2b]"
            />
            <button
              onClick={handleSendText}
              disabled={!textInput.trim() || isProcessing}
              className="absolute right-2 top-2 w-10 h-10 bg-[#003fb1] text-white flex items-center justify-center rounded-full disabled:opacity-50 active:scale-90 transition-transform"
            >
              <span className="material-symbols-outlined" style={{ fontSize: "20px", marginLeft: "2px" }}>send</span>
            </button>
          </div>
          <button className="w-14 h-14 shrink-0 bg-[#e9edff] text-[#003fb1] flex items-center justify-center rounded-full active:scale-90 transition-transform">
            <span className="material-symbols-outlined" style={{ fontSize: "24px" }}>mic</span>
          </button>
        </div>
      </div>
    </div>
  );
}
