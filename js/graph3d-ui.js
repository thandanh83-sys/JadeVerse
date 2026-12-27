function byId(id) {
    return document.getElementById(id);
}

function appendMeta(container, label, value) {
    if (value === null || value === undefined || value === '') return;
    const row = document.createElement('div');
    row.className = 'detail-row';
    const key = document.createElement('span');
    key.className = 'detail-key';
    key.textContent = label;
    const text = document.createElement('span');
    text.className = 'detail-value';
    text.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    row.append(key, text);
    container.append(row);
}

function renderDetails(node) {
    const host = byId('node-detail');
    const title = byId('detail-title');
    const type = byId('detail-type');
    const summary = byId('detail-summary');
    const meta = byId('detail-meta');
    meta.replaceChildren();
    if (!node) {
        title.textContent = 'Mộc trong không gian Bạch Ngọc';
        type.textContent = 'CHỌN MỘT NÚT HOẶC BỘ PHẬN CƠ THỂ';
        summary.textContent = 'Chạm vào Mộc để xem đầu, thân, tay và chân. Chọn một nút đồ thị để xem nhiệm vụ, nguồn và các quan hệ được khai báo.';
        appendMeta(meta, 'Nguyên tắc', 'Mỗi nút được dựng từ manifest hoặc registry; cạnh minh họa kiến trúc không phải log request thật.');
        return;
    }
    title.textContent = node.label || node.id;
    type.textContent = String(node.type || 'body_part').replace(/_/g, ' ').toLocaleUpperCase('vi');
    summary.textContent = node.summary || '';
    appendMeta(meta, 'ID', node.id);
    const properties = node.properties || {};
    const preferred = [
        ['Đường dẫn', properties.path || properties.sourcePath || properties.nativeImplementationPath || properties.sourceDirectory],
        ['Trạng thái', properties.status || properties.activationStatus || properties.sourceStatus],
        ['Miền', properties.domain || properties.family || properties.key],
        ['Được đăng ký runtime', properties.runtimeRegistered],
        ['Có trong catalog', properties.catalogDeclared],
        ['Triển khai native', properties.nativeImplementation],
        ['Nguồn', properties.source || properties.registrySource],
        ['Giấy phép', properties.license],
        ['SHA-256', properties.sha256],
        ['Số bản ghi', properties.recordCount]
    ];
    for (const [label, value] of preferred) appendMeta(meta, label, value);
    for (const [key, value] of Object.entries(properties)) {
        if (preferred.some(item => item[0].toLocaleLowerCase('vi') === key.toLocaleLowerCase('vi'))) continue;
        if (value === null || value === undefined || value === '') continue;
        appendMeta(meta, key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' '), value);
    }
}

