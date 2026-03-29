export interface Supplier {
  id: string; // ID nhà cung cấp
  name: string; // Tên công ty/cửa hàng
  phone: string; // Số điện thoại liên hệ
  contactPerson?: string; // Tên người phụ trách (nếu có)
  address?: string; // Địa chỉ xưởng/cửa hàng

  // Mảng chứa tên hoặc ID vật tư mà công ty này cung cấp (để đổ ra dropdown lọc chéo)
  suppliedMaterials?: string[];

  // -- Quản lý công nợ tự động --
  totalPurchased: number; // Tổng giá trị hàng hóa đã mua từ bên này
  totalPaid: number; // Tổng số tiền đã thanh toán (kể cả đặt cọc)
  currentDebt: number; // Công nợ hiện tại (= totalPurchased - totalPaid). + Dương là nợ họ, - Âm là cọc thừa
}
