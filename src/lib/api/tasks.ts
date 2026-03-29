import { db } from '../firebase';
import { 
  collection, 
  doc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  query,
  where
} from 'firebase/firestore';
import { ConstructionTask } from '@/types';

const COLLECTION_NAME = 'Tasks';
const tasksCollection = collection(db, COLLECTION_NAME);

export const taskApi = {
  // Lấy các Hạng mục / Nhiệm vụ Thi công sắp tới
  getPendingTasks: async (): Promise<ConstructionTask[]> => {
    const q = query(tasksCollection, where('status', '==', 'pending'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ConstructionTask));
  },

  // Thêm một Hạng mục mới (Ví dụ "Dự trù móng 500tr")
  createTask: async (data: Omit<ConstructionTask, 'id'>): Promise<string> => {
    const docRef = await addDoc(tasksCollection, data);
    return docRef.id;
  }
};
