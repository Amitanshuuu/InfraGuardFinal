import { useState, useEffect } from 'react';
import {
  isNotificationsEnabled,
  setNotificationsEnabled,
  requestNotificationPermission,
  getNotificationPermission
} from '../utils/notifications.js';

function NotificationToggle() {
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState('default');
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success'); // 'success' | 'error'

  useEffect(() => {
    setEnabled(isNotificationsEnabled());
    setPermission(getNotificationPermission());

    const handleNotificationChange = () => {
      setEnabled(isNotificationsEnabled());
    };

    window.addEventListener('notifications-changed', handleNotificationChange);

    return () => {
      window.removeEventListener('notifications-changed', handleNotificationChange);
    };
  }, []);

  const displayToast = (message, type = 'success') => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const handleToggle = async () => {
    if (enabled) {
      // Disable notifications
      setNotificationsEnabled(false);
      setEnabled(false);
      displayToast('Notifications disabled');
    } else {
      // Enable notifications - request permission first
      const granted = await requestNotificationPermission();

      if (granted) {
        setNotificationsEnabled(true);
        setEnabled(true);
        setPermission('granted');
        displayToast('Notifications enabled — you\'ll now receive updates');
      } else {
        setPermission(getNotificationPermission());
        if (getNotificationPermission() === 'denied') {
          displayToast('Notifications blocked in browser. Please enable in settings.', 'error');
        } else {
          displayToast('Notification permission required', 'error');
        }
      }
    }
  };

  const getBellIcon = () => {
    if (enabled && permission === 'granted') {
      // Enabled - solid bell
      return (
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2C11.172 2 10.5 2.672 10.5 3.5V4.1C8.053 4.567 6.25 6.704 6.25 9.25V14.25L4.5 16V17H19.5V16L17.75 14.25V9.25C17.75 6.704 15.947 4.567 13.5 4.1V3.5C13.5 2.672 12.828 2 12 2ZM10.5 19.5C10.5 20.328 11.172 21 12 21C12.828 21 13.5 20.328 13.5 19.5H10.5Z" />
        </svg>
      );
    } else {
      // Disabled - bell with slash
      return (
        <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.143 17.082a24.248 24.248 0 003.844.148m-3.844-.148a23.856 23.856 0 01-5.455-1.31 8.964 8.964 0 002.3-5.542m3.155 6.852a3 3 0 005.667 1.97m1.965-2.277L21 21m-4.225-4.225a23.81 23.81 0 003.536-1.003A8.967 8.967 0 0118 9.75V9A6 6 0 006.53 6.53m10.245 10.245L6.53 6.53M3 3l3.53 3.53" />
        </svg>
      );
    }
  };

  const getButtonClass = () => {
    const baseClass = 'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-200';
    
    if (enabled && permission === 'granted') {
      return `${baseClass} border border-primary bg-primary/10 text-primary hover:bg-primary/20`;
    }
    
    return `${baseClass} border border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300`;
  };

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        className={getButtonClass()}
        title={enabled ? 'Disable notifications' : 'Enable notifications'}
        aria-label={enabled ? 'Disable notifications' : 'Enable notifications'}
      >
        {getBellIcon()}
        <span className="hidden sm:inline">
          {enabled ? 'Notifications On' : 'Notifications Off'}
        </span>
      </button>

      {/* Toast notification */}
      {showToast && (
        <div className="fixed bottom-4 right-4 z-50 animate-slide-up">
          <div
            className={`rounded-lg border px-4 py-3 shadow-lg ${
              toastType === 'success'
                ? 'border-primary/50 bg-slate-800/95 text-slate-100'
                : 'border-rose-500/50 bg-slate-800/95 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-3">
              {toastType === 'success' ? (
                <svg className="h-5 w-5 text-primary" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
              ) : (
                <svg className="h-5 w-5 text-rose-400" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              )}
              <p className="text-sm font-medium">{toastMessage}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default NotificationToggle;
