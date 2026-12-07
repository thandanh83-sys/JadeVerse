/**
 * ==========================================================
 * NGỌC THANH - HỎI ĐẠO UI CONTROLLER (js/ask-dao.js)
 * Vị trí: js/ask-dao.js
 * Version: 4.1.0 (Clean UI Controller - Delegates to Mộc)
 * ==========================================================
 * CHỨC NĂNG:
 * - Chỉ đóng vai trò cầu nối giao diện (UI).
 * - Chuyển câu hỏi cho Mộc (đã tích hợp sẵn RAG và capability chuyên trách).
 * - Tự động ẩn/hiện thanh lọc (filter) và phân trang dựa trên kết quả.
 * ==========================================================
 */

import { MocAI } from './ai/moc-master.js';

export async function handleSmartSearch(options) {
    const { inputId, containerId, filterBarId, paginationId, fallbackRenderFn } = options;
    
    const input = document.getElementById(inputId);
    const container = document.getElementById(containerId);
    if (!input || !container) return;

    const text = input.value.trim();
    
    // Nếu ô tìm kiếm trống, khôi phục lại trạng thái ban đầu
    if (!text) {
        MocAI.cancelPendingQuery(container);
        if (fallbackRenderFn) fallbackRenderFn();
        return;
    }

    const filterBar = document.getElementById(filterBarId);
    const pagination = document.getElementById(paginationId);

    try {
        // Gọi Mộc xử lý toàn bộ (Phân luồng Search/Q&A, gọi RAG, gọi Mộc)
        // Lưu ý: Mộc sẽ tự động render HTML (streaming) vào container.
        const resultType = await MocAI.processQuery(input, container);

        // A newer request owns the container; do not let an older request
        // overwrite its filter/pagination state when it eventually resolves.
        if (resultType?.type === 'superseded') return;

        if (resultType && resultType.type === 'search') {
            // ---> TRƯỜNG HỢP 1: LÀ TÌM KIẾM
            // Hiện lại thanh filter và phân trang
            if (filterBar) filterBar.style.display = 'flex';
            if (pagination) pagination.style.display = 'flex';
            if (containerId === 'heritage-grid') container.style.display = 'grid';
            
            // Gọi hàm render danh sách thẻ (fallback)
            if (fallbackRenderFn) fallbackRenderFn();
        } else {
            // ---> TRƯỜNG HỢP 2: LÀ HỎI ĐÁP (Mộc đang trả lời)
            // Ẩn thanh filter và phân trang để nhường chỗ cho câu trả lời của AI
            if (filterBar) filterBar.style.display = 'none';
            if (pagination) pagination.style.display = 'none';
            if (containerId === 'heritage-grid') container.style.display = 'block';
        }

    } catch (err) {
        console.error('[SMART SEARCH UI] Lỗi:', err);
        
        // Hiển thị thông báo lỗi nếu Mộc gặp sự cố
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

export function cancelSmartSearch(options) {
    const container = document.getElementById(options?.containerId);
    return container ? MocAI.cancelPendingQuery(container) : false;
}

export function resetSearchState(options) {
    const { inputId, containerId, filterBarId, paginationId, fallbackRenderFn, btnId } = options;
    const input = document.getElementById(inputId);
    const clearBtn = document.getElementById(btnId || 'clear-search-btn'); 
    
    if (input) { input.value = ''; input.focus(); }
    if (clearBtn) clearBtn.classList.remove('show');

    const container = document.getElementById(containerId);
    if (container) MocAI.cancelPendingQuery(container);
    if (container && containerId === 'heritage-grid') container.style.display = 'grid';

    const filterBar = document.getElementById(filterBarId);
    const pagination = document.getElementById(paginationId);
    if (filterBar) filterBar.style.display = 'flex';
    if (pagination) pagination.style.display = 'flex';
    
    if (fallbackRenderFn) fallbackRenderFn();
}
