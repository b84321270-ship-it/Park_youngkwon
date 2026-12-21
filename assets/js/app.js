const {
    works: worksData,
    exhibitions: exhibitionsData,
    recycleBinCv: recycleBinCvItems,
    secretNotes: secretNotesData,
    popups: popupConfig
} = window.ARCHIVE_DATA;

/* =========================================================
   공통 창 최상단(z-index) 포커스 관리
   ========================================================= */
let topZIndex = 200;
let subWindowOpenedAt = 0;

function escapeHtml(str = '') {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function escapeAttr(str = '') {
    return escapeHtml(str)
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function bringToFront(el) {
    if (!el) return;
    el.style.zIndex = ++topZIndex;
}

function handleMainWindowClick(e) {
    e.stopPropagation();
    const mainWin = document.getElementById('myWindow');
    const subWin = document.getElementById('subWindow');

    if (subWin && subWin.style.display === 'flex') {
        if (Date.now() - subWindowOpenedAt < 80) {
            return;
        }
        const rect = subWin.getBoundingClientRect();
        if (
            e.clientX >= rect.left && e.clientX <= rect.right &&
            e.clientY >= rect.top && e.clientY <= rect.bottom
        ) {
            bringToFront(subWin);
            return;
        }
    }

    bringToFront(mainWin);
}

function handleSubWindowClick(e) {
    e.stopPropagation();
    const subWin = document.getElementById('subWindow');
    bringToFront(subWin);
}

function bindTitleBarFocusHandlers() {
    document.querySelectorAll('.title-bar[data-focus-target]').forEach(bar => {
        const targetId = bar.getAttribute('data-focus-target');
        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;

        const raiseWindow = (e) => {
            if (e.target.closest('.win-btn')) return;
            e.stopPropagation();
            bringToFront(targetEl);
        };

        bar.addEventListener('mousedown', raiseWindow);
        bar.addEventListener('click', raiseWindow);
    });
}

/* =========================================================
   모바일 세로 모드 XP 회전 안내 팝업 & 화면 회전/리사이즈 대응
   ========================================================= */
const ROTATE_SESSION_KEY = 'xp_rotate_dismissed_session';

function getRotatePopupElements() {
    return {
        overlay: document.getElementById('xp-rotate-overlay'),
        btnOk: document.getElementById('xp-rotate-ok'),
        btnClose: document.getElementById('xp-rotate-close'),
        btnDismissSession: document.getElementById('xp-rotate-dismiss-session')
    };
}

function isMobilePortrait() {
    const isTouch =
        window.matchMedia('(hover: none) and (pointer: coarse)').matches ||
        navigator.maxTouchPoints > 0;
    const isPortrait =
        window.matchMedia('(orientation: portrait)').matches ||
        window.innerHeight > window.innerWidth;
    const isNarrowScreen = Math.min(window.screen.width || 0, window.innerWidth) <= 900;
    return isTouch && isPortrait && isNarrowScreen;
}

function hideRotatePopupOnce() {
    const { overlay } = getRotatePopupElements();
    if (overlay) overlay.hidden = true;
}

function dismissRotatePopupForSession() {
    sessionStorage.setItem(ROTATE_SESSION_KEY, '1');
    hideRotatePopupOnce();
}

function syncRotatePopup() {
    const { overlay } = getRotatePopupElements();
    if (!overlay) return;

    if (!isMobilePortrait()) {
        sessionStorage.removeItem(ROTATE_SESSION_KEY);
        overlay.hidden = true;
        return;
    }

    const dismissed = sessionStorage.getItem(ROTATE_SESSION_KEY) === '1';
    overlay.hidden = dismissed;
}

function bindRotatePopupEvents() {
    const { overlay, btnOk, btnClose, btnDismissSession } = getRotatePopupElements();
    if (!overlay || overlay.dataset.bound === '1') return;

    overlay.dataset.bound = '1';
    overlay.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    btnOk?.addEventListener('click', (e) => {
        e.stopPropagation();
        hideRotatePopupOnce();
    });
    btnClose?.addEventListener('click', (e) => {
        e.stopPropagation();
        hideRotatePopupOnce();
    });
    btnDismissSession?.addEventListener('click', (e) => {
        e.stopPropagation();
        dismissRotatePopupForSession();
    });
}

function syncLayoutForViewport() {
    bindRotatePopupEvents();
    syncRotatePopup();

    if (pinnedSpreadCoords) {
        pinnedSpreadCoords = pinnedSpreadCoords.map(pt =>
            clampSafePosition(pt.x, pt.y, 300, 115, false)
        );
        const popups = document.querySelectorAll('#errorPopupLayer .xp-error-popup[data-spread="1"]');
        popups.forEach((el, idx) => {
            const pt = pinnedSpreadCoords[idx % pinnedSpreadCoords.length];
            if (pt) {
                el.style.left = `${pt.x}px`;
                el.style.top = `${pt.y}px`;
            }
        });
    }
}

/* =========================================================
   블루스크린 + 완전 흰 화면 찰나 점멸 제어
   ========================================================= */
let flashTimers = [];

function triggerBriefBsodAndWhiteFlash() {
    stopFlashSequence();
    const bsod = document.getElementById('xpBsodFlash');
    const white = document.getElementById('xpWhiteFlash');
    if (!bsod || !white) return;

    const setMode = (mode) => {
        bsod.classList.toggle('visible', mode === 'bsod');
        white.classList.toggle('visible', mode === 'white');
    };

    const steps = [
        [0, 'bsod'],
        [42, 'white'],
        [74, 'bsod'],
        [112, 'white'],
        [140, 'bsod'],
        [178, 'white'],
        [202, 'bsod'],
        [224, 'none']
    ];

    steps.forEach(([ms, mode]) => {
        flashTimers.push(setTimeout(() => setMode(mode), ms));
    });
}

function stopFlashSequence() {
    flashTimers.forEach(t => clearTimeout(t));
    flashTimers = [];
    const bsod = document.getElementById('xpBsodFlash');
    const white = document.getElementById('xpWhiteFlash');
    if (bsod) bsod.classList.remove('visible');
    if (white) white.classList.remove('visible');
}

/* =========================================================
   좌표 계산 유틸
   ========================================================= */
function isRectForbidden(x, y, w, h, allowOccasionalLeftOverlap = false) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pRight = x + w;
    const pBottom = y + h;

    const hitRightBird =
        x < vw && pRight > Math.max(0, vw - 265) &&
        y < vh && pBottom > Math.max(0, vh - 245);
    if (hitRightBird) return true;

    const hitLeftIcons =
        x < 120 && pRight > 0 &&
        y < 295 && pBottom > 20;

    if (!hitLeftIcons) return false;
    if (allowOccasionalLeftOverlap && Math.random() < 0.25) {
        return false;
    }
    return true;
}

function clampSafePosition(x, y, popupW = 300, popupH = 115, allowOccasionalLeftOverlap = false) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;

    let sx = Math.min(Math.max(margin, x), Math.max(margin, vw - popupW - margin));
    let sy = Math.min(Math.max(margin, y), Math.max(margin, vh - popupH - margin));

    if (isRectForbidden(sx, sy, popupW, popupH, allowOccasionalLeftOverlap)) {
        sx = Math.min(Math.max(130, sx), Math.max(130, vw - popupW - margin));
        sy = Math.min(Math.max(margin, sy), Math.max(margin, vh - 260 - popupH));
    }
    return { x: sx, y: sy };
}

