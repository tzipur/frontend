// Moved from src/hooks/useAuth.ts: the helpers it returned next to the context.
// Nothing called them. They ran inside useAuth, where `context` is the AuthContext value.

const loginAsGuest = () => {
  if (!sessionStorage.getItem('guest_user_id')) {
    sessionStorage.setItem('guest_user_id', context.user?.id || crypto.randomUUID());
  }
  window.dispatchEvent(new Event('auth_changed'));
};

const login = (userId: string, nickname: string) => {
  localStorage.setItem('user_id', userId);
  localStorage.setItem('nickname', nickname);
  sessionStorage.setItem('active_user_id', userId);
  window.dispatchEvent(new Event('auth_changed'));
};

const logout = () => {
  localStorage.removeItem('user_id');
  localStorage.removeItem('nickname');
  sessionStorage.removeItem('guest_user_id');
  sessionStorage.removeItem('active_user_id');
  window.dispatchEvent(new Event('auth_changed'));
};
