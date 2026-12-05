import { MocAI } from './llm-client.js';
// Giả sử DataHub đã được export trong dự án của bạn
// import { DataHub } from '../network/data-hub.js'; 

export class RagEngine {
  constructor() {
    this.moc = new MocAI();
    this.isReady = false;
  }

  async init(onProgress) {
    if (this.isReady) return;
    await this.moc.init(onProgress);
    this.isReady = true;
  }

  // Hàm tra cứu dữ liệu thực tế từ kho Văn Hiến
  async fetchContext(query) {
    try {
      // BẠN CẦN THAY ĐỔI ĐOẠN NÀY ĐỂ GỌI ĐÚNG HÀM TÌM KIẾM CỦA VĂN HIẾN
      // Ví dụ: Nếu Văn Hiến có hàm window.DataHub.search(query)
      
      // Giả lập tìm kiếm:
      if (window.DataHub && typeof window.DataHub.search === 'function') {
          const results = await window.DataHub.search(query);
          if (results && results.length > 0) {
              // Chỉ lấy 2-3 kết quả đầu tiên để tránh quá tải context của Qwen 0.5B
              return results.slice(0, 3).map(r => `Tác phẩm/Tác giả: ${r.title}\nNội dung: ${r.content}`).join('\n\n');
          }
      }
      return ""; // Không tìm thấy
    } catch (error) {
      console.warn("[RAG] Lỗi tra cứu:", error);
      return "";
    }
  }

  async ask(question, onToken) {
    if (!this.isReady) throw new Error("Mộc chưa sẵn sàng.");
    
    // 1. Tra cứu dữ liệu
    const context = await this.fetchContext(question);
    
    // 2. Gọi Mộc sinh văn bản (truyền thêm context)
    return await this.moc.generate(question, context, onToken);
  }
}
