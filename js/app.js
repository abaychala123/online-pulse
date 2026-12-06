
// ==========================================
// MAIN CHAT APPLICATION CONTROLLER
// ==========================================
const ChatApp = {
  currentUser: null,
  currentProfile: null,
  users: [],
  filteredUsers: [],
  activePeer: null,
  messagesChannel: null,
  profilesChannel: null,
  selectedAvatarFile: null,

  async init() {
    AuthManager.init();
    this.bindUIEvents();

    // Check active session on page load
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session?.user) {
      await this.handleAuthenticatedUser(session.user);
    } else {
      this.showAuthView();
    }

    // Listen for auth state changes (login, logout, token refresh)
    supabaseClient.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        await this.handleAuthenticatedUser(session.user);
      } else if (event === 'SIGNED_OUT') {
        this.currentUser = null;
        this.currentProfile = null;
        this.activePeer = null;
        this.showAuthView();
      }
    });
  },

  showAuthView() {
    document.getElementById('auth-view').classList.remove('hidden');
    document.getElementById('dashboard-view').classList.add('hidden');
  },

  showDashboardView() {
    document.getElementById('auth-view').classList.add('hidden');
    document.getElementById('dashboard-view').classList.remove('hidden');
  },

  async handleAuthenticatedUser(user) {
    if (this.currentUser?.id === user.id) return;
    this.currentUser = user;

    await AuthManager.setOnlineStatus(user.id, true);
    await this.loadCurrentProfile();
    await this.loadUsers();
    this.setupRealtimeSubscriptions();
    this.showDashboardView();
  },

  async loadCurrentProfile() {
    const { data, error } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', this.currentUser.id)
      .single();

    if (error) {
      Utils.showToast('Failed to load profile.', true);
      return;
    }

    this.currentProfile = data;
    document.getElementById('my-username').textContent = data.username;
    document.getElementById('my-avatar').src = Utils.getAvatarUrl(data.avatar_url, data.username);
  },

  async loadUsers() {
    const { data, error } = await supabaseClient
      .from('profiles')
      .select('*')
      .neq('id', this.currentUser.id)
      .order('is_online', { ascending: false })
      .order('username', { ascending: true });

    if (error) {
      Utils.showToast('Error fetching users.', true);
      return;
    }

    this.users = data || [];
    this.applyUserSearch(document.getElementById('user-search-input').value);
  },

  applyUserSearch(query) {
    const q = query.trim().toLowerCase();
    const clearBtn = document.getElementById('clear-search-btn');
    const titleEl = document.getElementById('contacts-list-title');

    if (q) {
      clearBtn.classList.remove('hidden');
      titleEl.textContent = 'Search Results';
      this.filteredUsers = this.users.filter(
        (u) => u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      );
    } else {
      clearBtn.classList.add('hidden');
      titleEl.textContent = 'Registered Users';
      this.filteredUsers = [...this.users];
    }

    this.renderUsersList();
  },

  renderUsersList() {
    const listEl = document.getElementById('users-list');
    const countEl = document.getElementById('contacts-count');
    countEl.textContent = this.filteredUsers.length;
    listEl.innerHTML = '';

    if (this.filteredUsers.length === 0) {
      listEl.innerHTML = `
        <li style="padding: 24px 16px; text-align: center; color: var(--text-secondary); font-size: 0.9rem;">
          No users found.
        </li>`;
      return;
    }

    this.filteredUsers.forEach((user) => {
      const li = document.createElement('li');
      li.className = `user-item ${this.activePeer?.id === user.id ? 'active' : ''}`;
      li.dataset.userId = user.id;

      const statusText = user.is_online ? 'Online' : Utils.formatLastSeen(user.last_seen);
      const statusClass = user.is_online ? 'online-text' : '';

      li.innerHTML = `
        <div class="avatar-wrapper">
          <img src="${Utils.getAvatarUrl(user.avatar_url, user.username)}" alt="${this.escapeHtml(user.username)}" class="avatar" />
          <span class="status-dot ${user.is_online ? 'online' : ''}"></span>
        </div>
        <div class="user-item-info">
          <div class="user-item-top">
            <span class="user-item-name">${this.escapeHtml(user.username)}</span>
          </div>
          <div class="user-item-status ${statusClass}">${statusText}</div>
        </div>
      `;

      li.addEventListener('click', () => this.openChatWithUser(user));
      listEl.appendChild(li);
    });
  },

  async openChatWithUser(peer) {
    this.activePeer = peer;
    this.renderUsersList();

    // Mobile responsive view switch
    document.getElementById('dashboard-view').classList.add('mobile-chat-open');
    document.getElementById('empty-chat-state').classList.add('hidden');
    document.getElementById('active-chat-panel').classList.remove('hidden');

    this.updateChatHeader(peer);
    await this.loadConversationMessages(peer.id);
    document.getElementById('message-input').focus();
  },

  updateChatHeader(peer) {
    document.getElementById('chat-peer-username').textContent = peer.username;
    document.getElementById('chat-peer-avatar').src = Utils.getAvatarUrl(peer.avatar_url, peer.username);

    const dot = document.getElementById('chat-peer-status-dot');
    const text = document.getElementById('chat-peer-status-text');

    if (peer.is_online) {
      dot.classList.add('online');
      text.classList.add('online');
      text.textContent = 'Online';
    } else {
      dot.classList.remove('online');
      text.classList.remove('online');
      text.textContent = Utils.formatLastSeen(peer.last_seen);
    }
  },

  async loadConversationMessages(peerId) {
    const container = document.getElementById('messages-container');
    container.innerHTML = '<div style="text-align:center; color:var(--text-secondary); margin:auto;">Loading messages...</div>';

    const myId = this.currentUser.id;
    const { data, error } = await supabaseClient
      .from('messages')
      .select('*')
      .or(`and(sender_id.eq.${myId},receiver_id.eq.${peerId}),and(sender_id.eq.${peerId},receiver_id.eq.${myId})`)
      .order('created_at', { ascending: true });

    if (error) {
      Utils.showToast('Failed to load messages.', true);
      return;
    }

    container.innerHTML = '';
    if (!data || data.length === 0) {
      container.innerHTML = `
        <div id="no-messages-hint" style="text-align:center; color:var(--text-secondary); margin:auto; font-size:0.9rem;">
          No messages yet. Say hello to ${this.escapeHtml(this.activePeer.username)}!
        </div>`;
      return;
    }

    data.forEach((msg) => this.appendMessageToDOM(msg));
    this.scrollToBottom();
  },

  appendMessageToDOM(msg) {
    const container = document.getElementById('messages-container');
    const hint = document.getElementById('no-messages-hint');
    if (hint) hint.remove();

    // Prevent duplicate rendering
    if (document.getElementById(`msg-${msg.id}`)) return;

    const isSent = msg.sender_id === this.currentUser.id;
    const row = document.createElement('div');
    row.id = `msg-${msg.id}`;
    row.className = `message-row ${isSent ? 'sent' : 'received'}`;

    const deleteButtonHtml = isSent
      ? `<button type="button" class="delete-msg-btn" data-msg-id="${msg.id}" title="Delete message" aria-label="Delete message">
           <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
             <polyline points="3 6 5 6 21 6"/>
             <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
             <path d="M10 11v6M14 11v6"/>
           </svg>
         </button>`
      : '';

    row.innerHTML = `
      <div class="message-bubble">
        <div class="message-text">${this.escapeHtml(msg.content)}</div>
        <div class="message-meta">
          <span>${Utils.formatTime(msg.created_at)}</span>
          ${deleteButtonHtml}
        </div>
      </div>
    `;

    if (isSent) {
      const delBtn = row.querySelector('.delete-msg-btn');
      delBtn.addEventListener('click', () => this.deleteMessage(msg.id));
    }

    container.appendChild(row);
    this.scrollToBottom();
  },

  async sendMessage(content) {
    if (!this.activePeer || !content.trim()) return;

    const { data, error } = await supabaseClient
      .from('messages')
      .insert({
        sender_id: this.currentUser.id,
        receiver_id: this.activePeer.id,
        content: content.trim()
      })
      .select()
      .single();

    if (error) {
      Utils.showToast('Failed to send message.', true);
      return;
    }

    this.appendMessageToDOM(data);
  },

  async deleteMessage(messageId) {
    const { error } = await supabaseClient
      .from('messages')
      .delete()
      .eq('id', messageId)
      .eq('sender_id', this.currentUser.id);

    if (error) {
      Utils.showToast('Unable to delete message.', true);
      return;
    }

    const msgEl = document.getElementById(`msg-${messageId}`);
    if (msgEl) msgEl.remove();
  },

  setupRealtimeSubscriptions() {
    this.cleanupSubscriptions();

    // 1. Listen for new and deleted messages
    this.messagesChannel = supabaseClient
      .channel('public:messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new;
          const myId = this.currentUser?.id;
          if (!myId) return;

          // Check if message belongs to current active conversation
          if (
            this.activePeer &&
            ((newMsg.sender_id === this.activePeer.id && newMsg.receiver_id === myId) ||
              (newMsg.sender_id === myId && newMsg.receiver_id === this.activePeer.id))
          ) {
            this.appendMessageToDOM(newMsg);
          } else if (newMsg.receiver_id === myId) {
            // Notify user of incoming message from another contact
            const sender = this.users.find((u) => u.id === newMsg.sender_id);
            const senderName = sender ? sender.username : 'Someone';
            Utils.showToast(`New message from ${senderName}`);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const deletedId = payload.old?.id;
          if (deletedId) {
            const el = document.getElementById(`msg-${deletedId}`);
            if (el) el.remove();
          }
        }
      )
      .subscribe();

    // 2. Listen for profile updates (online/offline status, username, avatar changes)
    this.profilesChannel = supabaseClient
      .channel('public:profiles')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        (payload) => {
          const updatedProfile = payload.new;
          if (!updatedProfile) return;

          if (updatedProfile.id === this.currentUser?.id) {
            this.currentProfile = updatedProfile;
            document.getElementById('my-username').textContent = updatedProfile.username;
            document.getElementById('my-avatar').src = Utils.getAvatarUrl(
              updatedProfile.avatar_url,
              updatedProfile.username
            );
            return;
          }

          const idx = this.users.findIndex((u) => u.id === updatedProfile.id);
          if (idx !== -1) {
            this.users[idx] = updatedProfile;
          } else {
            this.users.push(updatedProfile);
          }

          // Re-sort online users to the top
          this.users.sort((a, b) => {
            if (a.is_online === b.is_online) return a.username.localeCompare(b.username);
            return a.is_online ? -1 : 1;
          });

          this.applyUserSearch(document.getElementById('user-search-input').value);

          if (this.activePeer?.id === updatedProfile.id) {
            this.activePeer = updatedProfile;
            this.updateChatHeader(updatedProfile);
          }
        }
      )
      .subscribe();
  },

  async cleanupSubscriptions() {
    if (this.messagesChannel) {
      await supabaseClient.removeChannel(this.messagesChannel);
      this.messagesChannel = null;
    }
    if (this.profilesChannel) {
      await supabaseClient.removeChannel(this.profilesChannel);
      this.profilesChannel = null;
    }
  },

  bindUIEvents() {
    // Search input
    const searchInput = document.getElementById('user-search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');

    searchInput.addEventListener('input', (e) => this.applyUserSearch(e.target.value));
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      this.applyUserSearch('');
    });

    // Mobile back button
    document.getElementById('mobile-back-btn').addEventListener('click', () => {
      document.getElementById('dashboard-view').classList.remove('mobile-chat-open');
      this.activePeer = null;
      this.renderUsersList();
    });

    // Send Message Form
    const messageForm = document.getElementById('message-form');
    const messageInput = document.getElementById('message-input');

    messageForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = messageInput.value;
      if (!text.trim()) return;
      messageInput.value = '';
      await this.sendMessage(text);
    });

    // Profile Modal Controls
    const modal = document.getElementById('profile-modal');
    const openModalBtn = document.getElementById('open-profile-modal-btn');
    const closeModalBtn = document.getElementById('close-profile-modal-btn');
    const cancelModalBtn = document.getElementById('cancel-profile-btn');
    const avatarFileInput = document.getElementById('avatar-file-input');
    const profileForm = document.getElementById('profile-form');

    openModalBtn.addEventListener('click', () => {
      if (!this.currentProfile) return;
      this.selectedAvatarFile = null;
      document.getElementById('profile-username-input').value = this.currentProfile.username;
      document.getElementById('profile-email-display').value = this.currentProfile.email;
      document.getElementById('modal-avatar-preview').src = Utils.getAvatarUrl(
        this.currentProfile.avatar_url,
        this.currentProfile.username
      );
      modal.classList.remove('hidden');
    });

    const closeModal = () => modal.classList.add('hidden');
    closeModalBtn.addEventListener('click', closeModal);
    cancelModalBtn.addEventListener('click', closeModal);

    // Preview selected profile image
    avatarFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (file.size > 2 * 1024 * 1024) {
        Utils.showToast('Image must be smaller than 2MB.', true);
        avatarFileInput.value = '';
        return;
      }

      this.selectedAvatarFile = file;
      const reader = new FileReader();
      reader.onload = (ev) => {
        document.getElementById('modal-avatar-preview').src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    // Save Profile Updates
    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newUsername = document.getElementById('profile-username-input').value.trim();
      const saveBtn = document.getElementById('save-profile-btn');

      if (!/^[a-zA-Z0-9_]{3,24}$/.test(newUsername)) {
        Utils.showToast('Username must be 3-24 alphanumeric/underscore characters.', true);
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      let avatarUrl = this.currentProfile.avatar_url;

      // Upload new avatar if selected
      if (this.selectedAvatarFile) {
        const fileExt = this.selectedAvatarFile.name.split('.').pop();
        const filePath = `${this.currentUser.id}/avatar_${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabaseClient.storage
          .from('avatars')
          .upload(filePath, this.selectedAvatarFile, { upsert: true });

        if (uploadError) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save Changes';
          Utils.showToast(`Avatar upload failed: ${uploadError.message}`, true);
          return;
        }

        const { data: publicUrlData } = supabaseClient.storage
          .from('avatars')
          .getPublicUrl(filePath);

        avatarUrl = publicUrlData.publicUrl;
      }

      const { error: updateError } = await supabaseClient
        .from('profiles')
        .update({
          username: newUsername,
          avatar_url: avatarUrl
        })
        .eq('id', this.currentUser.id);

      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Changes';

      if (updateError) {
        Utils.showToast(updateError.message, true);
      } else {
        await this.loadCurrentProfile();
        Utils.showToast('Profile updated!');
        closeModal();
      }
    });
  },

  scrollToBottom() {
    const container = document.getElementById('messages-container');
    container.scrollTop = container.scrollHeight;
  },

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};

// Boot Application
document.addEventListener('DOMContentLoaded', () => {
  ChatApp.init();
});