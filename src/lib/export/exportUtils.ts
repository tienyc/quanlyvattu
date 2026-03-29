/**
 * Export utilities — chạy hoàn toàn client-side, không cần server.
 * Dùng dynamic import để lazy-load xlsx/jspdf, tránh tăng bundle size.
 */

import type { InventoryItem } from "@/lib/services/inventoryService";
import type { SupplierDebtItem, BudgetItem } from "@/types/schema";
import type { SupplierTransaction } from "@/lib/services/financeService";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function today() {
  return new Date().toLocaleDateString("vi-VN").replace(/\//g, "-");
}

function fmtVND(n: number) {
  return n.toLocaleString("vi-VN");
}

function slug(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

// ─── Excel exports ─────────────────────────────────────────────────────────────

/** Xuất tồn kho sang Excel */
export async function exportInventoryToExcel(
  items: InventoryItem[],
  projectName: string
): Promise<void> {
  const XLSX = await import("xlsx");

  const rows = items.map((item, i) => ({
    "STT": i + 1,
    "Tên vật tư": item.materialName,
    "Tồn kho": item.quantity,
    "Đơn vị": item.unit,
    "Ngưỡng cảnh báo": item.lowStockThreshold ?? 0,
    "Trạng thái": item.isLowStock ? "⚠ Sắp hết" : "Bình thường",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 5 }, { wch: 30 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 14 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Tồn kho");
  XLSX.writeFile(wb, `ton-kho_${slug(projectName)}_${today()}.xlsx`);
}

/** Xuất tài chính sang Excel (3 sheets) */
export async function exportFinanceToExcel(
  overview: { total_spent: number; total_debt: number; total_income: number },
  suppliers: SupplierDebtItem[],
  budgets: BudgetItem[],
  projectName: string
): Promise<void> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  // Sheet 1: Tổng quan
  const overviewRows = [
    { "Chỉ tiêu": "Tổng chi tiêu", "Giá trị (VNĐ)": fmtVND(overview.total_spent) },
    { "Chỉ tiêu": "Công nợ hiện tại", "Giá trị (VNĐ)": fmtVND(overview.total_debt) },
    { "Chỉ tiêu": "Thu nhập", "Giá trị (VNĐ)": fmtVND(overview.total_income) },
  ];
  const ws1 = XLSX.utils.json_to_sheet(overviewRows);
  ws1["!cols"] = [{ wch: 22 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, ws1, "Tổng quan");

  // Sheet 2: Nhà cung cấp
  const supplierRows = suppliers.map((s, i) => ({
    "STT": i + 1,
    "Nhà cung cấp": s.companyName,
    "Đã mua (VNĐ)": fmtVND(s.total_billed),
    "Đã trả (VNĐ)": fmtVND(s.total_paid),
    "Còn nợ (VNĐ)": fmtVND(s.debt),
  }));
  const ws2 = XLSX.utils.json_to_sheet(supplierRows);
  ws2["!cols"] = [{ wch: 5 }, { wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Nhà cung cấp");

  // Sheet 3: Ngân sách hạng mục
  const budgetRows = budgets.map((b, i) => ({
    "STT": i + 1,
    "Hạng mục": b.categoryName,
    "Ngân sách (VNĐ)": fmtVND(b.allocated_budget),
    "Đã chi (VNĐ)": fmtVND(b.total_spent),
    "Còn lại (VNĐ)": fmtVND(b.remaining),
    "% Đã dùng": b.allocated_budget > 0
      ? `${Math.round((b.total_spent / b.allocated_budget) * 100)}%`
      : "—",
  }));
  const ws3 = XLSX.utils.json_to_sheet(budgetRows);
  ws3["!cols"] = [{ wch: 5 }, { wch: 24 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws3, "Ngân sách");

  XLSX.writeFile(wb, `tai-chinh_${slug(projectName)}_${today()}.xlsx`);
}

/** Xuất sổ giao dịch sang Excel */
export async function exportTransactionsToExcel(
  transactions: SupplierTransaction[],
  projectName: string
): Promise<void> {
  const XLSX = await import("xlsx");

  const EVENT_LABELS: Record<string, string> = {
    material_purchase: "Mua hàng",
    purchase_order: "Đặt hàng",
    stock_in: "Nhập kho",
    payment: "Trả nợ",
    deposit: "Cọc tiền",
    expense: "Chi phí",
    income: "Thu nhập",
  };

  const rows = transactions.map((tx, i) => ({
    "STT": i + 1,
    "Ngày": new Date(tx.timestamp).toLocaleDateString("vi-VN"),
    "Loại": EVENT_LABELS[tx.event_type] ?? tx.event_type,
    "Nhà CC / Đối tác": tx.supplier,
    "Vật tư": tx.material ?? "—",
    "Số lượng": tx.quantity ?? "—",
    "Đơn vị": tx.unit ?? "—",
    "Tổng tiền (VNĐ)": tx.total_amount ? fmtVND(tx.total_amount) : "—",
    "Đã trả (VNĐ)": tx.paid_amount ? fmtVND(tx.paid_amount) : "—",
    "Ghi chú": tx.notes ?? "",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 5 }, { wch: 12 }, { wch: 12 }, { wch: 24 },
    { wch: 20 }, { wch: 10 }, { wch: 10 }, { wch: 18 }, { wch: 16 }, { wch: 24 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sổ giao dịch");
  XLSX.writeFile(wb, `so-giao-dich_${slug(projectName)}_${today()}.xlsx`);
}

// ─── PDF exports ───────────────────────────────────────────────────────────────

/** Xuất tồn kho sang PDF */
export async function exportInventoryToPDF(
  items: InventoryItem[],
  projectName: string
): Promise<void> {
  const { default: jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Header
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("BAO CAO TON KHO", 14, 18);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`Du an: ${projectName}`, 14, 26);
  doc.text(`Ngay xuat: ${new Date().toLocaleDateString("vi-VN")}`, 14, 32);
  doc.setDrawColor(200, 200, 200);
  doc.line(14, 36, 196, 36);

  autoTable(doc, {
    startY: 40,
    head: [["STT", "Ten vat tu", "Ton kho", "Don vi", "Nguong CB", "Trang thai"]],
    body: items.map((item, i) => [
      i + 1,
      item.materialName,
      item.quantity,
      item.unit,
      item.lowStockThreshold ?? 0,
      item.isLowStock ? "Sap het" : "Binh thuong",
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [26, 86, 219], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 255] },
    columnStyles: {
      0: { cellWidth: 12 },
      2: { cellWidth: 20, halign: "right" },
      3: { cellWidth: 18 },
      4: { cellWidth: 22, halign: "right" },
      5: { cellWidth: 28 },
    },
  });

  doc.save(`ton-kho_${slug(projectName)}_${today()}.pdf`);
}

/** Xuất báo cáo tài chính sang PDF */
export async function exportFinanceToPDF(
  overview: { total_spent: number; total_debt: number; total_income: number },
  suppliers: SupplierDebtItem[],
  budgets: BudgetItem[],
  projectName: string
): Promise<void> {
  const { default: jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  let y = 18;

  // Title
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("BAO CAO TAI CHINH", 14, y); y += 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Du an: ${projectName}  |  Ngay: ${new Date().toLocaleDateString("vi-VN")}`, 14, y); y += 8;
  doc.setDrawColor(200, 200, 200);
  doc.line(14, y, 196, y); y += 6;

  // Summary block
  doc.setFillColor(233, 237, 255);
  doc.roundedRect(14, y, 55, 18, 3, 3, "F");
  doc.roundedRect(75, y, 55, 18, 3, 3, "F");
  doc.roundedRect(136, y, 55, 18, 3, 3, "F");
  doc.setFontSize(8);
  doc.setTextColor(67, 70, 84);
  doc.text("Tong chi tieu", 17, y + 5);
  doc.text("Cong no", 78, y + 5);
  doc.text("Thu nhap", 139, y + 5);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(0, 63, 177);
  doc.text(fmtVND(overview.total_spent), 17, y + 13);
  doc.setTextColor(186, 26, 26);
  doc.text(fmtVND(overview.total_debt), 78, y + 13);
  doc.setTextColor(22, 163, 74);
  doc.text(fmtVND(overview.total_income), 139, y + 13);
  doc.setTextColor(0, 0, 0);
  y += 26;

  // Suppliers table
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Nha cung cap", 14, y); y += 4;
  autoTable(doc, {
    startY: y,
    head: [["STT", "Nha cung cap", "Da mua (VND)", "Da tra (VND)", "Con no (VND)"]],
    body: suppliers.map((s, i) => [i + 1, s.companyName, fmtVND(s.total_billed), fmtVND(s.total_paid), fmtVND(s.debt)]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [26, 86, 219], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 255] },
    columnStyles: { 0: { cellWidth: 12 }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
  });

  // Budget table on next page if needed
  const finalY = (doc as any).lastAutoTable?.finalY ?? y + 30;
  const remainingSpace = doc.internal.pageSize.height - finalY - 20;
  if (remainingSpace < 40) {
    doc.addPage();
    y = 18;
  } else {
    y = finalY + 10;
  }

  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Ngan sach hang muc", 14, y); y += 4;
  autoTable(doc, {
    startY: y,
    head: [["STT", "Hang muc", "Ngan sach (VND)", "Da chi (VND)", "Con lai (VND)", "%"]],
    body: budgets.map((b, i) => [
      i + 1, b.categoryName,
      fmtVND(b.allocated_budget), fmtVND(b.total_spent), fmtVND(b.remaining),
      b.allocated_budget > 0 ? `${Math.round((b.total_spent / b.allocated_budget) * 100)}%` : "—",
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [124, 58, 237], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 255] },
    columnStyles: { 0: { cellWidth: 12 }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { cellWidth: 14, halign: "right" } },
  });

  doc.save(`tai-chinh_${slug(projectName)}_${today()}.pdf`);
}
