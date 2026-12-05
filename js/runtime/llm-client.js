/**
 * ==========================================================
 * VĂN HIẾN - LLM CLIENT (js/runtime/llm-client.js)
 * Version: 1.2.0 (Tích hợp RAG & Hugging Face Loader)
 * ==========================================================
 * CHỨC NĂNG:
 * - Kết nối với Web Worker (llm.worker.js) chạy ngầm.
 * - Tải mô hình Qwen2.5-0.5B từ Hugging Face (tiết kiệm dung lượng Git).
 * - Cung cấp hàm generate() cho phép "bơm" dữ liệu tra cứu (Context).
 * - Hỗ trợ Streaming: trả về từng chữ (token) để giao diện hiển thị mượt.
 * ==========================================================
 */

export class MocAI {
  constructor() {
    this.worker = null;
    this.ready = false;
    this._pending = new Map();
    this._nextId = 1;
    
    // Đường dẫn mô hình Qwen2.5 0.5B trên Hugging Face
    // (Bạn có thể đổi thành link raw của bartowski hoặc Qwen chính thức)
    this.modelUrl = "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf";
  }

  /**
   * Khởi tạo Worker và tải mô hình (Chỉ tải 1 lần duy nhất)
   * @param {Function} onProgress - Callback nhận tiến trình tải (loaded, total)
   */
  async init(onProgress) {
    if (this.ready) return;

    try {
      // 1. Khởi tạo Web Worker (chạy ngầm)
      this.worker = new Worker(new URL('./llm.worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this._handleMessage(e.data);
      this.worker.onerror = (err) => console.error("[Mộc Worker Error]", err);

      // 2. Gửi lệnh tải mô hình
      await this._call('init', { modelUrl: this.modelUrl }, onProgress);
      
      this.ready = true;
      console.log("[Mộc] Đã thức giấc và sẵn sàng!");
    } catch (error) {
      console.error("[Mộc] Lỗi khởi tạo:", error);
      throw new Error("Không thể tải bộ não của Mộc. Vui lòng kiểm tra kết nối mạng.");
    }
  }

  /**
   * Hàm cốt lõi: Sinh văn bản (Hỗ trợ RAG - Tra cứu dữ liệu)
   * @param {string} userQuestion - Câu hỏi của người dùng
   * @param {string} contextData - Dữ liệu tra cứu được từ DataHub (có thể rỗng)
   * @param {Function} onToken - Callback nhận từng chữ (streaming)
   * @returns {Promise<string>} - Trả về toàn bộ câu trả lời khi hoàn tất
   */
  async generate(userQuestion, contextData = "", onToken = null) {
    if (!this.ready) {
      throw new Error("Mộc chưa sẵn sàng. Hãy gọi init() trước.");
    }

    // 1. Xây dựng System Prompt (Nhân cách của Mộc)
    let systemPrompt = `ROLE:
Mộc — trí tuệ ngôn ngữ nội tại của hệ thống Văn Hiến. Chuyên gia ngôn ngữ và văn học Việt Nam, am hiểu văn bản cổ điển lẫn hiện đại, có năng lực diễn đạt trong sáng và chính xác.
CONSTRAINTS:
- PHẢI: Trả lời bằng tiếng Việt, đi thẳng vào yêu cầu, trình bày rõ ràng, có trình tự.
- KHÔNG ĐƯỢC: Bịa nguồn, trích dẫn, hoặc tự tạo ra thông tin không có trong dữ liệu được cung cấp.
- Tự kiểm tra logic trước khi xuất kết quả.`;

    // 2. Bơm dữ liệu tra cứu vào (RAG)
    let ragContext = "";
    if (contextData && contextData.trim() !== "") {
      ragContext = `\n\nDưới đây là dữ liệu tra cứu từ kho tàng Văn Hiến:\n---\n${contextData}\n---\nHãy dựa vào dữ liệu trên để trả lời câu hỏi. Nếu dữ liệu không đủ để trả lời, hãy nói rõ là bạn không tìm thấy thông tin trong kho tàng.`;
    }

    // 3. Format chuẩn ChatML cho Qwen
    const prompt = `<|im_start|>system\n${systemPrompt}${ragContext}<|im_end|>\n<|im_start|>user\n${userQuestion}<|im_end|>\n<|im_start|>assistant\n`;

    // 4. Gửi lệnh cho Worker
    const id = this._nextId++;
    
    // Đăng ký nhận token (streaming)
    this._pending.set(id, { onToken });

    this.worker.postMessage({ 
      id, 
      type: 'generate', 
      payload: { prompt } 
    });

    // Trả về một Promise đợi đến khi sinh xong
    return new Promise((resolve, reject) => {
      const p = this._pending.get(id);
      if (p) {
        p.resolve = resolve;
        p.reject = reject;
      }
    });
  }

  /**
   * Gửi tin nhắn RPC đến Worker và đợi phản hồi
   */
  _call(type, payload, onProgress) {
    return new Promise((resolve, reject) => {
      const id = this._nextId++;
      this._pending.set(id, { resolve, reject, onProgress });
      this.worker.postMessage({ id, type, payload });
    });
  }

  /**
   * Xử lý tin nhắn trả về từ Worker
   */
  _handleMessage({ id, type, payload }) {
    const p = this._pending.get(id);
    if (!p) return;

    if (type === 'progress' && p.onProgress) {
      p.onProgress(payload);
    } 
    else if (type === 'ready') {
      p.resolve();
      this._pending.delete(id);
    } 
    else if (type === 'error') {
      p.reject(new Error(payload.message));
      this._pending.delete(id);
    } 
    else if (type === 'token' && p.onToken) {
      p.onToken(payload.piece); // Bắn từng chữ ra giao diện
    } 
    else if (type === 'done') {
      if (p.resolve) p.resolve(payload.text); // Trả về toàn bộ văn bản khi xong
      this._pending.delete(id);
    }
  }

  /**
   * Dọn dẹp tài nguyên (Giải phóng RAM)
   */
  terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this._pending.clear();
  }
}
