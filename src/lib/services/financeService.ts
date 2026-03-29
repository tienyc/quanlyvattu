import { doc, WriteBatch, increment, getDoc, collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { SystemEvent, SupplierDebtItem, BudgetItem } from "@/types/schema";
import { db } from "../firebase/config";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pDoc(projectId: string, ...segments: string[]) {
  return doc(db, "projects", projectId, ...segments);
}
function pCol(projectId: string, col: string) {
  return collection(db, "projects", projectId, col);
}

// ─── Apply Logic ──────────────────────────────────────────────────────────────

/**
 * Cập nhật tài chính atomically bên trong một Firestore Batch.
 */
export function applyFinanceLogic(event: SystemEvent, batch: WriteBatch, projectId: string) {
  const eventTypes = ["material_purchase", "purchase_order", "budget_set", "payment", "deposit", "expense", "income"];
  if (!eventTypes.includes(event.event_type)) return;

  const { price, total_amount, paid_amount, supplier, task_name, category, amount } = event.data;

  // --- Đặt hàng / mua hàng ---
  if (event.event_type === "material_purchase" || event.event_type === "purchase_order") {
    const billedAmount = total_amount ?? price ?? 0;
    if (!billedAmount) return;

    const overviewRef = pDoc(projectId, "finance", "overview");
    batch.set(
      overviewRef,
      {
        total_spent: increment(billedAmount),
        total_debt: increment(billedAmount),
        lastUpdatedByEvent: event.event_id,
        lastUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    if (supplier) {
      const supplierId = supplier.toLowerCase().trim();
      const supplierRef = pDoc(projectId, "suppliers", supplierId);
      batch.set(
        supplierRef,
        {
          companyName: supplier,
          total_billed: increment(billedAmount),
          total_paid: increment(0),
          lastUpdatedByEvent: event.event_id,
          lastUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }

    if (paid_amount && paid_amount > 0 && supplier) {
      const supplierId = supplier.toLowerCase().trim();
      const supplierRef = pDoc(projectId, "suppliers", supplierId);
      const overviewRef2 = pDoc(projectId, "finance", "overview");
      batch.set(supplierRef, { total_paid: increment(paid_amount) }, { merge: true });
      batch.set(overviewRef2, { total_debt: increment(-paid_amount) }, { merge: true });
    }

    const categoryKey = category || task_name;
    if (categoryKey) {
      const budgetRef = pDoc(projectId, "budgets", categoryKey.toLowerCase().trim());
      batch.set(
        budgetRef,
        {
          categoryName: categoryKey,
          total_spent: increment(billedAmount),
          lastUpdatedByEvent: event.event_id,
          lastUpdatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }
  }

  // --- Thanh toán / cọc ---
  if (event.event_type === "payment" || event.event_type === "deposit") {
    const amt = paid_amount ?? price ?? 0;
    if (!amt || !supplier) return;

    const supplierId = supplier.toLowerCase().trim();
    const supplierRef = pDoc(projectId, "suppliers", supplierId);
    const supplierUpdate: Record<string, unknown> = {
      companyName: supplier,
      total_paid: increment(amt),
      lastUpdatedByEvent: event.event_id,
      lastUpdatedAt: new Date().toISOString(),
    };
    if (event.event_type === "deposit") {
      supplierUpdate.total_deposit = increment(amt);
    }
    batch.set(supplierRef, supplierUpdate, { merge: true });

    const overviewRef = pDoc(projectId, "finance", "overview");
    batch.set(
      overviewRef,
      {
        total_debt: increment(-amt),
        lastUpdatedByEvent: event.event_id,
        lastUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }

  // --- Đặt ngân sách ---
  if (event.event_type === "budget_set") {
    const budgetAmount = price ?? total_amount ?? 0;
    const categoryKey = category || task_name;
    if (!budgetAmount || !categoryKey) return;

    const budgetRef = pDoc(projectId, "budgets", categoryKey.toLowerCase().trim());
    batch.set(
      budgetRef,
      {
        categoryName: categoryKey,
        allocated_budget: budgetAmount,
        total_spent: increment(0),
        lastUpdatedByEvent: event.event_id,
        lastUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }

  // --- Chi phí phi vật tư ---
  if (event.event_type === "expense") {
    const expenseAmount = amount ?? paid_amount ?? total_amount ?? 0;
    if (!expenseAmount) return;

    const overviewRef = pDoc(projectId, "finance", "overview");
    batch.set(
      overviewRef,
      {
        total_spent: increment(expenseAmount),
        lastUpdatedByEvent: event.event_id,
        lastUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const categoryKey = category || task_name || "Khác";
    const budgetRef = pDoc(projectId, "budgets", categoryKey.toLowerCase().trim());
    batch.set(
      budgetRef,
      {
        categoryName: categoryKey,
        total_spent: increment(expenseAmount),
        lastUpdatedByEvent: event.event_id,
        lastUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }

  // --- Thu nhập ---
  if (event.event_type === "income") {
    const incomeAmount = amount ?? paid_amount ?? total_amount ?? 0;
    if (!incomeAmount) return;

    const overviewRef = pDoc(projectId, "finance", "overview");
    batch.set(
      overviewRef,
      {
        total_income: increment(incomeAmount),
        lastUpdatedByEvent: event.event_id,
        lastUpdatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }
}

// ─── Read functions ───────────────────────────────────────────────────────────

/** Tổng quan tài chính: chi tiêu, nợ, thu nhập */
export async function getFinanceOverview(projectId: string) {
  const financeRef = pDoc(projectId, "finance", "overview");
  const snap = await getDoc(financeRef);
  if (snap.exists()) {
    const data = snap.data();
    return {
      total_spent: data.total_spent ?? 0,
      total_debt: data.total_debt ?? 0,
      total_income: data.total_income ?? 0,
      lastUpdatedAt: data.lastUpdatedAt ?? new Date().toISOString(),
    };
  }
  return { total_spent: 0, total_debt: 0, total_income: 0, lastUpdatedAt: new Date().toISOString() };
}

/** Danh sách nhà cung cấp kèm nợ tính toán */
export async function getSuppliersWithDebt(projectId: string): Promise<SupplierDebtItem[]> {
  const q = query(pCol(projectId, "suppliers"), orderBy("total_billed", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    const total_billed = data.total_billed ?? 0;
    const total_paid = data.total_paid ?? 0;
    const total_deposit = data.total_deposit ?? 0;
    return {
      id: d.id,
      companyName: data.companyName ?? d.id,
      total_billed,
      total_paid,
      total_deposit,
      debt: Math.max(0, total_billed - total_paid),
      overpaid: Math.max(0, total_paid - total_billed),
      lastUpdatedAt: data.lastUpdatedAt ?? "",
    };
  });
}

/** Danh sách hạng mục ngân sách với chi tiêu thực tế */
export async function getBudgetsWithSpend(projectId: string): Promise<BudgetItem[]> {
  const q = query(pCol(projectId, "budgets"), orderBy("allocated_budget", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    const allocated = data.allocated_budget ?? 0;
    const spent = data.total_spent ?? 0;
    return {
      id: d.id,
      categoryName: data.categoryName ?? data.taskName ?? d.id,
      allocated_budget: allocated,
      total_spent: spent,
      remaining: allocated - spent,
    };
  });
}

/** Backward-compat alias */
export async function getSuppliersStatus(projectId: string) {
  return getSuppliersWithDebt(projectId);
}

export interface SupplierTransaction {
  event_id: string;
  event_type: string;
  supplier: string;
  material: string | null;
  quantity: number | null;
  unit: string | null;
  total_amount: number | null;
  paid_amount: number | null;
  timestamp: string;
  notes: string | null;
}

/** Lịch sử giao dịch của một nhà cung cấp */
export async function getSupplierTransactions(
  projectId: string,
  supplierName: string
): Promise<SupplierTransaction[]> {
  const q = query(pCol(projectId, "confirmed_events"), orderBy("timestamp", "desc"), limit(100));
  const snap = await getDocs(q);
  const normalized = supplierName.toLowerCase().trim();
  return snap.docs
    .map((d) => {
      const ev = d.data();
      return {
        event_id: ev.event_id ?? d.id,
        event_type: ev.event_type ?? "unknown",
        supplier: (ev.data?.supplier ?? "") as string,
        material: ev.data?.material ?? null,
        quantity: ev.data?.quantity ?? null,
        unit: ev.data?.unit ?? null,
        total_amount: ev.data?.total_amount ?? null,
        paid_amount: ev.data?.paid_amount ?? null,
        timestamp: ev.timestamp ?? "",
        notes: ev.data?.notes ?? null,
      };
    })
    .filter(
      (e) =>
        e.supplier.toLowerCase().trim() === normalized &&
        ["material_purchase", "purchase_order", "payment", "deposit", "stock_in"].includes(e.event_type)
    );
}

/** Lịch sử toàn bộ giao dịch tài chính (Sổ quỹ) */
export async function getAllTransactions(
  projectId: string,
  limitCount = 200
): Promise<SupplierTransaction[]> {
  const q = query(pCol(projectId, "confirmed_events"), orderBy("timestamp", "desc"), limit(limitCount));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const ev = d.data();
      return {
        event_id: ev.event_id ?? d.id,
        event_type: ev.event_type ?? "unknown",
        supplier: (ev.data?.supplier ?? ev.data?.payee_name ?? "") as string,
        material: ev.data?.material ?? null,
        quantity: ev.data?.quantity ?? null,
        unit: ev.data?.unit ?? null,
        total_amount: ev.data?.total_amount ?? ev.data?.amount ?? null,
        paid_amount: ev.data?.paid_amount ?? ev.data?.amount ?? null,
        timestamp: ev.timestamp ?? "",
        notes: ev.data?.notes ?? null,
      };
    })
    .filter((e) =>
      ["material_purchase", "purchase_order", "payment", "deposit", "stock_in", "expense", "income"].includes(
        e.event_type
      )
    );
}
