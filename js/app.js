import { isConfigured, supabase } from './config.js';
import {
    copyText,
    escapeHtml,
    formatBytes,
    formatTime,
    getAssetDownloadUrl,
    getDomain,
    getTypeMeta,
    isImageFile,
    sanitizeUrl,
    showToast,
    tsMillis
} from './utils.js';

// --- State ---
let allDrops = [];
let activeFilter = 'all';
let searchTerm = '';
const newIds = new Set();
let soundEnabled = localStorage.getItem('etc_sound') === '1';

// --- Elements ---
const liveStatus = document.getElementById('live-status');
const statusLabel = liveStatus.querySelector('.label');
const dropList = document.getElementById('drop-list');
const pinnedList = document.getElementById('pinned-list');
const pinnedSection = document.getElementById('pinned-section');
const feedHeading = document.getElementById('feed-heading');
const searchInput = document.getElementById('search-input');
const themeToggle = document.getElementById('theme-toggle');
const soundToggle = document.getElementById('sound-toggle');
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxDownload = document.getElementById('lightbox-download');
const lightboxClose = document.getElementById('lightbox-close');

// --- Theme ---
function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('etc_theme', theme);
    themeToggle.querySelector('.material-icons-round').textContent =
        theme === 'dark' ? 'light_mode' : 'dark_mode';
}
setTheme(localStorage.getItem('etc_theme') || 'dark');
themeToggle.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    setTheme(next);
});

// --- Sound chime ---
function updateSoundUI() {
    soundToggle.classList.toggle('active', soundEnabled);
    soundToggle.querySelector('.material-icons-round').textContent =
        soundEnabled ? 'notifications_active' : 'notifications_off';
}
updateSoundUI();
soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('etc_sound', soundEnabled ? '1' : '0');
    updateSoundUI();
    showToast(soundEnabled ? 'New-drop chime on' : 'New-drop chime muted');
});

function playChime() {
    if (!soundEnabled) return;
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.36);
    } catch {
        // Ignore autoplay restrictions
    }
}

