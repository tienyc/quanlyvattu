import {
  collection, doc, getDoc, getDocs,
  setDoc, deleteDoc,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { CategoryItem, MaterialMaster } from "@/types/schema";

function pDoc(projectId: string, ...segments: string[]) {
  return doc(db, "projects", projectId, ...segments);
}
function pCol(projectId: string, col: string) {
  return collection(db, "projects", projectId, col);
}

// ─── Categories ──────────────────────────────────────────────────────────────

export async function getCategories(projectId: string): Promise<CategoryItem[]> {
  const snap = await getDoc(pDoc(projectId, "settings", "project"));
  if (!snap.exists()) return [];
  return (snap.data().categories as CategoryItem[]) ?? [];
}

export async function saveCategories(projectId: string, cats: CategoryItem[]): Promise<void> {
  await setDoc(pDoc(projectId, "settings", "project"), { categories: cats }, { merge: true });
}

// ─── Materials Master ─────────────────────────────────────────────────────────

export async function getMaterials(projectId: string): Promise<MaterialMaster[]> {
  const snap = await getDocs(pCol(projectId, "materials"));
  return snap.docs.map((d) => d.data() as MaterialMaster);
}

export async function saveMaterial(projectId: string, m: MaterialMaster): Promise<void> {
  await setDoc(pDoc(projectId, "materials", m.materialId), m);
}

export async function deleteMaterial(projectId: string, materialId: string): Promise<void> {
  await deleteDoc(pDoc(projectId, "materials", materialId));
}

export async function seedDefaultCategories(projectId: string): Promise<void> {
  const defaults: CategoryItem[] = [
    { id: "mong",       name: "Móng" },
    { id: "cot_dam",    name: "Cột & Dầm" },
    { id: "san",        name: "Sàn" },
    { id: "tuong",      name: "Tường" },
    { id: "mai",        name: "Mái" },
    { id: "hoan_thien", name: "Hoàn thiện" },
    { id: "san_vuon",   name: "Sân vườn" },
  ];
  await setDoc(pDoc(projectId, "settings", "project"), { categories: defaults }, { merge: true });
}

// ─── Match helpers ─────────────────────────────────────────────────────────────

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, "")
    .trim();
}

export function findMaterialMatch(
  input: string,
  materials: MaterialMaster[]
): MaterialMaster | null {
  if (!input) return null;
  const norm = normalize(input);
  for (const m of materials) {
    if (normalize(m.name) === norm) return m;
    if (m.aliases.some((a) => normalize(a) === norm)) return m;
  }
  for (const m of materials) {
    if (normalize(m.name).includes(norm) || norm.includes(normalize(m.name))) return m;
  }
  return null;
}

export function getSupplierNames(materials: MaterialMaster[]): string[] {
  const seen = new Set<string>();
  return materials
    .filter((m) => m.supplierName && !seen.has(m.supplierName) && seen.add(m.supplierName))
    .map((m) => m.supplierName);
}
