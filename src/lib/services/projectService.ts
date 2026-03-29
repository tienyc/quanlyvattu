import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  getDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/config";
import type { Project } from "@/types/project";
import { v4 as uuidv4 } from "uuid";

const MIGRATION_MARKER = "migration_v1_done";
const DEFAULT_PROJECT_ID = "nha-quan-7";

// ─── CRUD ─────────────────────────────────────────────────────────────────────

export async function getProjects(): Promise<Project[]> {
  const snap = await getDocs(collection(db, "projects"));
  return snap.docs
    .map((d) => d.data() as Project)
    .filter((p) => p.status !== "archived")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function createProject(
  name: string,
  address?: string,
  color = "#1a56db"
): Promise<Project> {
  const projectId = uuidv4();
  const now = new Date().toISOString();
  const project: Project = {
    projectId,
    name,
    address,
    status: "active",
    color,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(db, "projects", projectId), project);
  return project;
}

export async function archiveProject(projectId: string): Promise<void> {
  await updateDoc(doc(db, "projects", projectId), {
    status: "archived",
    updatedAt: new Date().toISOString(),
  });
}

// ─── Migration: flat collections → sub-collections ───────────────────────────
// Chạy một lần duy nhất; idempotent nếu chạy lại.

const LEGACY_COLLECTIONS = [
  "confirmed_events",
  "parsed_logs",
  "inventory",
  "inventory_movements",
  "purchase_orders",
  "suppliers",
  "budgets",
  "tasks",
  "materials",
];

export async function runMigrationIfNeeded(): Promise<void> {
  // Kiểm tra migration marker
  const markerRef = doc(db, "meta", MIGRATION_MARKER);
  const markerSnap = await getDoc(markerRef);
  if (markerSnap.exists()) return; // Đã migration rồi

  // Tạo project mặc định "Nhà Quận 7"
  const projectRef = doc(db, "projects", DEFAULT_PROJECT_ID);
  const projectSnap = await getDoc(projectRef);
  if (!projectSnap.exists()) {
    const now = new Date().toISOString();
    await setDoc(projectRef, {
      projectId: DEFAULT_PROJECT_ID,
      name: "Nhà Quận 7",
      status: "active",
      color: "#1a56db",
      createdAt: now,
      updatedAt: now,
    } as Project);
  }

  // Copy từng collection vào sub-collection
  for (const collName of LEGACY_COLLECTIONS) {
    const srcSnap = await getDocs(collection(db, collName));
    if (srcSnap.empty) continue;

    // Dùng batch ghi (max 500 ops mỗi batch)
    const chunks: typeof srcSnap.docs[] = [];
    for (let i = 0; i < srcSnap.docs.length; i += 400) {
      chunks.push(srcSnap.docs.slice(i, i + 400));
    }

    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const d of chunk) {
        const destRef = doc(
          db,
          "projects",
          DEFAULT_PROJECT_ID,
          collName,
          d.id
        );
        batch.set(destRef, d.data(), { merge: true });
      }
      await batch.commit();
    }
  }

  // Copy finance/overview sub-document
  const financeSnap = await getDoc(doc(db, "finance", "overview"));
  if (financeSnap.exists()) {
    await setDoc(
      doc(db, "projects", DEFAULT_PROJECT_ID, "finance", "overview"),
      financeSnap.data(),
      { merge: true }
    );
  }

  // Copy settings/project sub-document
  const settingsSnap = await getDoc(doc(db, "settings", "project"));
  if (settingsSnap.exists()) {
    await setDoc(
      doc(db, "projects", DEFAULT_PROJECT_ID, "settings", "project"),
      settingsSnap.data(),
      { merge: true }
    );
  }

  // Đánh dấu migration đã xong
  await setDoc(markerRef, { done: true, migratedAt: new Date().toISOString() });
}
