import { isConfigured, supabase } from './config.js';
import {
    copyText,
    escapeHtml,
    formatBytes,
    formatTime,
    getTypeMeta,
    sanitizeUrl,
    showToast,
    tsMillis
} from './utils.js';

const MAX_INLINE_BYTES = 650 * 1024; // ~650 KB safe inline fallback

// --- State ---
let allDrops = [];
let currentType = 'prompt';
let currentView = 'draft';
let editingId = null;
let selectedFile = null;
let realtimeChannel = null;

// --- Elements ---
const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');
const copyVisitorLinkBtn = document.getElementById('copy-visitor-link');
const showQrBtn = document.getElementById('show-qr-btn');
const qrModal = document.getElementById('qr-modal');
const qrImg = document.getElementById('qr-img');
const qrUrlText = document.getElementById('qr-url-text');
const qrCloseBtn = document.getElementById('qr-close-btn');
const qrCopyBtn = document.getElementById('qr-copy-btn');

const composerTitle = document.getElementById('composer-title');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const titleInput = document.getElementById('drop-title');
const tagInput = document.getElementById('drop-tag');
const urlField = document.getElementById('field-url');
const urlLabel = document.getElementById('label-url');
const urlInput = document.getElementById('drop-url');
const fileField = document.getElementById('field-file');
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('drop-file');
const fileChip = document.getElementById('file-chip');
const fileChipName = document.getElementById('file-chip-name');
const fileClearBtn = document.getElementById('file-clear-btn');
const contentLabel = document.getElementById('label-content');
const contentInput = document.getElementById('drop-content');
const pinnedInput = document.getElementById('drop-pinned');
const saveDraftBtn = document.getElementById('save-draft-btn');
const sendLiveBtn = document.getElementById('send-live-btn');

const adminList = document.getElementById('admin-list');
const statDrafts = document.getElementById('stat-drafts');
const statLive = document.getElementById('stat-live');
const badgeDraft = document.getElementById('badge-draft');
const badgeLive = document.getElementById('badge-live');
const badgeAll = document.getElementById('badge-all');
const exportBtn = document.getElementById('export-btn');
const importInput = document.getElementById('import-input');

// --- Config check & Auth ---
function showSignedIn() {
    loginScreen.classList.add('hidden');
    dashboard.classList.remove('hidden');
    loadAndSubscribe();
}

function showSignedOut() {
    loginScreen.classList.remove('hidden');
    dashboard.classList.add('hidden');
    if (realtimeChannel && supabase) {
        supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
    }
}

if (!isConfigured || !supabase) {
    loginError.textContent = 'Setup required: add SUPABASE_URL & SUPABASE_ANON_KEY in js/config.js and run supabase/schema.sql.';
    loginError.classList.remove('hidden');
    document.getElementById('login-btn').disabled = true;
} else {
    supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) showSignedIn();
        else showSignedOut();
    });

    supabase.auth.onAuthStateChange((_event, session) => {
        if (session) showSignedIn();
        else showSignedOut();
    });
}

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabase) return;
    loginError.classList.add('hidden');
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
        loginError.textContent = error.message || 'Sign in failed';
        loginError.classList.remove('hidden');
    }
});

logoutBtn.addEventListener('click', async () => {
    if (supabase) await supabase.auth.signOut();
});

function getVisitorFeedUrl() {
    return new URL('index.html', window.location.href).href;
}

copyVisitorLinkBtn.addEventListener('click', () => {
    copyText(getVisitorFeedUrl(), 'Visitor feed link copied!');
});