/* =========================================================
   폭주 팝업 콘텐츠 생성기
   ========================================================= */
function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function randomHex(len = 4) {
    let out = '';
    for (let i = 0; i < len; i++) {
        out += Math.floor(Math.random() * 16).toString(16).toUpperCase();
    }
    return out;
}

function generateMixedCrashPopupSpec(index) {
    if (index % 2 === 0) {
        return { ...pickRandom(popupConfig.errorPresets) };
    }

    const compact = Math.random() < 0.35;
    const e1 = pickRandom(popupConfig.weirdEmojis);
    const e2 = pickRandom(popupConfig.weirdEmojis);
    const sym = pickRandom(popupConfig.weirdSymbols);
    const phrase = pickRandom(popupConfig.weirdPhrases);
    const hexA = randomHex(4);
    const hexB = randomHex(4);

    const titleTemplates = [
        `${e1} ${sym} 0x${hexA}`,
        `${pickRandom(popupConfig.weirdTitles)} ${e2}`,
        `[${hexA}] ${sym}${e1}`,
        `ERR://${phrase.slice(0, 14)} ${e1}`
    ];

    const messageTemplates = [
        `${e1} <b>${phrase}</b><br><span style="font-family:monospace;">${sym} [0x${hexA}->0x${hexB}] ${e2}</span>`,
        `${sym} ${e1} <i>${phrase}</i> ${e2}<br><span style="color:#7a0000;font-family:monospace;">ERR_0x${hexA}${hexB}</span>`,
        `<span style="font-family:monospace;">${e1}${e2} ${sym}</span><br>${phrase} <b>${sym}</b> ${e1}`,
        `${e1} <b>0x${hexA}</b>: ${phrase}<br>${e2} ${sym} (${randomHex(2)}%) ${e2}`
    ];

    return {
        title: pickRandom(titleTemplates),
        message: pickRandom(messageTemplates),
        icon: pickRandom(popupConfig.icons),
        compact
    };
}

/* =========================================================
   오류 팝업 시스템
   ========================================================= */
let popupDismissCount = 0;
let pinnedSpreadCoords = null;
let respawnTimer = null;
let crashFinishTimer = null;
let cascadeTimers = [];
let isCrashMode = false;

