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
import { Order } from '@/types';

const COLLECTION_NAME = 'Orders';
const ordersCollection = collection(db, COLLECTION_NAME);

export const orderApi = {
  // Lấy tất cả Đơn Hàng / Đặt Cọc
  getAll: async (): Promise<Order[]> => {
    const snapshot = await getDocs(ordersCollection);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
  },

  // Lấy đơn hàng đang "ongoing" (chưa giao đủ)
  getOngoing: async (): Promise<Order[]> => {
    const q = query(ordersCollection, where('status', '==', 'ongoing'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
  },

  // Tạo Đặt cọc mới
  create: async (data: Omit<Order, 'id'>): Promise<string> => {
    const docRef = await addDoc(ordersCollection, data);
    return docRef.id;
  },

  // Cập nhật số lượng đã giao tới kho cho Hợp đồng cọc này
  updateDeliveryProgress: async (id: string, importedQuantity: number): Promise<void> => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, {
      importedQuantity
    });
  }
};