showQrBtn.addEventListener('click', () => {
    const url = getVisitorFeedUrl();
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(url)}`;
    qrUrlText.textContent = url;
    qrModal.classList.remove('hidden');
});

qrCloseBtn.addEventListener('click', () => qrModal.classList.add('hidden'));
qrModal.addEventListener('click', (e) => {
    if (e.target === qrModal) qrModal.classList.add('hidden');
});
qrCopyBtn.addEventListener('click', () => {
    copyText(getVisitorFeedUrl(), 'Visitor feed link copied!');
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') qrModal.classList.add('hidden');
});

// --- Composer Type UI ---
function setType(type) {
    currentType = type;
    document.querySelectorAll('.type-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.type === type);
    });

    if (type === 'prompt') {
        urlField.classList.remove('hidden');
        urlLabel.innerHTML = 'Optional Reference URL';
        urlInput.placeholder = 'https://... (optional)';
        fileField.classList.add('hidden');
        contentLabel.textContent = 'Prompt Text';
        contentInput.placeholder = 'Paste the prompt learners will copy…';
        contentInput.rows = 8;
        titleInput.placeholder = 'e.g. Step 1: System Prompt';
    } else if (type === 'link') {
        urlField.classList.remove('hidden');
        urlLabel.textContent = 'Link URL';
        urlInput.placeholder = 'https://...';
        fileField.classList.add('hidden');
        contentLabel.innerHTML = 'Short Note <span class="opt">(optional)</span>';
        contentInput.placeholder = 'What is this link for?';
        contentInput.rows = 4;
        titleInput.placeholder = 'e.g. Starter Repo / Docs';
    } else if (type === 'asset') {
        urlField.classList.remove('hidden');
        urlLabel.innerHTML = 'External Asset URL <span class="opt">(Drive, GitHub, image URL — or upload below)</span>';
        urlInput.placeholder = 'https://...';
        fileField.classList.remove('hidden');
        contentLabel.innerHTML = 'Caption / Instructions <span class="opt">(optional)</span>';
        contentInput.placeholder = 'How should attendees use this file?';
        contentInput.rows = 3;
        titleInput.placeholder = 'e.g. Reference Architecture Diagram';
    } else {
        urlField.classList.remove('hidden');
        urlLabel.innerHTML = 'Optional Link';
        urlInput.placeholder = 'https://... (optional)';
        fileField.classList.add('hidden');
        contentLabel.textContent = 'Note / Announcement';
        contentInput.placeholder = 'Quick instruction or checkpoint update…';
        contentInput.rows = 5;
        titleInput.placeholder = 'e.g. Checkpoint: 10 min left';
    }
}

document.querySelectorAll('.type-btn').forEach((btn) => {
    btn.addEventListener('click', () => setType(btn.dataset.type));
});
setType('prompt');

// --- File handling ---
function setSelectedFile(file) {
    selectedFile = file || null;
    if (selectedFile) {
        fileChip.classList.remove('hidden');
        fileChipName.textContent = `${selectedFile.name} (${formatBytes(selectedFile.size)})`;
    } else {
        fileChip.classList.add('hidden');
        fileChipName.textContent = '';
        fileInput.value = '';
    }
}

fileInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) setSelectedFile(e.target.files[0]);
});
fileClearBtn.addEventListener('click', () => setSelectedFile(null));

['dragover', 'dragenter'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });
});
['dragleave', 'drop'].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
    });
});
dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) setSelectedFile(file);
});

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

async function processAssetUpload(file) {
    const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: uploadErr } = await supabase.storage
        .from('drops')
        .upload(safeName, file, {
            contentType: file.type || 'application/octet-stream',
            upsert: true
        });

    if (!uploadErr) {
        const { data } = supabase.storage.from('drops').getPublicUrl(safeName);
        return {
            asset_mode: 'storage',
            url: data.publicUrl,
            file_name: file.name,
            file_type: file.type || '',
            file_size: file.size,
            inline_data: ''
        };
    }

    console.warn('Supabase Storage upload failed, trying inline fallback:', uploadErr);
    if (file.size <= MAX_INLINE_BYTES) {
        const inlineData = await readFileAsDataUrl(file);
        showToast('Storage bucket unavailable — embedded file directly');
        return {
            asset_mode: 'inline',
            url: '',
            file_name: file.name,
            file_type: file.type || '',
            file_size: file.size,
            inline_data: inlineData
        };
    }

    throw new Error(
        `Storage upload failed (${uploadErr.message}) and file is >650 KB. Paste a Drive/GitHub URL or check bucket policies.`
    );
}

// --- Composer Save / Send ---
function resetComposer() {
    editingId = null;
    composerTitle.textContent = 'New Drop';
    cancelEditBtn.classList.add('hidden');
    titleInput.value = '';
    tagInput.value = '';
    urlInput.value = '';
    contentInput.value = '';
    pinnedInput.checked = false;
    setSelectedFile(null);
    saveDraftBtn.innerHTML = `<span class="material-icons-round">inventory_2</span> Save to Queue`;
    sendLiveBtn.innerHTML = `<span class="material-icons-round">send</span> Send Live Now`;
}

cancelEditBtn.addEventListener('click', resetComposer);

async function submitDrop(status) {
    const title = titleInput.value.trim();
    const tag = tagInput.value.trim();
    const url = urlInput.value.trim();
    const content = contentInput.value;
    const pinned = pinnedInput.checked;

    if (!title) {
        showToast('Add a title first', 'error');
        titleInput.focus();
        return;
    }
    if (currentType === 'prompt' && !content.trim()) {
        showToast('Paste the prompt text first', 'error');
        contentInput.focus();
        return;
    }
    if (currentType === 'link' && !url) {
        showToast('Paste the link URL first', 'error');
        urlInput.focus();
        return;
    }
    if (currentType === 'asset' && !url && !selectedFile && !editingId) {
        showToast('Upload a file or paste an asset URL', 'error');
        return;
    }
    if (currentType === 'note' && !content.trim() && !url) {
        showToast('Write a note first', 'error');
        contentInput.focus();
        return;
    }

    saveDraftBtn.disabled = true;
    sendLiveBtn.disabled = true;

    try {
        const payload = {
            type: currentType,
            title,
            tag,
            content,
            pinned,
            status
        };

        if (url) {
            payload.url = sanitizeUrl(url);
            if (currentType === 'asset' && !selectedFile) {
                payload.asset_mode = 'url';
                payload.inline_data = '';
            }
        } else if (!selectedFile && !editingId) {
            payload.url = '';
        }

        if (currentType === 'asset' && selectedFile) {
            showToast('Uploading asset…');
            const assetFields = await processAssetUpload(selectedFile);
            Object.assign(payload, assetFields);
        }

        if (editingId) {
            if (status === 'live') {
                const existing = allDrops.find((d) => d.id === editingId);
                if (!existing || existing.status !== 'live') {
                    payload.sent_at = new Date().toISOString();
                }
            }
            const { data, error } = await supabase
                .from('drops')
                .update(payload)
                .eq('id', editingId)
                .select()
                .single();
            if (error) throw error;
            upsertLocal(data);
            showToast(status === 'live' ? 'Updated & live!' : 'Draft updated!', 'success');
        } else {
            if (status === 'live') payload.sent_at = new Date().toISOString();
            const { data, error } = await supabase
                .from('drops')
                .insert(payload)
                .select()
                .single();
            if (error) throw error;
            upsertLocal(data);
            showToast(status === 'live' ? 'Sent live to attendees!' : 'Saved to queue!', 'success');
        }

        resetComposer();
    } catch (err) {
        console.error(err);
        showToast(err.message || 'Failed to save drop', 'error');
    } finally {
        saveDraftBtn.disabled = false;
        sendLiveBtn.disabled = false;
    }
}

saveDraftBtn.addEventListener('click', () => submitDrop('draft'));
sendLiveBtn.addEventListener('click', () => submitDrop('live'));

// --- Data & Realtime ---
function upsertLocal(row) {
    if (!row?.id) return;
    const idx = allDrops.findIndex((d) => d.id === row.id);
    if (idx !== -1) allDrops[idx] = row;
    else allDrops.unshift(row);
    renderList();
}

async function loadAndSubscribe() {
    if (!supabase) return;

    const { data, error } = await supabase
        .from('drops')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        adminList.innerHTML = `<div class="empty-state">Error loading drops: ${escapeHtml(error.message)}</div>`;
        return;
    }

    allDrops = data || [];
    renderList();

    if (realtimeChannel) supabase.removeChannel(realtimeChannel);
    realtimeChannel = supabase
        .channel('admin-drops')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'drops' },
            (payload) => {
                if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                    upsertLocal(payload.new);
                } else if (payload.eventType === 'DELETE' && payload.old?.id) {
                    allDrops = allDrops.filter((d) => d.id !== payload.old.id);
                    renderList();
                }
            }
        )
        .subscribe();
}

function renderList() {
    const drafts = allDrops.filter((d) => d.status !== 'live');
    const live = allDrops.filter((d) => d.status === 'live');

    statDrafts.textContent = `${drafts.length} staged`;
    statLive.textContent = `${live.length} live`;
    badgeDraft.textContent = drafts.length;
    badgeLive.textContent = live.length;
    badgeAll.textContent = allDrops.length;

    let visible = currentView === 'draft' ? drafts : currentView === 'live' ? live : allDrops;

    visible = [...visible].sort((a, b) => {
        if (currentView === 'live') {
            return tsMillis(b.sent_at || b.created_at) - tsMillis(a.sent_at || a.created_at);
        }
        return tsMillis(b.created_at) - tsMillis(a.created_at);
    });

    if (!visible.length) {
        const msg = currentView === 'draft'
            ? 'Your queue is empty. Stage prompts, links, or assets on the left.'
            : currentView === 'live'
                ? 'Nothing is live yet. Hit "Send Live" on any staged drop.'
                : 'No drops yet.';
        adminList.innerHTML = `<div class="empty-state">${msg}</div>`;
        return;
    }

    adminList.innerHTML = visible.map((item) => {
        const meta = getTypeMeta(item.type);
        const isLive = item.status === 'live';
        const time = formatTime(isLive ? (item.sent_at || item.created_at) : item.created_at);
        const sub = item.file_name
            ? `File: ${item.file_name}${item.file_size ? ` (${formatBytes(item.file_size)})` : ''}`
            : item.url || '';

        return `
            <article class="admin-item ${isLive ? 'is-live' : ''}">
                <div class="item-top">
                    <div class="item-badges">
                        <span class="type-pill ${meta.cls}">
                            <span class="material-icons-round">${meta.icon}</span>
                            ${meta.label}
                        </span>
                        <span class="status-tag ${isLive ? 'status-live' : 'status-draft'}">
                            ${isLive ? 'Live' : 'Queued'}
                        </span>
                        ${item.tag ? `<span class="tag-pill">${escapeHtml(item.tag)}</span>` : ''}
                        ${item.pinned ? `<span class="tag-pill">📌 Pinned</span>` : ''}
                    </div>
                    <span style="font-size:0.73rem;color:var(--text-faint)">${escapeHtml(time)}</span>
                </div>
                <div class="item-title">${escapeHtml(item.title || 'Untitled')}</div>
                ${sub ? `<div class="item-url">${escapeHtml(sub)}</div>` : ''}
                ${item.content ? `<div class="item-preview">${escapeHtml(item.content)}</div>` : ''}
                <div class="item-actions">
                    ${isLive ? `
                        <button class="btn btn-secondary btn-sm" data-recall="${escapeHtml(item.id)}">
                            <span class="material-icons-round">undo</span>
                            Recall
                        </button>
                    ` : `
                        <button class="btn btn-live btn-sm" data-send="${escapeHtml(item.id)}">
                            <span class="material-icons-round">send</span>
                            Send Live
                        </button>
                    `}
                    <button class="btn btn-ghost btn-sm" data-pin="${escapeHtml(item.id)}" title="Pin / Unpin">
                        <span class="material-icons-round">push_pin</span>
                    </button>
                    <button class="btn btn-ghost btn-sm" data-edit="${escapeHtml(item.id)}" title="Edit">
                        <span class="material-icons-round">edit</span>
                    </button>
                    <span class="spacer"></span>
                    <button class="btn btn-danger btn-sm" data-delete="${escapeHtml(item.id)}" title="Delete">
                        <span class="material-icons-round">delete</span>
                    </button>
                </div>
            </article>
        `;
    }).join('');
}

document.querySelectorAll('.view-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.view-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        currentView = tab.dataset.view;
        renderList();
    });
});

// --- Item actions ---
adminList.addEventListener('click', async (e) => {
    const sendBtn = e.target.closest('[data-send]');
    if (sendBtn) {
        const { data, error } = await supabase
            .from('drops')
            .update({ status: 'live', sent_at: new Date().toISOString() })
            .eq('id', sendBtn.dataset.send)
            .select()
            .single();
        if (error) showToast(error.message, 'error');
        else {
            upsertLocal(data);
            showToast('Sent live!', 'success');
        }
        return;
    }

    const recallBtn = e.target.closest('[data-recall]');
    if (recallBtn) {
        const { data, error } = await supabase
            .from('drops')
            .update({ status: 'draft' })
            .eq('id', recallBtn.dataset.recall)
            .select()
            .single();
        if (error) showToast(error.message, 'error');
        else {
            upsertLocal(data);
            showToast('Moved back to queue');
        }
        return;
    }

    const pinBtn = e.target.closest('[data-pin]');
    if (pinBtn) {
        const item = allDrops.find((d) => d.id === pinBtn.dataset.pin);
        if (!item) return;
        const { data, error } = await supabase
            .from('drops')
            .update({ pinned: !item.pinned })
            .eq('id', item.id)
            .select()
            .single();
        if (error) showToast(error.message, 'error');
        else {
            upsertLocal(data);
            showToast(item.pinned ? 'Unpinned' : 'Pinned to top');
        }
        return;
    }

    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
        const item = allDrops.find((d) => d.id === editBtn.dataset.edit);
        if (!item) return;
        editingId = item.id;
        composerTitle.textContent = 'Edit Drop';
        cancelEditBtn.classList.remove('hidden');
        setType(item.type || 'prompt');
        titleInput.value = item.title || '';
        tagInput.value = item.tag || '';
        urlInput.value = item.asset_mode === 'inline' ? '' : (item.url || '');
        contentInput.value = item.content || '';
        pinnedInput.checked = Boolean(item.pinned);
        setSelectedFile(null);
        saveDraftBtn.innerHTML = `<span class="material-icons-round">save</span> Save as Draft`;
        sendLiveBtn.innerHTML = `<span class="material-icons-round">send</span> Save &amp; Send Live`;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }

    const delBtn = e.target.closest('[data-delete]');
    if (delBtn) {
        if (!confirm('Delete this drop permanently?')) return;
        const id = delBtn.dataset.delete;
        const { error } = await supabase.from('drops').delete().eq('id', id);
        if (error) showToast(error.message, 'error');
        else {
            allDrops = allDrops.filter((d) => d.id !== id);
            if (editingId === id) resetComposer();
            renderList();
            showToast('Deleted');
        }
    }
});

// --- JSON Backup Export / Import ---
exportBtn.addEventListener('click', () => {
    const clean = allDrops.map(({ id, created_at, sent_at, created_by, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `etc-live-drops-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(`Exported ${clean.length} drops`, 'success');
});

importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        const items = JSON.parse(await file.text());
        if (!Array.isArray(items)) throw new Error('JSON must be an array of drops');
        const rows = items.map((item) => ({
            type: item.type || 'prompt',
            title: item.title || 'Untitled',
            tag: item.tag || '',
            content: item.content || '',
            url: item.url || '',
            file_name: item.file_name || item.fileName || '',
            file_type: item.file_type || item.fileType || '',
            file_size: item.file_size || item.fileSize || 0,
            asset_mode: item.asset_mode || item.assetMode || '',
            inline_data: item.inline_data || item.inlineData || '',
            pinned: Boolean(item.pinned),
            status: 'draft'
        }));
        const { data, error } = await supabase.from('drops').insert(rows).select();
        if (error) throw error;
        (data || []).forEach(upsertLocal);
        showToast(`Imported ${rows.length} drops to queue`, 'success');
    } catch (err) {
        showToast(`Import failed: ${err.message}`, 'error');
    } finally {
        importInput.value = '';
    }
});
