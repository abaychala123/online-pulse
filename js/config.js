
// ==========================================
// SUPABASE CONFIGURATION
// ==========================================
const SUPABASE_URL = 'https://rrnptuxihayuyriybcqz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_v9VpBLD-NbfuPfU2BH2bNg_fwuFC8Et';

// Initialize Supabase Client
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Shared Utility Functions
const Utils = {
  // Generate deterministic fallback avatar using DiceBear / UI Avatars SVG data URI
  getAvatarUrl(avatarUrl, username = 'User') {
    if (avatarUrl && avatarUrl.trim() !== '') {
      return avatarUrl;
    }
    const initials = encodeURIComponent(username.slice(0, 2).toUpperCase());
    return `https://ui-avatars.com/api/?name=${initials}&background=00a884&color=0b141a&bold=true`;
  },

  formatTime(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  },

  formatLastSeen(isoString) {
    if (!isoString) return 'Offline';
    const date = new Date(isoString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return isToday ? `Last seen today at ${timeStr}` : `Last seen ${date.toLocaleDateString()} at ${timeStr}`;
  },

  showToast(message, isError = false) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${isError ? 'error' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s';
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }
};