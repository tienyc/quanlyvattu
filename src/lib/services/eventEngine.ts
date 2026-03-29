import { doc, writeBatch } from "firebase/firestore";
import { SystemEvent } from "@/types/schema";
import { db } from "../firebase/config";
import { applyInventoryLogic, checkOutboundStock } from "./inventoryService";
import { applyFinanceLogic } from "./financeService";
import { applyTaskLogic } from "./taskService";
import { applyPurchaseOrderLogic, updateOrderOnStockIn } from "./purchaseOrderService";

/**
 * Trung tâm xử lý sự kiện.
 * Mọi domain logic đều đi qua đây — không ghi DB trực tiếp từ UI.
 *
 * Flow: pending_review → confirmed → side effects (inventory, finance, task, order)
 */
export async function confirmSystemEvent(event: SystemEvent, projectId: string): Promise<void> {
  const confirmedEvent: SystemEvent = { ...event, status: "confirmed" };

  // Pre-validate: kiểm tra tồn kho đủ trước khi xuất
  if (
    (confirmedEvent.event_type === "stock_out" || confirmedEvent.event_type === "material_usage") &&
    confirmedEvent.data.material &&
    confirmedEvent.data.quantity
  ) {
    const check = await checkOutboundStock(
      projectId,
      confirmedEvent.data.material,
      Math.abs(confirmedEvent.data.quantity)
    );
    if (!check.ok) throw new Error(check.message);
  }

  const batch = writeBatch(db);

  // 1. Log confirmed event
  const confirmedRef = doc(db, "projects", projectId, "confirmed_events", event.event_id);
  batch.set(confirmedRef, confirmedEvent);

  // 2. Đánh dấu parsed_log đã xử lý
  const parsedRef = doc(db, "projects", projectId, "parsed_logs", event.event_id);
  batch.set(parsedRef, { status: "confirmed" }, { merge: true });

  // 3. Domain Logic Routes
  applyInventoryLogic(confirmedEvent, batch, projectId);
  applyFinanceLogic(confirmedEvent, batch, projectId);
  applyPurchaseOrderLogic(confirmedEvent, batch, projectId);
  applyTaskLogic(confirmedEvent, batch, projectId);

  // 4. Commit batch atomically
  await batch.commit();

  // 5. Post-commit: cập nhật receivedQty trên purchase_order nếu là stock_in
  if (confirmedEvent.event_type === "stock_in" && confirmedEvent.data.order_id) {
    await updateOrderOnStockIn(
      projectId,
      confirmedEvent.data.order_id,
      Math.abs(confirmedEvent.data.quantity ?? 0)
    );
  }
}