function buildSpreadCoordinates(shiftX = 0, shiftY = 0) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = 300;
    const h = 115;

    const rawSlots = [
        { x: vw * 0.24 + shiftX, y: vh * 0.14 + shiftY },
        { x: vw * 0.24 + 26 + shiftX, y: vh * 0.14 + 20 + shiftY },
        { x: vw * 0.56 + shiftX, y: vh * 0.18 + shiftY },
        { x: vw * 0.56 - 24 + shiftX, y: vh * 0.18 + 24 + shiftY },
        { x: vw * 0.36 + shiftX, y: vh * 0.44 + shiftY },
        { x: vw * 0.36 + 32 + shiftX, y: vh * 0.44 - 18 + shiftY },
        { x: vw * 0.68 + shiftX, y: vh * 0.48 + shiftY }
    ];

    return rawSlots.map(pt => clampSafePosition(pt.x, pt.y, w, h, false));
}

function ensureSpreadCoordinates(pickNewRandomSpread = false) {
    if (pickNewRandomSpread || !pinnedSpreadCoords) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rx = Math.floor((Math.random() - 0.5) * Math.max(40, vw * 0.08));
        const ry = Math.floor((Math.random() - 0.5) * Math.max(30, vh * 0.07));
        pinnedSpreadCoords = buildSpreadCoordinates(rx, ry);
    } else {
        pinnedSpreadCoords = pinnedSpreadCoords.map(pt => clampSafePosition(pt.x, pt.y, 300, 115, false));
    }
    return pinnedSpreadCoords;
}

function createXpPopup({ title, message, icon, x, y, isPersistent, compact }) {
    const layer = document.getElementById('errorPopupLayer');
    if (!layer) return null;

    const popup = document.createElement('div');
    popup.className = 'xp-error-popup' + (compact ? ' compact-fatal' : '');
    bringToFront(popup);

    if (typeof x === 'number' && typeof y === 'number') {
        popup.style.left = `${x}px`;
        popup.style.top = `${y}px`;
    } else {
        const safe = clampSafePosition(240, 140, compact ? 204 : 300, 115, false);
        popup.style.left = `${safe.x}px`;
        popup.style.top = `${safe.y}px`;
    }

    const iconHtml = icon ? `<img src="${icon}" alt="">` : '';

    popup.innerHTML = `
        <div class="xp-error-titlebar">
            <span class="xp-error-title-text">${title}</span>
            <div class="xp-error-close" title="닫기">×</div>
        </div>
        <div class="xp-error-body">
            <div class="xp-error-msg-row">
                ${iconHtml}
                <div class="xp-error-msg-text">${message}</div>
            </div>
            <button type="button" class="xp-error-ok-btn">확인</button>
        </div>
    `;

    popup.addEventListener('mousedown', function(e) {
        e.stopPropagation();
        bringToFront(popup);
    });
    popup.addEventListener('click', function(e) {
        e.stopPropagation();
        bringToFront(popup);
    });

    const handleDismiss = function(e) {
        e.stopPropagation();
        popup.remove();

        if (isPersistent) {
            popupDismissCount += 1;

            if (popupDismissCount >= 3) {
                popupDismissCount = 0;
                triggerCascadeCrash();
            } else {
                clearTimeout(respawnTimer);
                respawnTimer = setTimeout(() => {
                    const remainingSpread = document.querySelectorAll('#errorPopupLayer .xp-error-popup[data-spread="1"]').length;
                    if (remainingSpread === 0) {
                        spawnSpreadPopups(false);
                    }
                }, 50);
            }
        }
    };

    popup.querySelector('.xp-error-close').addEventListener('click', handleDismiss);
    popup.querySelector('.xp-error-ok-btn').addEventListener('click', handleDismiss);

    layer.appendChild(popup);
    return popup;
}

function clearSpreadPopups() {
    const layer = document.getElementById('errorPopupLayer');
    if (!layer) return;
    layer.querySelectorAll('.xp-error-popup[data-spread="1"]').forEach(el => el.remove());
}

function spawnSpreadPopups(pickNewRandomSpread = false) {
    clearSpreadPopups();

    const coords = ensureSpreadCoordinates(pickNewRandomSpread);
    const templates = popupConfig.spreadTemplates;

    coords.forEach((pt, idx) => {
        const tpl = templates[idx % templates.length];
        const el = createXpPopup({
            title: tpl.title,
            message: tpl.msg,
            icon: tpl.icon,
            x: pt.x,
            y: pt.y,
            isPersistent: true,
            compact: false
        });
        if (el) {
            el.dataset.spread = '1';
            el.style.zIndex = 300 + idx;
        }
    });
    topZIndex = Math.max(topZIndex, 310);
}

