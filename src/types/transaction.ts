export interface Transaction {
  id: string; // ID duy nhất của nhật ký nhập xuất
  type: 'import' | 'export' | 'waste' | 'expense' | 'income'; // Thêm expense (chi phí), income (thu nhập)
  materialId?: string; // (Tùy chọn cho expense/income) -> Tham chiếu tới hàng hóa đó
  orderId?: string; // (Chỉ nếu là import/Nhập kho) -> Đơn nhập nào
  supplierId?: string; // (Chỉ nếu là import hoặc liên quan nợ NCC)
  payeeName?: string; // (Dành cho expense/income phi vật tư) -> Người nhận/người nộp tiền (VD: Thợ, Ủy ban...)
  
  quantity?: number; // (Tùy chọn) Thực tế nhập/chở tới hoặc xuất kho sử dụng
  actualPrice?: number; // Giá lúc nhận thực tế (nếu mua tự do hoặc chênh so với cọc). Export thì ko ghi gì
  amount?: number; // Số tiền thanh toán/thu chi cho loại expense/income
  totalAmount?: number; // Thành tiền mua lúc nhập (Quantity * actualPrice)
  
  usageTarget?: string; // Mục tiêu công trình. Lấy làm "Mục đích chi" cho expense.
  transactionDate: string; // Ngày tháng xác nhận (ISO date)
  
  rawInputId?: string; // ID link ngược trỏ lại lịch sử chat text/voice của người dùng lúc nhập câu lệnh báo xuất/nhập
  status: 'confirmed' | 'pending_review' | 'corrected'; // Trạng thái xác nhận human-in-the-loop

  // Thông tin thêm cho việc xác nhận
  notes?: string; 
}
