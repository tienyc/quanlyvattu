import {
  doc,
  WriteBatch,
  increment,
  collection,
  getDocs,
  query,
  orderBy,
  setDoc,
  getDoc,
} from "firebase/firestore";
import { SystemEvent, InventoryMovement } from "@/types/schema";
import { db } from "../firebase/config";
import { v4 as uuidv4 } from "uuid";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function invCol(projectId: string, col: string) {
  return collection(db, "projects", projectId, col);
}
function invDoc(projectId: string, col: string, id: string) {
  return doc(db, "projects", projectId, col, id);
}

// ─── Apply Logic ──────────────────────────────────────────────────────────────

/**
 * Xử lý các event liên quan kho:
 * - material_delivery: nhập kho đơn giản (không liên kết đơn hàng)
 * - material_usage:    xuất kho (backward compat)
 * - stock_in:          nhập kho từ đơn hàng purchase_order
 * - stock_out:         xuất kho có hạng mục (thay material_usage)
 */
export function applyInventoryLogic(event: SystemEvent, batch: WriteBatch, projectId: string) {
  const inTypes = ["material_delivery", "stock_in"];
  const outTypes = ["material_usage", "stock_out"];
  const isIn = inTypes.includes(event.event_type);
  const isOut = outTypes.includes(event.event_type);

  if (!isIn && !isOut) return;

  const { material, quantity, unit, supplier, category, order_id } = event.data;
  if (!material || typeof quantity !== "number") return;

  const materialId = material.toLowerCase().trim();
  const changeAmount = isOut ? -Math.abs(quantity) : Math.abs(quantity);
  const now = new Date().toISOString();

  // 1. Cập nhật tồn kho
  const inventoryRef = invDoc(projectId, "inventory", materialId);
  batch.set(
    inventoryRef,
    {
      materialName: material,
      unit: unit ?? "đơn vị",
      quantity: increment(changeAmount),
      lastUpdatedByEvent: event.event_id,
      lastUpdatedAt: now,
    },
    { merge: true }
  );

  // 2. Ghi inventory_movement (audit trail)
  const movementId = uuidv4();
  const movementRef = invDoc(projectId, "inventory_movements", movementId);
  const movement: InventoryMovement = {
    movementId,
    eventId: event.event_id,
    material,
    materialId,
    movementType: isIn ? "in" : "out",
    quantity: Math.abs(quantity),
    unit: unit ?? "đơn vị",
    supplier: supplier ?? null,
    category: category ?? null,
    orderId: order_id ?? null,
    timestamp: event.timestamp,
  };
  batch.set(movementRef, movement);
}

/**
 * Khởi tạo ngưỡng cảnh báo tồn kho thấp cho một loại vật tư.
 */
export async function setLowStockThreshold(
  projectId: string,
  materialId: string,
  threshold: number
): Promise<void> {
  const ref = invDoc(projectId, "inventory", materialId.toLowerCase().trim());
  await setDoc(ref, { lowStockThreshold: threshold }, { merge: true });
}

// ─── Read functions ───────────────────────────────────────────────────────────

export interface InventoryItem {
  id: string;
  materialName: string;
  quantity: number;
  unit: string;
  lowStockThreshold?: number;
  isLowStock?: boolean;
  lastUpdatedAt?: string;
}

/** Tất cả vật tư trong kho, có tính toán isLowStock */
export async function getInventoryItems(projectId: string): Promise<InventoryItem[]> {
  const q = query(invCol(projectId, "inventory"), orderBy("materialName", "asc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    const qty = data.quantity ?? 0;
    const threshold = data.lowStockThreshold ?? 0;
    return {
      id: d.id,
      materialName: data.materialName ?? d.id,
      quantity: qty,
      unit: data.unit ?? "đơn vị",
      lowStockThreshold: threshold,
      isLowStock: threshold > 0 && qty <= threshold,
      lastUpdatedAt: data.lastUpdatedAt ?? "",
    };
  });
}

/** Lịch sử xuất nhập kho gần nhất */
export async function getInventoryMovements(projectId: string, limitCount = 20): Promise<InventoryMovement[]> {
  const q = query(
    invCol(projectId, "inventory_movements"),
    orderBy("timestamp", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.slice(0, limitCount).map((d) => d.data() as InventoryMovement);
}

/**
 * Kiểm tra tồn kho đủ trước khi xuất.
 */
export async function checkOutboundStock(
  projectId: string,
  materialName: string,
  quantity: number
): Promise<{ ok: boolean; message?: string }> {
  const materialId = materialName.toLowerCase().trim();
  const ref = invDoc(projectId, "inventory", materialId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    return { ok: false, message: `"${materialName}" chưa có trong kho.` };
  }
  const currentQty = snap.data().quantity ?? 0;
  if (currentQty < quantity) {
    return {
      ok: false,
      message: `Kho chỉ còn ${currentQty} ${snap.data().unit ?? "đơn vị"} "${materialName}", không đủ để xuất ${quantity}.`,
    };
  }
  return { ok: true };
}
