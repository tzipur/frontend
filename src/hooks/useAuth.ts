import { useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { deviceStore } from '../lib/deviceStore';

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  const loginAsGuest = () => {
    if (!deviceStore.session.get('guest_user_id')) {
      deviceStore.session.set('guest_user_id', context.user?.id || crypto.randomUUID());
    }
    window.dispatchEvent(new Event('auth_changed'));
  };

  const login = (userId: string, nickname: string) => {
    deviceStore.local.set('user_id', userId);
    deviceStore.local.set('nickname', nickname);
    deviceStore.session.set('active_user_id', userId);
    window.dispatchEvent(new Event('auth_changed'));
  };

  const logout = () => {
    deviceStore.local.remove('user_id');
    deviceStore.local.remove('nickname');
    deviceStore.session.remove('guest_user_id');
    deviceStore.session.remove('active_user_id');
    window.dispatchEvent(new Event('auth_changed'));
  };

  return { ...context, loginAsGuest, login, logout };
};
