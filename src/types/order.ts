export interface Order {
  id: string; // ID đơn cọc/đặt hàng
  supplierId: string; // ID Nhà cung cấp tham chiếu
  materialId: string; // ID Vật tư được đặt 
  orderDate: string; // Ngày đặt hàng (ISO string)

  // Giá và lượng trên hợp đồng chốt
  orderedQuantity: number; // Số lượng đặt/cọc hợp đồng
  lockedPrice: number; // Đơn giá đã khóa/cọc lúc này
  totalAmount: number; // Thành tiền (orderedQuantity * lockedPrice)
  depositPaid: number; // Tiền đặt cọc/đã thanh toán

  // Các cấu phần giám sát
  importedQuantity: number; // Lượng đã chở tới (theo thời gian thực thông qua Transactions)
  status: 'ongoing' | 'completed' | 'cancelled'; // Tình trạng hợp đồng
  notes?: string; // Ghi chú thêm
}
