import { collection, doc, getDoc, getDocs, query, orderBy, limit, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { TaskItem, PurchaseOrderItem } from "@/types/schema";

function pDoc(projectId: string, ...segments: string[]) {
  return doc(db, "projects", projectId, ...segments);
}
function pCol(projectId: string, col: string) {
  return collection(db, "projects", projectId, col);
}

export interface RecentActivity {
  event_id: string;
  event_type: string;
  material: string | null;
  quantity: number | null;
  unit: string | null;
  supplier: string | null;
  task_name: string | null;
  timestamp: string;
}

export interface DashboardData {
  total_spent: number;
  total_debt: number;
  total_income: number;
  inventoryCount: number;
  upcomingTasks: TaskItem[];
  pendingOrders: PurchaseOrderItem[];
  recentActivities: RecentActivity[];
}

export async function getDashboardData(projectId: string): Promise<DashboardData> {
  const [overviewSnap, inventorySnap, tasksSnap, pendingOrdersSnap, activitiesSnap] = await Promise.all([
    getDoc(pDoc(projectId, "finance", "overview")),
    getDocs(pCol(projectId, "inventory")),
    getDocs(query(pCol(projectId, "tasks"), orderBy("target_date", "asc"))),
    getDocs(query(
      pCol(projectId, "purchase_orders"),
      where("status", "in", ["pending", "partial"]),
      orderBy("orderDate", "desc")
    )),
    getDocs(query(
      pCol(projectId, "confirmed_events"),
      orderBy("timestamp", "desc"),
      limit(5)
    )),
  ]);

  const overview = overviewSnap.exists() ? overviewSnap.data() : {};

  const upcomingTasks = tasksSnap.docs
    .map((d) => d.data() as TaskItem)
    .filter((t) => t.status === "pending")
    .slice(0, 3);

  const pendingOrders = pendingOrdersSnap.docs
    .map((d) => d.data() as PurchaseOrderItem)
    .slice(0, 3);

  const recentActivities: RecentActivity[] = activitiesSnap.docs.map((d) => {
    const ev = d.data();
    return {
      event_id: ev.event_id ?? d.id,
      event_type: ev.event_type ?? "unknown",
      material: ev.data?.material ?? null,
      quantity: ev.data?.quantity ?? ev.data?.amount ?? null,
      unit: ev.data?.unit || (ev.event_type === "expense" || ev.event_type === "income" ? "VNĐ" : null),
      supplier: ev.data?.supplier ?? ev.data?.payee_name ?? null,
      task_name: ev.data?.task_name ?? ev.data?.usage_target ?? null,
      timestamp: ev.timestamp ?? "",
    };
  });

  return {
    total_spent: (overview.total_spent as number) ?? 0,
    total_debt: (overview.total_debt as number) ?? 0,
    total_income: (overview.total_income as number) ?? 0,
    inventoryCount: inventorySnap.size,
    upcomingTasks,
    pendingOrders,
    recentActivities,
  };
}
