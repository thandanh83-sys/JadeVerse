/**
 * ==========================================================
 * NGỌC THANH - HỎI ĐẠO UI CONTROLLER (js/ask-dao.js)
 * Vị trí: js/ask-dao.js
 * Version: 3.3.2 (Chuẩn hóa giao diện)
 * ==========================================================
 */

import { MasterAI } from './ai/master.js';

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
        // Gọi MasterAI xử lý
        const resultType = await MasterAI.processQuery(input, container);

        if (resultType && resultType.type === 'search') {
            if (filterBar) filterBar.style.display = 'flex';
            if (pagination) pagination.style.display = 'flex';
            if (containerId === 'heritage-grid') container.style.display = 'grid';
            if (fallbackRenderFn) fallbackRenderFn();
        } else {
            if (filterBar) filterBar.style.display = 'none';
            if (pagination) pagination.style.display = 'none';
            if (containerId === 'heritage-grid') container.style.display = 'block';
        }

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
