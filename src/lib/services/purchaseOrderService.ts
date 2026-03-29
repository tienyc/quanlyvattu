import {
  doc,
  collection,
  getDocs,
  query,
  orderBy,
  where,
  WriteBatch,
  increment,
  updateDoc,
} from "firebase/firestore";
import { SystemEvent, PurchaseOrderItem, OrderStatus } from "@/types/schema";
import { db } from "../firebase/config";

function pDoc(projectId: string, ...segments: string[]) {
  return doc(db, "projects", projectId, ...segments);
}
function pCol(projectId: string, col: string) {
  return collection(db, "projects", projectId, col);
}

// ─── Apply Logic ──────────────────────────────────────────────────────────────

export function applyPurchaseOrderLogic(event: SystemEvent, batch: WriteBatch, projectId: string) {
  if (event.event_type !== "purchase_order") return;

  const {
    material, quantity, unit, unit_price, total_amount, paid_amount,
    supplier, category, expected_date, notes,
  } = event.data;

  if (!material || !quantity || !supplier) return;

  const supplierId = supplier.toLowerCase().trim();
  const materialId = material.toLowerCase().trim();
  const orderedQty = Math.abs(quantity);
  const unitPrice = unit_price ?? 0;
  const totalAmt = total_amount ?? unitPrice * orderedQty;
  const paidAmt = paid_amount ?? 0;

  const orderRef = pDoc(projectId, "purchase_orders", event.event_id);
  const now = new Date().toISOString();

  batch.set(orderRef, {
    orderId: event.event_id,
    supplierName: supplier,
    supplierId,
    material,
    materialId,
    orderedQty,
    unit: unit ?? "đơn vị",
    unitPrice,
    totalAmount: totalAmt,
    paidAmount: paidAmt,
    receivedQty: 0,
    pendingQty: orderedQty,
    status: "pending" as OrderStatus,
    category: category ?? null,
    expectedDate: expected_date ?? null,
    notes: notes ?? null,
    createdByEvent: event.event_id,
    orderDate: event.timestamp.split("T")[0],
    updatedAt: now,
  });
}

export async function updateOrderOnStockIn(
  projectId: string,
  orderId: string,
  receivedQty: number
): Promise<void> {
  const orderRef = pDoc(projectId, "purchase_orders", orderId);
  const snap = await import("firebase/firestore").then(({ getDoc }) => getDoc(orderRef));
  if (!snap.exists()) return;

  const data = snap.data() as PurchaseOrderItem;
  const newReceived = (data.receivedQty ?? 0) + receivedQty;
  const newPending = Math.max(0, data.orderedQty - newReceived);
  const newStatus: OrderStatus =
    newReceived <= 0 ? "pending"
    : newReceived < data.orderedQty ? "partial"
    : "complete";

  await updateDoc(orderRef, {
    receivedQty: increment(receivedQty),
    pendingQty: newPending,
    status: newStatus,
    updatedAt: new Date().toISOString(),
  });
}

// ─── Read functions ───────────────────────────────────────────────────────────

export async function getPurchaseOrders(projectId: string): Promise<PurchaseOrderItem[]> {
  const q = query(pCol(projectId, "purchase_orders"), orderBy("orderDate", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as PurchaseOrderItem);
}

export async function getPendingOrders(projectId: string): Promise<PurchaseOrderItem[]> {
  const q = query(
    pCol(projectId, "purchase_orders"),
    where("status", "in", ["pending", "partial"]),
    orderBy("orderDate", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as PurchaseOrderItem);
}

export async function getPendingOrdersCount(projectId: string): Promise<number> {
  const orders = await getPendingOrders(projectId);
  return orders.length;
}
