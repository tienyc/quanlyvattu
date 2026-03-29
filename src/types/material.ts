export interface Material {
  id: string; // ID duy nhất của vật tư (VD: mat_001)
  name: string; // Tên vật tư (VD: Thép cuộn D10 Hòa Phát)
  unit: string; // Đơn vị tính (VD: tấn, kg, cây, xe)
  category: string; // Nhóm vật liệu (VD: Thép, Cát, Xi măng)

  // -- Các chỉ số Real-time từ kho (sẽ được API tự động update khi giao dịch) --
  totalOrdered: number; // Tổng số lượng đã đặt hàng (bao gồm cọc)
  totalImported: number; // Tổng số lượng đã thực nhập kho
  totalUsed: number; // Tổng số lượng đã xuất/sử dụng
  currentInventory: number; // Tồn kho hiện tại (Imported - Used)

  // Cảnh báo hết hàng
  minStockAlert: number; // Tồn kho tối thiểu để AI báo nhắc nhở mua thêm
}
