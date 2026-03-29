import { db } from '../firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc,
  query,
  where
} from 'firebase/firestore';
import { Material } from '@/types';

const COLLECTION_NAME = 'Materials';
const materialsCollection = collection(db, COLLECTION_NAME);

export const materialApi = {
  // Lấy toàn bộ danh sách Vật tư
  getAll: async (): Promise<Material[]> => {
    const snapshot = await getDocs(materialsCollection);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Material));
  },

  // Lấy danh sách Vật tư đang bị báo động (Sắp hết tồn kho)
  getAlerts: async (): Promise<Material[]> => {
    // Lưu ý: So sánh Field trong Firestore cần thêm index hoặc xử lý client-side.
    // Dưới đây giả lập filter những mặt hàng cạn kiệt (còn <= mức cảnh báo)
    const snapshot = await getDocs(materialsCollection);
    const materials = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Material));
    return materials.filter(m => m.currentInventory <= m.minStockAlert);
  },

  // Lấy chi tiết 1 vật tư theo ID
  getById: async (id: string): Promise<Material | null> => {
    const docRef = doc(db, COLLECTION_NAME, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() } as Material;
    }
    return null;
  },

  // Thêm mới 1 vật tư
  create: async (data: Omit<Material, 'id'>): Promise<string> => {
    const docRef = await addDoc(materialsCollection, data);
    return docRef.id;
  },

  // Cập nhật thông tin vật tư
  update: async (id: string, data: Partial<Omit<Material, 'id'>>): Promise<void> => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, data);
  },

  // Xóa vật tư
  delete: async (id: string): Promise<void> => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await deleteDoc(docRef);
  }
};
