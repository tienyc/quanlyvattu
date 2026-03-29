export interface TaskEstimatedMaterial {
  materialId: string;
  quantity: number;
  unit: string;
}

export interface ConstructionTask {
  id: string; // ID nhiệm vụ (VD: Đổ móng)
  title: string; // Tên nhiệm vụ (Đổ móng nhà chính)
  plannedDate: string; // Ngày dự kiến thi công (ISO string)
  
  estimatedTotalCost?: number; // Dự trù kinh phí tham khảo (Ví dụ "Dự trù móng 500tr")
  estimatedMaterials: TaskEstimatedMaterial[]; // Nguyên vật liệu sẽ cần 
  
  status: 'pending' | 'in_progress' | 'completed'; // Trạng thái công việc
  
  // AI Cảnh báo (sử dụng thông qua Job Cron hoặc Background kiểm tra inventory)
  alertStatus: 'sufficient' | 'insufficient'; // Cảnh báo tồn kho để báo mua vật tư
}
