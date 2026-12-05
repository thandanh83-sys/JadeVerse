// =====================================================================
// 11. KHỞI CHẠY (BOOTSTRAP) VÀ GẮN SỰ KIỆN
// =====================================================================
document.addEventListener('DOMContentLoaded', async () => {
    
    // [CƠ CHẾ NGẦM 1] Xin quyền lưu trữ vĩnh viễn (Tránh trình duyệt xóa OPFS)
    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().then(granted => {
            if (granted) console.log("[MỘC] Đã được cấp quyền lưu trữ vĩnh viễn.");
        });
    }

    initServiceWorkerUpdates();

    // 11.1. Bói thơ cổ điển và sáng tác mới bằng Mộc
    document.getElementById('draw-literary-fate-btn')?.addEventListener('click', randomPoem);

    const dailyPoemButton = document.getElementById('btn-daily-poem');
    let dailyPoemRuntime = null;

    dailyPoemButton?.addEventListener('click', async () => {
        const quoteContainer = document.getElementById('quote-text');
        const authorContainer = document.getElementById('quote-author');
        if (!quoteContainer || !authorContainer || dailyPoemButton.disabled) return;

        dailyPoemButton.disabled = true;
        dailyPoemButton.setAttribute('aria-busy', 'true');
        authorContainer.textContent = '';
        quoteContainer.textContent = 'Đang đánh thức Mộc... Lần đầu cần tải mô hình khoảng 491 MB.';

        try {
            if (!dailyPoemRuntime) {
                const { getSharedMocAI } = await import('./runtime/llm-client.js');
                dailyPoemRuntime = getSharedMocAI();
            }

            await dailyPoemRuntime.init(({ loaded, total }) => {
                if (Number.isFinite(total) && total > 0 && Number.isFinite(loaded)) {
                    const percent = Math.min(100, Math.round((loaded / total) * 100));
                    quoteContainer.textContent = 'Đang tải bộ não Mộc... ' + percent + '%';
                } else {
                    quoteContainer.textContent = 'Đang tải bộ não Mộc...';
                }
            });

            quoteContainer.textContent = 'Mộc đang sáng tác...';
            let generatedText = '';
            await dailyPoemRuntime.generate(
                'Hãy sáng tác một bài thơ nguyên tác bằng tiếng Việt gồm đúng bốn câu, chủ đề tĩnh tại và vẻ đẹp đời thường. Dùng ngôn ngữ tự nhiên, hình ảnh gợi cảm và nhịp điệu hài hòa. Không mô phỏng hay trích dẫn tác phẩm có sẵn. Không nhận là tác giả có thật. Chỉ xuất bài thơ, không giải thích.',
                (piece) => {
                    generatedText += piece;
                    quoteContainer.textContent = generatedText;
                }
            );

            if (!generatedText.trim()) throw new Error('Mộc không tạo được nội dung.');
            quoteContainer.textContent = generatedText.trim();
            authorContainer.textContent = 'Mộc · Sáng tác mới';
        } catch (error) {
            console.error('[MỘC] Không thể hoàn tất sáng tác:', error);
            quoteContainer.textContent = 'Mộc chưa thể tải mô hình hoặc hoàn tất sáng tác. Hãy kiểm tra kết nối rồi thử lại.';
            authorContainer.textContent = '';
        } finally {
            dailyPoemButton.disabled = false;
            dailyPoemButton.removeAttribute('aria-busy');
        }
    });

    document.getElementById('fate-close-btn')?.addEventListener('click', () => {
        const o = document.getElementById('fate-modal-overlay');
        o.classList.remove('show');
        setTimeout(() => o.style.display = 'none', 300);
    });
    document.getElementById('fate-modal-overlay')?.addEventListener('click', (e) => {
        if (e.target.id === 'fate-modal-overlay') {
            e.target.classList.remove('show');
            setTimeout(() => e.target.style.display = 'none', 300);
        }
    });

    // ... (Các phần code 11.2 -> 11.9 giữ nguyên như file của bạn, tôi lược bớt để bạn dễ nhìn) ...

    // 11.10. Log triết lý Văn Đạo
    console.log(
        `%c[TRIẾT LÝ VĂN ĐẠO] Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng.`,
        'color: #c9a96e; font-style: italic; font-weight: bold; padding: 6px 12px;'
    );

    // =====================================================================
    // [CƠ CHẾ NGẦM 2] KÍCH HOẠT PRE-WARMING (Tải ngầm trước)
    // Đợi 5 giây cho UI hiển thị xong, sau đó âm thầm gọi Mộc tải model.
    // Khi người dùng bấm nút, model đã sẵn sàng hoặc đang tải dở.
    // =====================================================================
    setTimeout(async () => {
        try {
            console.log("[SYSTEM] Bắt đầu tải ngầm Mộc AI...");
            const { getSharedMocAI } = await import('./runtime/llm-client.js');
            const moc = getSharedMocAI();
            await moc.init();
            console.log("[SYSTEM] Mộc AI đã thức giấc và sẵn sàng chạy ngầm.");
        } catch (error) {
            console.warn("[SYSTEM] Mộc không thể khởi động ngầm (có thể do mạng):", error);
        }
    }, 5000); // 5 giây
});
