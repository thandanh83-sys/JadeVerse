/**
 * ==========================================================
 * VĂN ĐẠO - RAG ENGINE (js/runtime/rag-engine.js)
 * Vị trí: js/runtime/rag-engine.js
 * Version: 2.0.0 (Self-Contained & Mộc Integration)
 * ==========================================================
 * CHỨC NĂNG:
 * - Truy xuất dữ liệu từ DataHub (quét file JSON).
 * - Xây dựng ngữ cảnh (Context) và Prompt khắt khe.
 * - Gọi Mộc AI (Wllama) để tổng hợp câu trả lời từ dữ liệu.
 * ==========================================================
 */

import { DataHub } from '../network/data-hub.js';
import { getSharedMocAI } from './llm-client.js';

export class RagEngine {
    constructor() {
        this.moc = null;
    }

    /**
     * Hàm kiểm tra xem chuỗi nhập vào có phải là câu hỏi không.
     * Dùng cho bộ định tuyến (Auto-Router) ở ask-dao.js hoặc master.js
     */
    static isQuestion(input) {
        const text = String(input || '').trim();
        if (!text) return false;
        
        // Nếu có dấu hỏi chấm
        if (/[?？]/.test(text)) return true;
        
        // Nếu chứa các từ để hỏi
        const questionWords = /\b(ai|gì|sao|tại sao|thế nào|bao nhiêu|khi nào|ở đâu|là gì|là ai|kể về|tóm tắt|phân tích|cảm nhận|so sánh|giới thiệu)\b/i;
        return questionWords.test(text);
    }

    /**
     * BƯỚC 1: KÉO DỮ LIỆU (RETRIEVAL)
     * Quét file JSON để tìm các bản ghi phù hợp nhất với câu hỏi.
     */
    async retrieve(question) {
        // Gọi hàm search mà chúng ta vừa thêm vào DataHub
        let searchResults = [];
        try {
            searchResults = await DataHub.search(question);
        } catch (error) {
            console.warn("[RAG] Lỗi khi tìm kiếm dữ liệu:", error);
        }

        if (!searchResults || searchResults.length === 0) {
            return { records: [], context: '' };
        }

        // Với mỗi kết quả tìm được, cố gắng lấy thêm nội dung chi tiết (nếu có)
        const records = await Promise.all(searchResults.map(async (record) => {
            let fullContent = record.content || '';
            
            // Nếu là tác phẩm hoặc tác giả, thử lấy file chi tiết (ví dụ: data/tac-pham/truyen-kieu.json)
            if (record.type === 'tinh-hoa' || record.type === 'ky-tai') {
                try {
                    const detail = await DataHub.getDetail(record.id);
                    if (detail && detail.content) {
                        fullContent = detail.content; // Lấy nội dung đầy đủ từ file chi tiết
                    }
                } catch (e) {
                    // Bỏ qua nếu không có file chi tiết
                }
            }

            return {
                ...record,
                content: this.cleanText(fullContent)
            };
        }));

        return {
            records: records,
            context: this.buildContext(records)
        };
    }