function triggerCascadeCrash() {
    isCrashMode = true;
    clearTimeout(respawnTimer);
    clearTimeout(crashFinishTimer);
    clearSpreadPopups();
    triggerBriefBsodAndWhiteFlash();

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const totalPopups = 34;
    const stepMs = 45;

    for (let i = 0; i < totalPopups; i++) {
        const t = setTimeout(() => {
            const spec = generateMixedCrashPopupSpec(i);
            const w = spec.compact ? 204 : 300;
            const h = 115;

            let rawX, rawY;
            if (i < 12) {
                rawX = vw * 0.22 + i * 24;
                rawY = vh * 0.16 + i * 22;
            } else if (i < 22) {
                const k = i - 12;
                rawX = vw * 0.66 - k * 26;
                rawY = vh * 0.20 + k * 24;
            } else {
                rawX = Math.floor(Math.random() * Math.max(20, vw - w - 20)) + 10;
                rawY = Math.floor(Math.random() * Math.max(20, vh - h - 20)) + 10;
            }

            const safePt = clampSafePosition(rawX, rawY, w, h, true);

            createXpPopup({
                title: spec.title,
                message: spec.message,
                icon: spec.icon,
                x: safePt.x,
                y: safePt.y,
                isPersistent: false,
                compact: spec.compact
            });
        }, i * stepMs);

        cascadeTimers.push(t);
    }

    crashFinishTimer = setTimeout(() => {
        isCrashMode = false;
        spawnSpreadPopups(true);
    }, totalPopups * stepMs + 300);
}

function clearAllErrorPopups() {
    cascadeTimers.forEach(t => clearTimeout(t));
    cascadeTimers = [];
    clearTimeout(crashFinishTimer);
    stopFlashSequence();
    const layer = document.getElementById('errorPopupLayer');
    if (layer) {
        layer.querySelectorAll('.xp-error-popup:not([data-spread="1"])').forEach(el => el.remove());
    }
    isCrashMode = false;
    spawnSpreadPopups(false);
}

/* =========================================================
   아카이브 렌더링 기능
   ========================================================= */
let currentWorksFilter = 'all';

function setStatusText(text, zoneText = '🌐 인터넷') {
    const statusEl = document.getElementById('winStatusText');
    const zoneEl = document.getElementById('winZoneText');
    if (statusEl) statusEl.innerText = text;
    if (zoneEl) zoneEl.innerText = zoneText;
}

function getPureTitle(titleStr) {
    const match = titleStr.match(/<([^>]+)>/);
    return match ? match[1] : titleStr;
}

function renderWorksGrid(filterYear = 'all') {
    currentWorksFilter = filterYear;
    const gridEl = document.getElementById('worksGridContainer');
    const tocEl = document.getElementById('wikiTocList');
    const countEl = document.getElementById('wikiWorksCount');
    if (!gridEl) return;

    const filtered = worksData
        .map((work, originalIndex) => ({ ...work, originalIndex }))
        .filter(work => filterYear === 'all' || work.year === filterYear);

    gridEl.innerHTML = filtered.map(work => {
        const pureName = getPureTitle(work.title);
        return `
            <div class="news-link-item" id="work-card-${work.originalIndex}"
                 onclick="event.stopPropagation(); openWorkDetail(${work.originalIndex})"
                 onmouseenter="setStatusText('http://www.yongoo-archive.com/works/${encodeURIComponent(pureName)}')"
                 onmouseleave="setStatusText('총 ${filtered.length}개 항목 (${filterYear === 'all' ? '전체' : filterYear + '년'})')">
                <div class="wiki-thumb-img-wrap">
                    <img src="${escapeAttr(work.fullImg)}" alt="${escapeAttr(pureName)}">
                </div>
                <div class="wiki-caption-row">
                    <div class="work-caption">${escapeHtml(work.title)}</div>
                    <div class="wiki-magnify-icon" title="상세 보기"></div>
                </div>
            </div>
        `;
    }).join('');

    if (tocEl) {
        tocEl.innerHTML = filtered.map(work => {
            const pureName = getPureTitle(work.title);
            return `<li class="wiki-nav-item" onclick="event.stopPropagation(); jumpToWorkCard(${work.originalIndex})">· ${escapeHtml(pureName)}</li>`;
        }).join('');
    }

    if (countEl) {
        countEl.innerText = `총 ${filtered.length}점 수록 (${filterYear === 'all' ? '전체 연도' : filterYear + '년 제작'})`;
    }

    document.querySelectorAll('.wiki-year-filter').forEach(el => {
        el.classList.toggle('active', el.dataset.year === filterYear);
    });

    setStatusText(`총 ${filtered.length}개 항목 (${filterYear === 'all' ? '전체' : filterYear + '년'})`);
}

