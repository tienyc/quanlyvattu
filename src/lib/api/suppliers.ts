import { db } from '../firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  addDoc,
  updateDoc, 
  query,
  where
} from 'firebase/firestore';
import { Supplier } from '@/types';

const COLLECTION_NAME = 'Suppliers';
const suppliersCollection = collection(db, COLLECTION_NAME);

export const supplierApi = {
  // Lấy Danh sách Nhà cung cấp (Bao gồm để coi Công nợ)
  getAll: async (): Promise<Supplier[]> => {
    const snapshot = await getDocs(suppliersCollection);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier));
  },

  // Cập nhật công nợ khi có đặt hàng hoặc thanh toán mới
  updateDebt: async (id: string, additionalPurchase: number, additionalPaid: number): Promise<void> => {
    const docRef = doc(db, COLLECTION_NAME, id);
    // Để an toàn hơn, ta phải lấy Data cũ ra cộng vào, 
    // Nếu app lớn thì có thể dùng runTransaction của Firestore để tránh Async Race/Ghi đè.
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as Supplier;
      await updateDoc(docRef, {
        totalPurchased: data.totalPurchased + additionalPurchase,
        totalPaid: data.totalPaid + additionalPaid,
        currentDebt: data.currentDebt + (additionalPurchase - additionalPaid)
      });
    }
  }
};
