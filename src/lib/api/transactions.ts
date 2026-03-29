import { db } from '../firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  addDoc, 
  updateDoc, 
  query,
  where,
  orderBy
} from 'firebase/firestore';
import { Transaction } from '@/types';

const COLLECTION_NAME = 'Transactions';
const transactionsCollection = collection(db, COLLECTION_NAME);

export const transactionApi = {
  // Lấy toàn bộ nhật ký giao dịch, sắp xếp theo ngày mới nhất
  getAll: async (): Promise<Transaction[]> => {
    const q = query(transactionsCollection, orderBy('transactionDate', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
  },

  // Lấy danh sách giao dịch đang chờ người dùng Xác nhận (Human-in-the-loop)
  getPendingReviews: async (): Promise<Transaction[]> => {
    const q = query(transactionsCollection, where('status', '==', 'pending_review'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
  },

  // Lấy giao dịch theo Vật Tư cụ thể
  getByMaterialId: async (materialId: string): Promise<Transaction[]> => {
    const q = query(
      transactionsCollection, 
      where('materialId', '==', materialId),
      orderBy('transactionDate', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
  },

  // Thêm 1 giao dịch NHẬT KÝ MỚI (Từ AI tạo ra hoặc điền tay)
  create: async (data: Omit<Transaction, 'id'>): Promise<string> => {
    const docRef = await addDoc(transactionsCollection, data);
    return docRef.id;
  },

  // Xác nhận hoặc sửa chữa nội dung nhật ký
  updateStatus: async (id: string, status: Transaction['status'], corrections?: Partial<Transaction>): Promise<void> => {
    const docRef = doc(db, COLLECTION_NAME, id);
    await updateDoc(docRef, {
      status,
      ...corrections
    });
  }
};