function jumpToWorkCard(originalIndex) {
    const scrollContainer = document.getElementById('wikiWorksScrollArea');
    const targetCard = document.getElementById(`work-card-${originalIndex}`);
    if (!scrollContainer || !targetCard) return;

    scrollContainer.scrollTo({
        top: targetCard.offsetTop - 20,
        behavior: 'smooth'
    });

    targetCard.classList.add('highlight-flash');
    setTimeout(() => {
        targetCard.classList.remove('highlight-flash');
    }, 900);
}

function selectCvRow(el, text, url = '') {
    document.querySelectorAll('.xp-file-row').forEach(row => row.classList.remove('selected'));
    el.classList.add('selected');

    if (url) {
        setStatusText(url, '🌐 인터넷');
        window.open(url, '_blank', 'noopener,noreferrer');
    } else {
        setStatusText(text, '내 컴퓨터');
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(() => {});
        }
    }
}

function renderFolderTree(activeKey) {
    const nodes = [
        { key: 'desktop', indent: '', icon: 'https://win98icons.alexmeub.com/icons/png/desktop-2.png', label: '바탕 화면' },
        { key: 'docs', indent: 'indent-1', icon: 'https://win98icons.alexmeub.com/icons/png/directory_closed-4.png', label: '내 문서' },
        { key: 'computer', indent: 'indent-1', icon: 'https://win98icons.alexmeub.com/icons/png/computer_explorer-4.png', label: '내 컴퓨터' },
        { key: 'c-drive', indent: 'indent-2', icon: 'https://win98icons.alexmeub.com/icons/png/hard_disk_drive-2.png', label: '로컬 디스크 (C:)' },
        ...(activeKey === 'recycle'
            ? [{ key: 'recycle', indent: 'indent-1', icon: 'https://win98icons.alexmeub.com/icons/png/recycle_bin_full-4.png', label: '휴지통' }]
            : [
                { key: 'secret', indent: 'indent-3', icon: 'https://win98icons.alexmeub.com/icons/png/directory_open_file_mydocs-4.png', label: '직박구리' },
                { key: 'prog', indent: 'indent-2', icon: 'https://win98icons.alexmeub.com/icons/png/directory_closed-4.png', label: 'Program Files' },
                { key: 'win', indent: 'indent-2', icon: 'https://win98icons.alexmeub.com/icons/png/directory_closed-4.png', label: 'WINDOWS' }
            ])
    ];

    const nodesHtml = nodes.map(n => `
        <div class="xp-tree-node ${n.indent} ${n.key === activeKey ? 'selected' : ''}">
            <img src="${n.icon}" alt="">
            <span>${n.label}</span>
        </div>
    `).join('');

    return `
        <div class="xp-folder-tree-pane">
            <div class="xp-folder-tree-header">
                <span>폴더</span>
                <span class="xp-folder-tree-close">×</span>
            </div>
            <div class="xp-folder-tree-body">${nodesHtml}</div>
        </div>
    `;
}

