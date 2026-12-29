// Shared helpers for visitor feed & mentor console

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function sanitizeUrl(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

export function getDomain(url) {
    try {
        const u = new URL(sanitizeUrl(url));
        return u.hostname.replace(/^www\./, '');
    } catch {
        return url;
    }
}

export function formatBytes(bytes) {
    if (!bytes || Number.isNaN(Number(bytes))) return '';
    const n = Number(bytes);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function tsMillis(ts) {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

export function formatTime(ts) {
    if (!ts) return 'Just now';
    const ms = tsMillis(ts);
    if (!ms) return '';
    const d = new Date(ms);
    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);
    if (diffSec < 45) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (d.toDateString() === now.toDateString()) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function isImageFile(item) {
    const type = (item.file_type || '').toLowerCase();
    if (type.startsWith('image/')) return true;
    const target = (item.file_name || item.url || '').toLowerCase().split('?')[0];
    return /\.(png|jpe?g|gif|webp|svg|avif)$/.test(target);
}

export function getTypeMeta(type) {
    switch (type) {
        case 'prompt':
            return { label: 'Prompt', plural: 'Prompts', icon: 'terminal', cls: 'type-prompt' };
        case 'link':
            return { label: 'Link', plural: 'Links', icon: 'link', cls: 'type-link' };
        case 'asset':
            return { label: 'Asset', plural: 'Assets', icon: 'attachment', cls: 'type-asset' };
        case 'note':
            return { label: 'Note', plural: 'Notes', icon: 'campaign', cls: 'type-note' };
        default:
            return { label: 'Drop', plural: 'Drops', icon: 'bolt', cls: 'type-note' };
    }
}

export function showToast(message, variant = 'default') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${variant}`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 220);
    }, 2600);
}

export async function copyText(text, label = 'Copied to clipboard') {
    try {
        await navigator.clipboard.writeText(text);
        showToast(label, 'success');
        return true;
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
            if (ok) showToast(label, 'success');
        } catch {
            showToast('Copy failed — select manually', 'error');
        }
        ta.remove();
        return ok;
    }
}

export function getAssetDownloadUrl(item) {
    if (item.asset_mode === 'inline' && item.inline_data) return item.inline_data;
    return sanitizeUrl(item.url);
}