    /**
     * Làm sạch văn bản (xóa thẻ HTML, gộp khoảng trắng)
     */
    cleanText(text) {
        return String(text || '')
            .replace(/<[^>]+>/g, ' ') // Xóa HTML tags
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * BƯỚC 2: ĐÓNG GÓI NGỮ CẢNH (CONTEXT)
     * Gộp các bản ghi thành một đoạn văn bản có cấu trúc để đưa cho AI đọc.
     */
    buildContext(records) {
        if (!records || records.length === 0) return '';

        let context = '';
        let currentLength = 0;
        const MAX_CONTEXT_CHARS = 3500; // Giới hạn an toàn để không tràn token của mô hình 0.5B

        for (const record of records) {
            const block = `[BẢN GHI ID: ${record.id}]\n` +
                          `Tên: ${record.title}\n` +
                          `Tác giả: ${record.author || 'Khuyết danh'}\n` +
                          `Nội dung: ${record.content.substring(0, 800)}\n`;
            
            if (currentLength + block.length > MAX_CONTEXT_CHARS) break; // Cắt bớt nếu quá dài
            
            context += block + '\n---\n';
            currentLength += block.length;
        }

        return context;
    }

    /**
     * BƯỚC 3: XÂY DỰNG PROMPT (RA LỆNH CHO MỘC)
     */
    buildPrompt(question, context) {
        return `DỮ LIỆU THAM CHIẾU TỪ KHO VĂN HIẾN:
${context}

CÂU HỎI CỦA NGƯỜI DÙNG:
${question}

YÊU CẦU NGHIÊM NGẶT:
1. Chỉ trả lời dựa trên "DỮ LIỆU THAM CHIẾU" ở trên.
2. Tuyệt đối không sử dụng kiến thức bên ngoài. Nếu dữ liệu không có thông tin, hãy trả lời: "Dữ liệu hiện tại không có thông tin về vấn đề này."
3. Trả lời ngắn gọn, mạch lạc, đi thẳng vào trọng tâm.
4. Nếu có nhắc đến thông tin từ bản ghi nào, hãy trích dẫn ID của bản ghi đó dưới dạng [id] ở cuối câu.
5. Xưng "Ta" và gọi người dùng là "Bạn".`;
    }

    /**
     * HÀM CHÍNH: XỬ LÝ CÂU HỎI
     * @param {string} question - Câu hỏi của người dùng
     * @param {Object} options - Callback để stream chữ ra UI
     */
    async ask(question, { onProgress, onToken } = {}) {
        const text = String(question || '').trim();
        if (!text) return { answer: 'Hãy nhập câu hỏi.', source: 'empty', meta: [] };

        try {
            // 1. Kéo dữ liệu
            onProgress?.({ message: 'Mộc đang tra cứu kho dữ liệu...' });
            const { records, context } = await this.retrieve(text);

            // Nếu không có dữ liệu, trả về luôn, không gọi AI để tiết kiệm tài nguyên
            if (!records.length || !context) {
                return {
                    answer: 'Xin lỗi, ta chưa tìm thấy dữ liệu phù hợp trong kho Văn Hiến để trả lời câu hỏi này.',
                    source: 'rag-no-data',
                    meta: []
                };
            }

            // 2. Khởi tạo Mộc (Nếu chưa tải thì tải, nếu tải rồi thì <1s)
            onProgress?.({ message: 'Đã tìm thấy dữ liệu. Đang đánh thức Mộc...' });
            if (!this.moc) this.moc = getSharedMocAI();
            
            await this.moc.init((progress) => {
                if (progress.total > 0) {
                    const percent = Math.round((progress.loaded / progress.total) * 100);
                    onProgress?.({ message: `Đang tải não bộ Mộc (${percent}%)...` });
                }
            });

            // 3. Tạo Prompt và gọi AI sinh văn bản
            onProgress?.({ message: 'Mộc đang tổng hợp câu trả lời...' });
            const prompt = this.buildPrompt(text, context);
            
            let fullAnswer = '';
            await this.moc.generate(prompt, (token) => {
                fullAnswer += token;
                onToken?.(token); // Stream chữ ra màn hình
            });

            // 4. Trả về kết quả cuối cùng
            return {
                answer: fullAnswer.trim(),
                source: 'rag-moc',
                meta: records.map(r => ({ id: r.id, title: r.title })) // Lưu lại metadata để hiển thị nguồn
            };

        } catch (error) {
            console.error('[RAG] Lỗi xử lý:', error);
            // Bắt lỗi tràn context của mô hình
            if (error.message.includes('vượt giới hạn')) {
                return {
                    answer: 'Câu hỏi và dữ liệu quá dài so với khả năng của Mộc. Bạn hãy hỏi ngắn gọn hơn nhé.',
                    source: 'rag-error',
                    meta: []
                };
            }
            return {
                answer: 'Mộc đang gặp sự cố khi kết nối dữ liệu. Hãy thử lại sau.',
                source: 'rag-error',
                meta: []
            };
        }
    }
}
