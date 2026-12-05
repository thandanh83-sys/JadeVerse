/**
 * ==========================================================
 * NGỌC THANH - HỎI ĐẠO UI CONTROLLER (js/ask-dao.js)
 * Vị trí: js/ask-dao.js
 * Version: 4.0.0 (Silent Mộc Integration - Auto Routing)
 * ==========================================================
 */

import { MasterAI } from './ai/master.js';
import { getSharedMocAI } from './runtime/llm-client.js';
import { DataHub } from './network/data-hub.js';

export async function handleSmartSearch(options) {
    const { inputId, containerId, filterBarId, paginationId, fallbackRenderFn } = options;
    
    const input = document.getElementById(inputId);
    const container = document.getElementById(containerId);
    if (!input || !container) return;

    const text = input.value.trim();
    
    if (!text) {
        if (fallbackRenderFn) fallbackRenderFn();
        return;
    }

    const filterBar = document.getElementById(filterBarId);
    const pagination = document.getElementById(paginationId);

    try {
        // 1. BỘ ĐỊNH TUYẾN TỰ ĐỘNG (Auto-Routing)
        // Nhận diện xem đây là câu hỏi hay từ khóa tìm kiếm.
        // Nếu có dấu ?, hoặc các từ để hỏi -> Chuyển sang chế độ Hỏi Đáp (Q&A)
        const isQuestion = /[?]|là gì|tại sao|như thế nào|kể về|tóm tắt|giới thiệu|ở đâu|khi nào|bao nhiêu|ai là/i.test(text);

        if (!isQuestion) {
            // ---> CHẾ ĐỘ 1: TÌM KIẾM THÔNG THƯỜNG
            // Giao lại cho MasterAI hoặc hàm fallback hiện tại của bạn để hiển thị thẻ
            const resultType = await MasterAI.processQuery(input, container);
            
            if (filterBar) filterBar.style.display = 'flex';
            if (pagination) pagination.style.display = 'flex';
            if (containerId === 'heritage-grid') container.style.display = 'grid';
            if (fallbackRenderFn) fallbackRenderFn();
            return;
        }

        // ---> CHẾ ĐỘ 2: HỎI ĐÁP (MỘC CHẠY NGẦM)
        // Ẩn các thanh filter và phân trang để nhường chỗ cho câu trả lời
        if (filterBar) filterBar.style.display = 'none';
        if (pagination) pagination.style.display = 'none';
        if (containerId === 'heritage-grid') container.style.display = 'block';

        // Hiển thị trạng thái đang suy nghĩ
        container.innerHTML = `
            <div class="ask-result" style="animation: fadeInContent 0.5s;">
                <div class="ask-source"><span class="ask-source-dot"></span> Mộc đang chiêm nghiệm</div>
                <div id="moc-answer-text" class="ask-answer" style="min-height: 50px;">
                    <span class="spinner" style="width:16px;height:16px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:8px;"></span> Đang đọc dữ liệu...
                </div>
            </div>
        `;
        const answerEl = document.getElementById('moc-answer-text');

        // 2. TRÍCH XUẤT NGỮ CẢNH TỪ DỮ LIỆU (RAG - Tự cung tự cấp)
        // Sử dụng DataHub để tìm kiếm dữ liệu liên quan từ các file JSON
        // (Giả sử DataHub của bạn có hàm search, hoặc bạn có thể gọi VDSearchEngine)
        let contextStr = '';
        try {
            // Nếu DataHub không có hàm search, bạn có thể thay bằng hàm search nội bộ của bạn
            const searchResults = await DataHub.search ? await DataHub.search(text) : [];
            
            if (searchResults && searchResults.length > 0) {
                // Lấy tối đa 3 kết quả để tránh tràn token của mô hình 0.5B
                contextStr = searchResults.slice(0, 3).map(item => {
                    const id = item.id || 'unknown';
                    const content = item.content || item.desc || item.summary || JSON.stringify(item);
                    return `[ID: ${id}]\n${content}`;
                }).join('\n\n---\n\n');
            }
        } catch (err) {
            console.warn('[RAG] Lỗi khi tìm kiếm dữ liệu, sẽ trả lời bằng kiến thức chung:', err);
        }

        // 3. KHỞI TẠO MỘC VÀ SINH CÂU TRẢ LỜI
        const moc = getSharedMocAI();
        
        // Hiển thị tiến trình tải nếu là lần đầu
        await moc.init((progress) => {
            if (progress.total && answerEl) {
                const percent = Math.round((progress.loaded / progress.total) * 100);
                answerEl.innerHTML = `<span class="spinner" style="width:16px;height:16px;border-width:2px;display:inline-block;vertical-align:middle;margin-right:8px;"></span> Đang đánh thức Mộc (${percent}%)...`;
            }
        });

        // Xây dựng Prompt (Kết hợp System Prompt của Worker và Ngữ cảnh)
        // Worker đã có System Prompt rất chặt chẽ, ở đây ta chỉ cần ném Data + Question
        let prompt = '';
        if (contextStr) {
            prompt = `DỮ LIỆU THAM CHIẾU:\n${contextStr}\n\nCÂU HỎI CỦA NGƯỜI DÙNG: ${text}`;
        } else {
            prompt = `Không tìm thấy dữ liệu nội bộ. Hãy trả lời câu hỏi sau dựa trên hiểu biết chung của bạn, nhưng hãy lưu ý rằng bạn đang trả lời cho hệ thống Văn Hiến: ${text}`;
        }

        // Bắt đầu stream chữ ra màn hình
        answerEl.innerHTML = ''; // Xóa spinner
        let fullAnswer = '';
        await moc.generate(prompt, (token) => {
            fullAnswer += token;
            answerEl.textContent = fullAnswer;
        });

    } catch (err) {
        console.error('[SMART SEARCH UI] Lỗi:', err);
        const errorCard = document.createElement('div');
        errorCard.className = 'ask-result ask-error';
        const errorText = document.createElement('div');
        errorText.className = 'ask-answer';
        errorText.textContent = `Đã xảy ra lỗi: ${String(err?.message || 'Không rõ nguyên nhân')}`;
        errorCard.appendChild(errorText);
        container.replaceChildren(errorCard);
        if (filterBar) filterBar.style.display = 'none';
        if (pagination) pagination.style.display = 'none';
    }
}

export function resetSearchState(options) {
    const { inputId, containerId, filterBarId, paginationId, fallbackRenderFn, btnId } = options;
    const input = document.getElementById(inputId);
    const clearBtn = document.getElementById(btnId || 'clear-search-btn'); 
    
    if (input) { input.value = ''; input.focus(); }
    if (clearBtn) clearBtn.classList.remove('show');

    const container = document.getElementById(containerId);
    if (container && containerId === 'heritage-grid') container.style.display = 'grid';

    const filterBar = document.getElementById(filterBarId);
    const pagination = document.getElementById(paginationId);
    if (filterBar) filterBar.style.display = 'flex';
    if (pagination) pagination.style.display = 'flex';
    
    if (fallbackRenderFn) fallbackRenderFn();
}
