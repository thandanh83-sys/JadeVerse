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

    // 11.1. Bói Thơ (Random bài thơ + Khí vận + Mộc chiêm nghiệm)
    // Gắn cả 2 nút vào chung một hàm xử lý
    document.getElementById('draw-literary-fate-btn')?.addEventListener('click', randomPoem);
    document.getElementById('btn-daily-poem')?.addEventListener('click', randomPoem);

    // Đóng Modal Bói Thơ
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

    // 11.2. Splash Screen & Load Data
    const splash = document.getElementById('jade-splash');
    const status = document.getElementById('bootStatusText');
    const qc = document.querySelector('.boot-quote');
    const qt = document.getElementById('splash-quote-text');

    await new Promise(r => setTimeout(r, 800));
    if (status) status.textContent = "Đang kết nối tri thức...";
    const t0 = Date.now();
    try {
        await loadAllData();
    } catch (e) {
        console.error(e);
        if (status) status.textContent = "Kết nối yếu...";
        await new Promise(r => setTimeout(r, 1000));
    }

    const splashQuotes = (Array.isArray(APP_DATA.QUOTES_DATA) ? APP_DATA.QUOTES_DATA : [])
        .filter(quote =>
            quote && typeof quote === 'object' && !Array.isArray(quote)
            && typeof quote.text === 'string' && quote.text.trim()
        );
    if (splashQuotes.length && qc && qt) {
        const quote = splashQuotes[Math.floor(Math.random() * splashQuotes.length)];
        const author = typeof quote.author === 'string' && quote.author.trim()
            ? quote.author
            : 'Khuyết danh';
        qt.innerHTML = `&ldquo;${escapeHTML(quote.text)}&rdquo; <br><span style="font-size:0.8rem;opacity:0.7;margin-top:8px;display:inline-block;">— ${escapeHTML(author)} —</span>`;
        qc.classList.add('show');
    }

    const minSplash = 4000;
    const remaining = Math.max(0, minSplash - (Date.now() - t0));
    if (status) status.textContent = "Sẵn sàng trải nghiệm...";
    await new Promise(r => setTimeout(r, remaining));

    if (splash) {
        const silkOverlay = document.getElementById('silkTransition');
        if (silkOverlay) {
            silkOverlay.classList.remove('entering', 'leaving', 'active');
            void silkOverlay.offsetWidth;
            silkOverlay.classList.add('active', 'entering');
        }
        splash.classList.add('leaving');
        setTimeout(() => { splash.remove(); }, 500);
        setTimeout(() => {
            if (silkOverlay) silkOverlay.classList.remove('active', 'entering');
        }, 1000);
    }

    // 11.3. Khôi phục bản nháp
    const draft = localStorage.getItem('vandao_draft_poem');
    if (draft) {
        const pi = document.getElementById('analyze-input') || document.getElementById('poemInput');
        if (pi) pi.value = draft;
        localStorage.removeItem('vandao_draft_poem');
    }

    // 11.3.1. Kết nối giao diện Thi Pháp với pipeline phân tích
    const analyzeButton = document.getElementById('btn-analyze');
    const analyzePanel = document.getElementById('analyze-result') || document.getElementById('results-panel');
    analyzeButton?.addEventListener('click', async () => {
        if (analyzeButton.disabled) return;
        const originalLabel = analyzeButton.textContent || 'Phân Tích';
        analyzeButton.disabled = true;
        analyzeButton.setAttribute('aria-busy', 'true');
        analyzeButton.textContent = 'Đang phân tích...';
        try {
            await executePipeline();
        } catch (error) {
            console.error('[THI PHÁP] Không thể hoàn tất phân tích:', error);
            if (analyzePanel) {
                analyzePanel.textContent = 'Chưa thể hoàn tất phân tích. Hãy kiểm tra nội dung rồi thử lại.';
            }
        } finally {
            analyzeButton.disabled = false;
            analyzeButton.removeAttribute('aria-busy');
            analyzeButton.textContent = originalLabel;
        }
    });

    // 11.4. Sự kiện Tìm kiếm / Hỏi Đạo
    const setupSearchEvents = (inputId, containerId, filterBarId, paginationId, fallbackFn, btnId) => {
        const input = document.getElementById(inputId);
        if (!input) return;

        const config = {
            inputId,
            containerId,
            btnId,
            filterBarId,
            paginationId,
            fallbackRenderFn: fallbackFn
        };

        input.addEventListener('input', debounce(() => {
            if (!input.value.trim()) {
                resetSearchState(config);
            } else {
                fallbackFn();
            }
        }, 300));

        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSmartSearch(config);
            }
        });
    };

    setupSearchEvents(
        'search-input', 'heritage-grid', 'main-filter-bar', 'pagination-container',
        () => { STATE.currentPage = 1; renderHeritage(); }, 'clear-search-btn-heritage'
    );

    setupSearchEvents(
        'encyclopedia-search', 'encyclopedia-container', 'encyclopedia-filter-bar', 'encyclopedia-pagination',
        () => { searchEncyclopedia(); }, 'clear-search-btn'
    );

    // 11.5. Xử lý URL params
    const urlParams = new URLSearchParams(window.location.search);
    const initialTab = urlParams.get('tab');
    if (initialTab && ['heritage', 'encyclopedia', 'analyze'].includes(initialTab)) {
        setTimeout(() => switchView(initialTab), 500);
        history.replaceState(null, '', window.location.pathname);
    }

    // 11.6. Xử lý click điều hướng
    document.addEventListener('click', e => {
        const routeControl = e.target.closest('[data-route-encyclopedia="true"]');
        if (routeControl) {
            e.preventDefault();
            const route = {};
            if (routeControl.dataset.routeId) route.id = routeControl.dataset.routeId;
            if (routeControl.dataset.routeGroup) route.group = routeControl.dataset.routeGroup;
            if (routeControl.dataset.routeTitle) route.title = routeControl.dataset.routeTitle;
            if (routeControl.dataset.routeAuthor) route.author = routeControl.dataset.routeAuthor;
            if (routeControl.dataset.routeVolume) route.volume = routeControl.dataset.routeVolume;
            if (routeControl.dataset.routeSection) route.section = routeControl.dataset.routeSection;
            if (routeControl.dataset.routeQuery) route.query = routeControl.dataset.routeQuery;
            if (routeControl.dataset.routeAnchor) route.anchor = routeControl.dataset.routeAnchor;
            if (routeControl.dataset.routeHash) route.hash = routeControl.dataset.routeHash;
            if (routeControl.dataset.routeHref) route.href = routeControl.dataset.routeHref;
            if (routeControl.dataset.routeKey) route.key = routeControl.dataset.routeKey;
            if (routeControl.dataset.routeValue) route.value = routeControl.dataset.routeValue;
            gotoEncyclopediaById(route);
            return;
        }

        const navMenu = document.getElementById('navMenu');
        const menuBtn = document.querySelector('.mobile-menu-btn');
        if (navMenu?.classList.contains('show') && !navMenu.contains(e.target) && !menuBtn?.contains(e.target)) {
            navMenu.classList.remove('show');
            menuBtn?.setAttribute('aria-expanded', 'false');
        }
    });

    // 11.7. Settings Dialog
    const settingsDialog = document.getElementById('settings-modal');
    const btnOpenSettings = document.getElementById('btn-open-settings');
    const btnCloseSettings = document.getElementById('btn-close-settings');

    if (settingsDialog && btnOpenSettings && btnCloseSettings) {
        btnOpenSettings.addEventListener('click', () => {
            settingsDialog.showModal();
            checkStorageSize();
            setTimeout(() => refreshNetworkStatus(true), 200);
        });
        btnCloseSettings.addEventListener('click', () => {
            settingsDialog.close();
        });
        settingsDialog.addEventListener('click', (e) => {
            const dialogDimensions = settingsDialog.getBoundingClientRect();
            if (e.clientX < dialogDimensions.left || e.clientX > dialogDimensions.right || e.clientY < dialogDimensions.top || e.clientY > dialogDimensions.bottom) {
                settingsDialog.close();
            }
        });
    }

    // 11.8. NÚT TẢI OFFLINE
    const btnOfflineStart = document.getElementById('offline-btn-start');
    const btnOfflineCancel = document.getElementById('offline-btn-cancel');
    const btnOfflineClear = document.getElementById('offline-btn-clear');
    const progressSection = document.getElementById('offline-progress-section');
    const progressBar = document.getElementById('offline-progress-bar');
    const progressText = document.getElementById('offline-progress-text');
    const progressPercent = document.getElementById('offline-progress-percent');
    const progressTrack = document.getElementById('offline-progress-track');

    if (btnOfflineStart) {
        btnOfflineStart.addEventListener('click', async () => {
            btnOfflineStart.disabled = true;
            btnOfflineStart.textContent = "Đang tải...";
            if (progressSection) progressSection.style.display = 'block';
            if (progressBar) progressBar.style.width = '0%';
            if (progressPercent) progressPercent.textContent = '0%';
            if (progressText) progressText.textContent = 'Đang kiểm tra dữ liệu...';
            if (progressTrack) progressTrack.setAttribute('aria-valuenow', '0');
            if (btnOfflineCancel) {
                btnOfflineCancel.disabled = false;
                btnOfflineCancel.textContent = 'Hủy tải';
                btnOfflineCancel.style.display = 'block';
            }

            try {
                const result = await downloadAllOffline((percent, completed, total, failed) => {
                    if (progressBar) progressBar.style.width = `${percent}%`;
                    if (progressPercent) progressPercent.textContent = `${percent}%`;
                    if (progressText) progressText.textContent = `Đã xử lý ${completed}/${total} file (lỗi: ${failed})`;
                    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(percent));
                });

                if (result.success) {
                    if (result.status === 'up-to-date') {
                        await showAlert(result.message || 'Dữ liệu đã là mới nhất.', 'Đã cập nhật', 2000);
                    } else {
                        await showAlert(`Tải hoàn tất! Thành công: ${result.completed} file. Lỗi: ${result.failed} file.`, 'Hoàn tất', 3000);
                    }
                    if (progressSection) progressSection.style.display = 'none';
                } else {
                    await showAlert(
                        result.message || "Quá trình tải bị gián đoạn hoặc gặp lỗi.",
                        result.status === 'cancelled' ? 'Đã hủy' : 'Lỗi'
                    );
                }
            } catch (error) {
                console.error('[OFFLINE] Không thể hoàn tất tải dữ liệu:', error);
                await showAlert('Không thể hoàn tất tải dữ liệu offline. Hãy thử lại khi kết nối ổn định.', 'Lỗi');
            } finally {
                btnOfflineStart.disabled = false;
                btnOfflineStart.textContent = "Tải Toàn Bộ";
                if (btnOfflineCancel) {
                    btnOfflineCancel.style.display = 'none';
                    btnOfflineCancel.disabled = false;
                    btnOfflineCancel.textContent = 'Hủy tải';
                }
            }
        });
    }

    if (btnOfflineCancel) {
        btnOfflineCancel.addEventListener('click', () => {
            cancelDownload();
            btnOfflineCancel.disabled = true;
            btnOfflineCancel.textContent = 'Đang dừng...';
        });
    }

    if (btnOfflineClear) {
        btnOfflineClear.addEventListener('click', async () => {
            const isConfirmed = await showConfirm("Bạn có chắc chắn muốn xóa toàn bộ dữ liệu Offline?", "Xóa dữ liệu");
            if (isConfirmed) {
                await clearOfflineData();
                await showAlert("Đã xóa dữ liệu Offline thành công!", "Thành công", 2000);
                if (progressSection) progressSection.style.display = 'none';
                if (progressBar) progressBar.style.width = '0%';
                if (progressPercent) progressPercent.textContent = '0%';
                if (progressText) progressText.textContent = 'Sẵn sàng tải dữ liệu.';
                if (progressTrack) progressTrack.setAttribute('aria-valuenow', '0');
            }
        });
    }

    // 11.9. Khởi tạo sự kiện cho Bách Khoa
    bindEncyclopediaEvents();
    const encyclopediaFilterBar = document.getElementById('encyclopedia-filter-bar');
    encyclopediaFilterBar?.addEventListener('click', event => {
        const button = event.target?.closest?.('button[data-filter]');
        if (!button || !encyclopediaFilterBar.contains(button)) return;
        window.filterEncyclopediaGroup?.(button.dataset.filter, button);
    });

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
