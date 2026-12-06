
// ==========================================
// AUTHENTICATION & ONLINE PRESENCE MANAGER
// ==========================================
const AuthManager = {
  init() {
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const authSubtitle = document.getElementById('auth-subtitle');
    const logoutBtn = document.getElementById('logout-btn');

    // Tab switching
    tabLogin.addEventListener('click', () => {
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
      loginForm.classList.remove('hidden');
      registerForm.classList.add('hidden');
      authSubtitle.textContent = 'Sign in to connect instantly';
    });

    tabRegister.addEventListener('click', () => {
      tabRegister.classList.add('active');
      tabLogin.classList.remove('active');
      registerForm.classList.remove('hidden');
      loginForm.classList.add('hidden');
      authSubtitle.textContent = 'Create your PulseChat account';
    });

    // Handle Sign In
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const btn = document.getElementById('login-submit-btn');

      btn.disabled = true;
      btn.textContent = 'Signing in...';

      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

      btn.disabled = false;
      btn.textContent = 'Sign In';

      if (error) {
        Utils.showToast(error.message, true);
      } else {
        loginForm.reset();
        Utils.showToast('Welcome back!');
      }
    });

    // Handle Registration
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('reg-username').value.trim();
      const email = document.getElementById('reg-email').value.trim();
      const password = document.getElementById('reg-password').value;
      const btn = document.getElementById('reg-submit-btn');

      if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
        Utils.showToast('Username must be 3-24 characters (letters, numbers, underscores).', true);
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Creating account...';

      // Check if username is already taken
      const { data: existingUser } = await supabaseClient
        .from('profiles')
        .select('username')
        .ilike('username', username)
        .maybeSingle();

      if (existingUser) {
        btn.disabled = false;
        btn.textContent = 'Create Account';
        Utils.showToast('Username is already taken. Please choose another.', true);
        return;
      }

      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: { username }
        }
      });

      btn.disabled = false;
      btn.textContent = 'Create Account';

      if (error) {
        Utils.showToast(error.message, true);
      } else if (data.user && !data.session) {
        Utils.showToast('Registration successful! Please check your email to confirm your account.');
        tabLogin.click();
      } else {
        registerForm.reset();
        Utils.showToast('Account created successfully!');
      }
    });

    // Handle Logout
    logoutBtn.addEventListener('click', async () => {
      if (ChatApp.currentUser) {
        await this.setOnlineStatus(ChatApp.currentUser.id, false);
      }
      await ChatApp.cleanupSubscriptions();
      const { error } = await supabaseClient.auth.signOut();
      if (error) {
        Utils.showToast(error.message, true);
      } else {
        Utils.showToast('Logged out successfully.');
      }
    });

    // Track browser close / tab visibility for online status
    window.addEventListener('beforeunload', () => {
      if (ChatApp.currentUser) {
        this.setOnlineStatus(ChatApp.currentUser.id, false);
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!ChatApp.currentUser) return;
      const isOnline = document.visibilityState === 'visible';
      this.setOnlineStatus(ChatApp.currentUser.id, isOnline);
    });
  },

  async setOnlineStatus(userId, isOnline) {
    if (!userId) return;
    await supabaseClient
      .from('profiles')
      .update({
        is_online: isOnline,
        last_seen: new Date().toISOString()
      })
      .eq('id', userId);
  }
};