function openWindow(title) {
    const windowEl = document.getElementById('myWindow');
    const bodyArea = document.getElementById('windowBodyArea');
    windowEl.style.display = 'flex';
    bringToFront(windowEl);
    closeSubWindow();

    document.getElementById('windowTitle').innerText = title;

    let iconSrc = '';
    let contentHtml = '';
    let addressUrl = '';

    if (title === '박용권 작품') {
        bodyArea.style.overflowY = 'hidden';
        iconSrc = 'https://win98icons.alexmeub.com/icons/png/msie1-0.png';
        addressUrl = 'http://www.yongoo-archive.com/works';

        const years = [...new Set(worksData.map(w => w.year))].sort((a, b) => Number(b) - Number(a));
        const yearFiltersHtml = [
            `<li class="wiki-nav-item wiki-year-filter active" data-year="all" onclick="event.stopPropagation(); renderWorksGrid('all')">전체 작품 (${worksData.length})</li>`,
            ...years.map(yr => {
                const count = worksData.filter(w => w.year === yr).length;
                return `<li class="wiki-nav-item wiki-year-filter" data-year="${escapeAttr(yr)}" onclick="event.stopPropagation(); renderWorksGrid('${escapeAttr(yr)}')">${escapeHtml(yr)}년 작업 (${count})</li>`;
            })
        ].join('');

        contentHtml = `
            <div class="wiki-works-wrap">
                <div class="wiki-sidebar">
                    <div class="wiki-sidebar-logo">
                        <div class="wiki-sidebar-logo-title">YONGOO-WIKI</div>
                        <div class="wiki-sidebar-logo-sub">박용권 작품 아카이브</div>
                    </div>

                    <div class="wiki-nav-group">
                        <div class="wiki-nav-heading">연도별 분류</div>
                        <ul class="wiki-nav-list">${yearFiltersHtml}</ul>
                    </div>

                    <div class="wiki-nav-group">
                        <div class="wiki-nav-heading">작품 목차</div>
                        <ul class="wiki-nav-list" id="wikiTocList"></ul>
                    </div>
                </div>

                <div class="wiki-main-area" id="wikiWorksScrollArea">
                    <div class="wiki-page-header">
                        <h2>작품 목록 (Works)</h2>
                        <span class="wiki-page-sub" id="wikiWorksCount">총 ${worksData.length}점 수록</span>
                    </div>
                    <div class="wiki-notice-bar">
                        각 작품 썸네일을 클릭하면 원화 이미지와 작업 노트가 별도 창으로 열립니다.
                    </div>
                    <div class="news-links-section" id="worksGridContainer"></div>
                </div>
            </div>
        `;
    } else if (title === '박용권 전시') {
        bodyArea.style.overflowY = 'hidden';
        iconSrc = 'https://win98icons.alexmeub.com/icons/png/computer_explorer-4.png';
        addressUrl = 'http://www.yongoo-archive.com/exhibition';
        setStatusText(`전시 아카이브 (${exhibitionsData.length}개 항목)`);

        const navHtml = exhibitionsData.map((exh, idx) => `
            <div class="xp-exhibition-nav-item ${idx === 0 ? 'active' : ''}"
                 data-target="${escapeAttr(exh.id)}"
                 onclick="event.stopPropagation(); scrollToExhibition('${escapeAttr(exh.id)}')">
                ${escapeHtml(exh.navLabel)}
            </div>
        `).join('');

        const blocksHtml = exhibitionsData.map((exh, idx) => {
            const clickAttr = exh.openDetailOnClick
                ? `onclick="event.stopPropagation(); openExhibitionDetail(${idx})"`
                : '';
            const visualHtml = exh.posterImg
                ? `<img src="${escapeAttr(exh.posterImg)}" alt="${escapeAttr(exh.navLabel)}" class="exhibition-poster-img">`
                : `<div class="exhibition-poster-placeholder">${escapeHtml(exh.placeholderText || exh.navLabel)}</div>`;

            return `
                <div class="exhibition-poster-block" id="${escapeAttr(exh.id)}">
                    <a href="javascript:void(0);" ${clickAttr}
                       onmouseenter="setStatusText('http://www.yongoo-archive.com/exhibition/${escapeAttr(exh.slug)}')"
                       onmouseleave="setStatusText('전시 아카이브 (${exhibitionsData.length}개 항목)')">
                        ${visualHtml}
                        ${escapeHtml(exh.displayTitle)}
                    </a>
                </div>
            `;
        }).join('');

        contentHtml = `
            <div class="exhibition-explorer-wrap">
                <div class="xp-task-pane">
                    <div class="xp-task-box">
                        <div class="xp-task-box-header">
                            <span>전시 목록</span>
                            <span class="xp-task-box-header-btn">▲</span>
                        </div>
                        <div class="xp-task-box-body">${navHtml}</div>
                    </div>
                </div>
                <div class="exhibition-scroll-area" id="exhibitionScrollArea" onscroll="updateActiveExhibition()">
                    ${blocksHtml}
                </div>
            </div>
        `;
    } else if (title === '작가 cv') {
        bodyArea.style.overflowY = 'hidden';
        document.getElementById('windowTitle').innerText = '휴지통';
        iconSrc = 'https://win98icons.alexmeub.com/icons/png/recycle_bin_full-4.png';
        addressUrl = '휴지통';
        setStatusText(`${recycleBinCvItems.length}개의 개체`, '내 컴퓨터');

        const rowsHtml = recycleBinCvItems.map(item => {
            const rowClasses = [
                'xp-file-row',
                item.isHeading ? 'cv-heading-row' : '',
                item.indent ? 'cv-sub-row' : '',
                item.url ? 'cv-link-row' : ''
            ].filter(Boolean).join(' ');

            const branchHtml = item.indent ? '<span class="xp-tree-branch">└</span>' : '';
            const hoverStatus = item.url ? `${item.url}  (클릭하여 새 탭으로 이동)` : `${item.name}  (${item.type})`;
            const hoverZone = item.url ? '🌐 인터넷' : '내 컴퓨터';

            return `
                <div class="${rowClasses}"
                     onclick="event.stopPropagation(); selectCvRow(this, '${escapeAttr(item.name)}', '${escapeAttr(item.url || '')}')"
                     onmouseenter="setStatusText('${escapeAttr(hoverStatus)}', '${hoverZone}')"
                     onmouseleave="setStatusText('${recycleBinCvItems.length}개의 개체', '내 컴퓨터')">
                    <div class="xp-file-cell" title="${escapeAttr(item.url || item.name)}">
                        ${branchHtml}
                        <img src="${escapeAttr(item.icon)}" alt="${escapeAttr(item.type)}">
                        <span class="xp-file-name-badge">${escapeHtml(item.name)}</span>
                    </div>
                    <div class="xp-file-cell" title="${escapeAttr(item.origin)}">${escapeHtml(item.origin)}</div>
                    <div class="xp-file-cell">${escapeHtml(item.deleted)}</div>
                    <div class="xp-file-cell">${escapeHtml(item.type)}</div>
                </div>
            `;
        }).join('');

        contentHtml = `
            <div class="xp-recycle-wrap">
                ${renderFolderTree('recycle')}
                <div class="xp-file-list-pane">
                    <div class="xp-file-list-header">
                        <div class="xp-file-col-head">이름</div>
                        <div class="xp-file-col-head">원래 위치</div>
                        <div class="xp-file-col-head">삭제한 날짜</div>
                        <div class="xp-file-col-head">유형</div>
                    </div>
                    <div class="xp-file-list-body">${rowsHtml}</div>
                </div>
            </div>
        `;
    } else if (title === '쉿,,') {
        bodyArea.style.overflowY = 'hidden';
        document.getElementById('windowTitle').innerText = '직박구리';
        iconSrc = 'https://win98icons.alexmeub.com/icons/png/directory_open_file_mydocs-4.png';
        addressUrl = 'C:\\직박구리';
        setStatusText(`${secretNotesData.length}개의 개체`, '내 컴퓨터');

        const secretRowsHtml = secretNotesData.map((note, idx) => `
            <div class="xp-file-row explorer-5col"
                 onclick="event.stopPropagation(); openSecretNote(this, ${idx})"
                 onmouseenter="setStatusText('${escapeAttr(`${note.fileName}  (${note.type}, ${note.size})`)}', '내 컴퓨터')"
                 onmouseleave="setStatusText('${secretNotesData.length}개의 개체', '내 컴퓨터')">
                <div class="xp-file-cell" title="${escapeAttr(note.fileName)}">
                    <img src="https://win98icons.alexmeub.com/icons/png/notepad_file-2.png" alt="텍스트 문서">
                    <span class="xp-file-name-badge">${escapeHtml(note.fileName)}</span>
                </div>
                <div class="xp-file-cell size-col">${escapeHtml(note.size)}</div>
                <div class="xp-file-cell">${escapeHtml(note.type)}</div>
                <div class="xp-file-cell">${escapeHtml(note.modified)}</div>
                <div class="xp-file-cell">${escapeHtml(note.attr)}</div>
            </div>
        `).join('');

        contentHtml = `
            <div class="xp-recycle-wrap">
                ${renderFolderTree('secret')}
                <div class="xp-file-list-pane">
                    <div class="xp-file-list-header explorer-5col">
                        <div class="xp-file-col-head">이름</div>
                        <div class="xp-file-col-head">크기</div>
                        <div class="xp-file-col-head">종류</div>
                        <div class="xp-file-col-head">수정한 날짜</div>
                        <div class="xp-file-col-head">특성</div>
                    </div>
                    <div class="xp-file-list-body">${secretRowsHtml}</div>
                </div>
            </div>
        `;
    }

    document.getElementById('windowIcon').src = iconSrc;
    document.getElementById('addressIcon').src = iconSrc;
    document.getElementById('addressText').innerText = addressUrl;
    bodyArea.innerHTML = contentHtml;

    if (title === '박용권 작품') {
        renderWorksGrid('all');
    } else if (title === '박용권 전시') {
        updateActiveExhibition();
    }
}

