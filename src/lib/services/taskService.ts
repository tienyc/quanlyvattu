import {
  doc,
  collection,
  getDocs,
  query,
  orderBy,
  where,
  updateDoc,
  WriteBatch,
  getDoc,
} from "firebase/firestore";
import { SystemEvent, TaskItem } from "@/types/schema";
import { db } from "../firebase/config";

function pDoc(projectId: string, ...segments: string[]) {
  return doc(db, "projects", projectId, ...segments);
}
function pCol(projectId: string, col: string) {
  return collection(db, "projects", projectId, col);
}

export function applyTaskLogic(event: SystemEvent, batch: WriteBatch, projectId: string) {
  if (event.event_type !== "task_schedule") return;

  const { task_name, category, target_date, notes, material, quantity, unit } = event.data;
  const label = task_name || notes || material || "Nhắc nhở";

  const taskRef = pDoc(projectId, "tasks", event.event_id);
  batch.set(taskRef, {
    taskId: event.event_id,
    event_id: event.event_id,
    task_name: label,
    category: category ?? null,
    target_date: target_date ?? new Date().toISOString().split("T")[0],
    notes: notes ?? null,
    material: material ?? null,
    quantity: quantity ?? null,
    unit: unit ?? null,
    status: "pending",
    created_at: event.timestamp,
    updated_at: event.timestamp,
  });
}

export async function getUpcomingTasks(projectId: string, limitCount = 10): Promise<TaskItem[]> {
  const q = query(
    pCol(projectId, "tasks"),
    where("status", "==", "pending"),
    orderBy("target_date", "asc")
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.slice(0, limitCount).map((d) => d.data() as TaskItem);
}

export async function getAllTasks(projectId: string): Promise<TaskItem[]> {
  const q = query(pCol(projectId, "tasks"), orderBy("target_date", "asc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data() as TaskItem);
}

export async function markTaskDone(projectId: string, taskId: string): Promise<void> {
  const taskRef = pDoc(projectId, "tasks", taskId);
  await updateDoc(taskRef, {
    status: "done",
    updated_at: new Date().toISOString(),
  });
}

export async function checkInventoryForTask(
  projectId: string,
  task: TaskItem
): Promise<{ sufficient: boolean; currentQty: number; requiredQty: number }> {
  if (!task.material || task.quantity == null) {
    return { sufficient: true, currentQty: 0, requiredQty: 0 };
  }
  const inventoryId = task.material.toLowerCase().trim();
  const inventoryRef = pDoc(projectId, "inventory", inventoryId);
  const snap = await getDoc(inventoryRef);
  const currentQty = snap.exists() ? (snap.data().quantity as number) ?? 0 : 0;
  return {
    sufficient: currentQty >= task.quantity,
    currentQty,
    requiredQty: task.quantity,
  };
}