// --- Rendering ---
function renderCard(item) {
    const meta = getTypeMeta(item.type);
    const isNew = newIds.has(item.id);
    const time = formatTime(item.sent_at || item.created_at);
    const title = escapeHtml(item.title || meta.label);
    const tag = item.tag ? `<span class="tag-pill">${escapeHtml(item.tag)}</span>` : '';
    const newPill = isNew ? `<span class="new-pill">New</span>` : '';
    const descHtml = item.content && item.type !== 'prompt'
        ? `<p class="card-desc">${escapeHtml(item.content)}</p>`
        : '';

    let bodyHtml = '';
    let actionsHtml = '';

    if (item.type === 'prompt') {
        const charCount = (item.content || '').length;
        bodyHtml = `<pre class="prompt-box">${escapeHtml(item.content || '')}</pre>`;
        actionsHtml = `
            <button class="btn btn-primary" data-copy-prompt="${escapeHtml(item.id)}">
                <span class="material-icons-round">content_copy</span>
                Copy Prompt
            </button>
            ${item.url ? `
                <a class="btn btn-ghost" href="${escapeHtml(sanitizeUrl(item.url))}" target="_blank" rel="noopener">
                    <span class="material-icons-round">open_in_new</span>
                    Open Link
                </a>
            ` : ''}
            <span class="meta-right">${charCount} chars</span>
        `;
    } else if (item.type === 'link') {
        const href = sanitizeUrl(item.url);
        const domain = getDomain(href);
        bodyHtml = `
            ${href ? `
                <a class="link-preview" href="${escapeHtml(href)}" target="_blank" rel="noopener">
                    <span class="link-meta">
                        <span class="material-icons-round">public</span>
                        <span class="link-domain">${escapeHtml(domain || href)}</span>
                    </span>
                    <span class="material-icons-round">north_east</span>
                </a>
            ` : ''}
            ${descHtml}
        `;
        actionsHtml = href ? `
            <a class="btn btn-primary" href="${escapeHtml(href)}" target="_blank" rel="noopener">
                <span class="material-icons-round">open_in_new</span>
                Open Link
            </a>
            <button class="btn btn-ghost" data-copy-url="${escapeHtml(href)}">
                <span class="material-icons-round">content_copy</span>
                Copy URL
            </button>
        ` : '';
    } else if (item.type === 'asset') {
        const assetUrl = getAssetDownloadUrl(item);
        const fileName = item.file_name || item.title || 'asset';
        const isImg = assetUrl && isImageFile(item);

        if (isImg) {
            bodyHtml += `
                <div class="asset-image-wrap" data-preview="${escapeHtml(assetUrl)}" data-name="${escapeHtml(fileName)}">
                    <img src="${escapeHtml(assetUrl)}" alt="${escapeHtml(fileName)}" loading="lazy">
                </div>
            `;
        } else if (assetUrl) {
            bodyHtml += `
                <div class="asset-file-row">
                    <span class="material-icons-round">insert_drive_file</span>
                    <div class="asset-file-info">
                        <div class="asset-file-name">${escapeHtml(fileName)}</div>
                        <div class="asset-file-size">${escapeHtml(formatBytes(item.file_size) || getDomain(assetUrl) || 'File')}</div>
                    </div>
                </div>
            `;
        }
        bodyHtml += descHtml;

        if (assetUrl) {
            const isInline = item.asset_mode === 'inline';
            actionsHtml = `
                <a class="btn btn-primary" href="${escapeHtml(assetUrl)}" download="${escapeHtml(fileName)}" ${isInline ? '' : 'target="_blank" rel="noopener"'}>
                    <span class="material-icons-round">download</span>
                    ${isInline ? 'Download' : 'Open / Download'}
                </a>
                ${!isInline ? `
                    <button class="btn btn-ghost" data-copy-url="${escapeHtml(assetUrl)}">
                        <span class="material-icons-round">content_copy</span>
                        Copy Link
                    </button>
                ` : ''}
            `;
        }
    } else {
        bodyHtml = descHtml;
        if (item.url) {
            const href = sanitizeUrl(item.url);
            actionsHtml = `
                <a class="btn btn-ghost" href="${escapeHtml(href)}" target="_blank" rel="noopener">
                    <span class="material-icons-round">open_in_new</span>
                    Open Link
                </a>
            `;
        }
    }

    return `
        <article class="drop-card ${isNew ? 'is-new' : ''} ${item.pinned ? 'is-pinned' : ''}" data-id="${escapeHtml(item.id)}">
            <div class="card-head">
                <div class="card-badges">
                    <span class="badge ${meta.cls}">
                        <span class="material-icons-round">${meta.icon}</span>
                        ${meta.label}
                    </span>
                    ${tag}
                    ${newPill}
                </div>
                <span class="card-time">${escapeHtml(time)}</span>
            </div>
            <h3 class="card-title">${title}</h3>
            ${bodyHtml}
            ${actionsHtml ? `<div class="card-actions">${actionsHtml}</div>` : ''}
        </article>
    `;
}

function updateCounts() {
    const counts = { all: allDrops.length, prompt: 0, link: 0, asset: 0, note: 0 };
    allDrops.forEach((d) => {
        if (counts[d.type] !== undefined) counts[d.type] += 1;
    });
    Object.entries(counts).forEach(([k, v]) => {
        const el = document.getElementById(`count-${k}`);
        if (el) el.textContent = v;
    });
}

function sortDrops() {
    allDrops.sort((a, b) => tsMillis(b.sent_at || b.created_at) - tsMillis(a.sent_at || a.created_at));
}

function render() {
    sortDrops();
    updateCounts();
    const q = searchTerm.trim().toLowerCase();

    const filtered = allDrops.filter((item) => {
        if (activeFilter !== 'all' && item.type !== activeFilter) return false;
        if (!q) return true;
        const hay = `${item.title || ''} ${item.content || ''} ${item.tag || ''} ${item.url || ''} ${item.file_name || ''}`.toLowerCase();
        return hay.includes(q);
    });

    const pinned = filtered.filter((d) => d.pinned);
    const regular = filtered.filter((d) => !d.pinned);

    if (pinned.length) {
        pinnedSection.classList.remove('hidden');
        pinnedList.innerHTML = pinned.map(renderCard).join('');
    } else {
        pinnedSection.classList.add('hidden');
        pinnedList.innerHTML = '';
    }

    feedHeading.classList.toggle('hidden', pinned.length === 0 && regular.length === 0);

    if (regular.length) {
        dropList.innerHTML = regular.map(renderCard).join('');
    } else if (pinned.length) {
        dropList.innerHTML = '';
    } else if (allDrops.length === 0) {
        dropList.innerHTML = `
            <div class="empty-state">
                <span class="material-icons-round">hourglass_top</span>
                <p>Session hasn't started dropping items yet. Keep this tab open — updates appear live.</p>
            </div>
        `;
    } else {
        dropList.innerHTML = `
            <div class="empty-state">
                <span class="material-icons-round">search_off</span>
                <p>No drops match your filter.</p>
            </div>
        `;
    }
}