function scrollToExhibition(targetId) {
    const container = document.getElementById('exhibitionScrollArea');
    const targetEl = document.getElementById(targetId);
    if (!container || !targetEl) return;

    container.scrollTo({
        top: targetEl.offsetTop - 35,
        behavior: 'smooth'
    });
}

function updateActiveExhibition() {
    const container = document.getElementById('exhibitionScrollArea');
    if (!container) return;

    const blocks = container.querySelectorAll('.exhibition-poster-block');
    const navItems = document.querySelectorAll('.xp-exhibition-nav-item');
    const containerRect = container.getBoundingClientRect();
    const focusLine = containerRect.top + containerRect.height * 0.35;

    let activeId = null;
    blocks.forEach((block) => {
        const rect = block.getBoundingClientRect();
        if (rect.top <= focusLine && rect.bottom >= focusLine) {
            activeId = block.id;
        }
    });

    navItems.forEach((item) => {
        item.classList.toggle('active', item.dataset.target === activeId);
    });
}

function resetSubWindowToolbar() {
    const toolbar = document.getElementById('subWindowToolbar');
    if (!toolbar) return;
    toolbar.innerHTML = `
        <div class="ie-address-bar" id="subAddressBar">
            <div class="ie-nav-btns">◀ ▶</div>
            <div class="ie-address-label">주소(<u>D</u>)</div>
            <div class="ie-address-input-wrap">
                <img id="subAddressIcon" src="https://win98icons.alexmeub.com/icons/png/msie1-0.png" alt="icon">
                <span class="ie-address-text" id="subAddressText">http://www.yongoo-archive.com/detail</span>
            </div>
        </div>
    `;
}