export function mountGraphUI(viewer, initialData) {
    let data = initialData || null;
    let mode = 'files';
    const searchInput = byId('graph-search');
    const searchResults = byId('search-results');
    const hoverCard = byId('graph-hover');

    const modeLabel = () => {
        if (mode === 'files') return 'TOÀN BỘ TỆP';
        return 'TRÍ TUỆ MỘC';
    };

    const updateModeUI = () => {
        byId('mode-files').setAttribute('aria-pressed', String(mode === 'files'));
        byId('mode-moc').setAttribute('aria-pressed', String(mode === 'moc'));
        byId('graph-mode-label').textContent = modeLabel();
        byId('graph-stats').textContent = mode === 'files'
            ? data.files.stats.files.toLocaleString('vi-VN') + ' tệp · ' + data.files.nodes.length.toLocaleString('vi-VN') + ' nút · ' + data.files.edges.length.toLocaleString('vi-VN') + ' cạnh'
            : data.moc.stats.capabilities + ' năng lực · ' + data.moc.stats.skills + ' skill packages · ' + data.moc.stats.securitySkills + ' security skills';
    };

    const setMode = nextMode => {
        if (!data || (nextMode !== 'files' && nextMode !== 'moc')) return;
        mode = nextMode;
        viewer.setMode(mode, mode === 'files' ? data.files : data.moc);
        updateModeUI();
        renderDetails(null);
        searchResults.replaceChildren();
        hoverCard.hidden = true;
        if (mode === 'moc') {
            byId('sim-dock').hidden = false;
            setScenario();
        } else {
            byId('sim-dock').hidden = true;
        }
    };

    const showDetails = node => renderDetails(node);

    const showHover = (node, x, y) => {
        if (!node) {
            hoverCard.hidden = true;
            return;
        }
        hoverCard.hidden = false;
        byId('hover-title').textContent = node.label || node.id;
        byId('hover-subtitle').textContent = node.type + ' · ' + node.id;
        const box = byId('graph-stage').getBoundingClientRect();
        const left = Math.min(Math.max(10, x - box.left + 14), box.width - 290);
        const top = Math.min(Math.max(10, y - box.top + 14), box.height - 100);
        hoverCard.style.left = left + 'px';
        hoverCard.style.top = top + 'px';
    };

    const setScenario = () => {
        const scenario = byId('scenario-select').value;
        viewer.setScenario(scenario);
        showSimulation(viewer.getSimulationState());
    };

    const showSimulation = state => {
        if (!state) return;
        const status = state.playing ? 'ĐANG PHÁT' : state.step >= state.total && state.total > 0 ? 'ĐÃ HOÀN TẤT' : 'TẠM DỪNG';
        byId('simulation-status').textContent = status + ' · ' + state.current;
        byId('simulation-progress').textContent = state.total > 0
            ? 'Bước ' + Math.min(state.step + 1, state.total + 1) + ' / ' + (state.total + 1)
            : 'Chưa có tuyến mô phỏng';
        byId('simulation-fill').style.width = (state.total > 0 ? ((state.step + state.progress) / state.total) * 100 : 0) + '%';
        byId('simulation-play').textContent = state.playing ? 'Ⅱ Tạm dừng' : '▶ Chạy mô phỏng';
    };

    const setData = nextData => {
        data = nextData;
        updateModeUI();
        renderDetails(null);
    };

    byId('mode-files').addEventListener('click', () => setMode('files'));
    byId('mode-moc').addEventListener('click', () => setMode('moc'));
    byId('scenario-select').addEventListener('change', setScenario);
    byId('simulation-play').addEventListener('click', () => viewer.playSimulation());
    byId('simulation-prev').addEventListener('click', () => viewer.stepSimulation(-1));
    byId('simulation-next').addEventListener('click', () => viewer.stepSimulation(1));
    byId('dock-collapse').addEventListener('click', () => {
        const dock = byId('sim-dock');
        const collapsed = dock.classList.toggle('is-collapsed');
        byId('sim-controls').hidden = collapsed;
        byId('dock-collapse').textContent = collapsed ? 'Mở điều khiển' : 'Thu gọn';
        byId('dock-collapse').setAttribute('aria-expanded', String(!collapsed));
    });
    byId('graph-fullscreen').addEventListener('click', async () => {
        const shell = byId('graph-shell');
        try {
            if (!document.fullscreenElement) await shell.requestFullscreen();
            else await document.exitFullscreen();
        } catch (error) {
            byId('simulation-status').textContent = 'Trình duyệt không cho phép toàn màn hình.';
        }
    });
    byId('graph-reset').addEventListener('click', () => {
        viewer.controls.target.set(0, 1.25, 0);
        viewer.camera.position.set(mode === 'moc' ? 10 : 13, mode === 'moc' ? 7 : 8, mode === 'moc' ? 16 : 20);
        viewer.controls.update();
        viewer.select(null);
        renderDetails(null);
    });
    byId('graph-search-clear').addEventListener('click', () => {
        searchInput.value = '';
        searchResults.replaceChildren();
        viewer.select(null);
        renderDetails(null);
    });
    searchInput.addEventListener('input', () => {
        searchResults.replaceChildren();
        const matches = viewer.search(searchInput.value);
        for (const node of matches.slice(0, 20)) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'search-result';
            const label = document.createElement('span');
            label.textContent = node.label || node.id;
            const kind = document.createElement('small');
            kind.textContent = node.type;
            button.append(label, kind);
            button.addEventListener('click', () => {
                viewer.select(node);
                viewer.controls.target.copy(node.position);
                viewer.controls.update();
                showDetails(node);
                searchResults.replaceChildren();
            });
            searchResults.append(button);
        }
        if (searchInput.value.trim() && !matches.length) {
            const empty = document.createElement('p');
            empty.className = 'search-empty';
            empty.textContent = 'Không có nút phù hợp trong snapshot này.';
            searchResults.append(empty);
        }
    });

    setData(data);
    renderDetails(null);
    setMode('files');
    return { setData, setMode, showDetails, showHover, showSimulation };
}