// --- Events ---
document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.dataset.filter;
        render();
    });
});

searchInput.addEventListener('input', (e) => {
    searchTerm = e.target.value;
    render();
});

document.addEventListener('click', (e) => {
    const copyPromptBtn = e.target.closest('[data-copy-prompt]');
    if (copyPromptBtn) {
        const id = copyPromptBtn.dataset.copyPrompt;
        const item = allDrops.find((d) => d.id === id);
        if (item) {
            copyText(item.content || '', 'Prompt copied!');
            const orig = copyPromptBtn.innerHTML;
            copyPromptBtn.innerHTML = `<span class="material-icons-round">check</span> Copied`;
            setTimeout(() => { copyPromptBtn.innerHTML = orig; }, 1400);
        }
        return;
    }

    const copyUrlBtn = e.target.closest('[data-copy-url]');
    if (copyUrlBtn) {
        copyText(copyUrlBtn.dataset.copyUrl, 'Link copied!');
        return;
    }

    const preview = e.target.closest('[data-preview]');
    if (preview) {
        lightboxImg.src = preview.dataset.preview;
        lightboxImg.alt = preview.dataset.name || 'Preview';
        lightboxDownload.href = preview.dataset.preview;
        lightboxDownload.download = preview.dataset.name || 'asset';
        lightbox.classList.remove('hidden');
    }
});

lightboxClose.addEventListener('click', () => lightbox.classList.add('hidden'));
lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) lightbox.classList.add('hidden');
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') lightbox.classList.add('hidden');
});

// --- Supabase Load & Realtime ---
function upsertLiveDrop(row, announce = false) {
    const idx = allDrops.findIndex((d) => d.id === row.id);
    const existed = idx !== -1;

    if (row.status !== 'live') {
        if (existed) {
            allDrops.splice(idx, 1);
            newIds.delete(row.id);
            render();
        }
        return;
    }

    if (existed) {
        allDrops[idx] = row;
    } else {
        allDrops.unshift(row);
        if (announce) {
            newIds.add(row.id);
            playChime();
            showToast(`New drop: ${row.title || 'Untitled'}`, 'success');
        }
    }
    render();
}

async function init() {
    if (!isConfigured || !supabase) {
        statusLabel.textContent = 'Setup needed';
        dropList.innerHTML = `
            <div class="empty-state">
                <span class="material-icons-round">settings</span>
                <p>Add your Supabase URL and anon key in <code>js/config.js</code> and run <code>supabase/schema.sql</code> to go live.</p>
            </div>
        `;
        return;
    }

    const { data, error } = await supabase
        .from('drops')
        .select('*')
        .eq('status', 'live')
        .order('sent_at', { ascending: false, nullsFirst: false });

    if (error) {
        console.error('Failed to load live drops:', error);
        statusLabel.textContent = 'Offline';
        dropList.innerHTML = `
            <div class="empty-state">
                <span class="material-icons-round">cloud_off</span>
                <p>Unable to load live feed: ${escapeHtml(error.message)}</p>
            </div>
        `;
        return;
    }

    allDrops = data || [];
    render();

    supabase
        .channel('public-drops')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'drops' },
            (payload) => {
                if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                    upsertLiveDrop(payload.new, true);
                } else if (payload.eventType === 'DELETE' && payload.old?.id) {
                    const idx = allDrops.findIndex((d) => d.id === payload.old.id);
                    if (idx !== -1) {
                        allDrops.splice(idx, 1);
                        newIds.delete(payload.old.id);
                        render();
                    }
                }
            }
        )
        .subscribe((status) => {
            if (status === 'SUBSCRIBED') {
                liveStatus.classList.add('is-live');
                statusLabel.textContent = 'Live';
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                liveStatus.classList.remove('is-live');
                statusLabel.textContent = 'Reconnecting…';
            }
        });
}

init();

// Refresh relative timestamps every minute
setInterval(() => {
    if (allDrops.length) render();
}, 60000);