function openSecretNote(rowEl, index) {
    document.querySelectorAll('.xp-file-row').forEach(row => row.classList.remove('selected'));
    if (rowEl) rowEl.classList.add('selected');

    const note = secretNotesData[index];
    if (!note) return;

    document.getElementById('subWindowIcon').src = 'https://win98icons.alexmeub.com/icons/png/notepad_file-2.png';
    document.getElementById('subWindowTitle').innerText = `${note.fileName} - 메모장`;

    const toolbar = document.getElementById('subWindowToolbar');
    if (toolbar) {
        toolbar.innerHTML = `
            <div class="notepad-menubar">
                <span>파일(<u>F</u>)</span>
                <span>편집(<u>E</u>)</span>
                <span>서식(<u>O</u>)</span>
                <span>보기(<u>V</u>)</span>
                <span>도움말(<u>H</u>)</span>
            </div>
        `;
    }

    document.getElementById('subWindowContent').innerHTML = `
        <div class="notepad-doc-wrap">
            <h2 class="notepad-doc-title">${escapeHtml(note.title)}</h2>
            <div class="notepad-doc-meta">작성일: ${escapeHtml(note.modified || '2026-12-17')} &nbsp;|&nbsp; 위치: C:\\직박구리\\${escapeHtml(note.fileName)}</div>
            <div class="notepad-doc-body">${escapeHtml(note.content)}</div>
        </div>
    `;

    const subWin = document.getElementById('subWindow');
    subWindowOpenedAt = Date.now();
    subWin.style.display = 'flex';
    bringToFront(subWin);
}

function openWorkDetail(index) {
    resetSubWindowToolbar();
    const work = worksData[index];
    const pureName = getPureTitle(work.title);

    document.getElementById('subWindowIcon').src = 'https://win98icons.alexmeub.com/icons/png/msie1-0.png';
    document.getElementById('subAddressIcon').src = 'https://win98icons.alexmeub.com/icons/png/msie1-0.png';
    document.getElementById('subWindowTitle').innerText = pureName;
    document.getElementById('subAddressText').innerText = `http://www.yongoo-archive.com/works/${encodeURIComponent(pureName)}`;

    document.getElementById('subWindowContent').innerHTML = `
        <h3 class="sub-detail-heading">${escapeHtml(work.title)}</h3>
        <hr class="sub-detail-divider">
        <div class="sub-work-img-wrap">
            <a href="${escapeAttr(work.fullImg)}" target="_blank" rel="noopener noreferrer" title="클릭하여 새 창에서 확대 보기" class="sub-work-link">
                <img src="${escapeAttr(work.fullImg)}" alt="${escapeAttr(pureName)}" class="sub-work-img">
            </a>
        </div>
        <div class="work-note-box">${escapeHtml(work.note)}</div>
    `;

    const subWin = document.getElementById('subWindow');
    subWindowOpenedAt = Date.now();
    subWin.style.display = 'flex';
    bringToFront(subWin);
}

function openExhibitionDetail(index = 0) {
    const exh = exhibitionsData[index];
    if (!exh) return;

    resetSubWindowToolbar();
    document.getElementById('subWindowIcon').src = 'https://win98icons.alexmeub.com/icons/png/computer_explorer-4.png';
    document.getElementById('subAddressIcon').src = 'https://win98icons.alexmeub.com/icons/png/computer_explorer-4.png';
    document.getElementById('subWindowTitle').innerText = exh.navLabel;
    document.getElementById('subAddressText').innerText = `http://www.yongoo-archive.com/exhibition/${exh.slug}`;

    const viewsHtml = (exh.views || []).map((src, i) => `
        <img src="${escapeAttr(src)}" alt="전시 전경 ${i + 1}" class="sub-gallery-img">
    `).join('');

    document.getElementById('subWindowContent').innerHTML = `
        <h3 class="sub-detail-heading">${escapeHtml(exh.detailTitle)}</h3>
        <hr class="sub-detail-divider">
        <div class="sub-gallery-wrap">${viewsHtml}</div>
    `;

    const subWin = document.getElementById('subWindow');
    subWindowOpenedAt = Date.now();
    subWin.style.display = 'flex';
    bringToFront(subWin);
}

function closeSubWindow() {
    document.getElementById('subWindow').style.display = 'none';
}

function closeWindow() {
    document.getElementById('myWindow').style.display = 'none';
    closeSubWindow();
}

window.addEventListener('click', function() {
    closeWindow();
});

window.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        clearAllErrorPopups();
    }
});

window.addEventListener('resize', syncLayoutForViewport, { passive: true });
window.addEventListener('orientationchange', () => {
    setTimeout(syncLayoutForViewport, 150);
});

window.addEventListener('DOMContentLoaded', function() {
    bindTitleBarFocusHandlers();
    bindRotatePopupEvents();
    spawnSpreadPopups(true);
    syncLayoutForViewport();
});