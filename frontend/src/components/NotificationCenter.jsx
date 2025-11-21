import { useState, useEffect, useRef } from 'react';
import { formatDistanceToNow } from '../utils/dateUtils.js';

const STORAGE_KEY = 'notificationHistory';
const MAX_NOTIFICATIONS = 50;

/**
 * Get notification history from localStorage
 */
function getNotificationHistory() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Failed to parse notification history:', error);
    return [];
  }
}

/**
 * Save notification to history
 */
export function saveNotificationToHistory(notification) {
  try {
    const history = getNotificationHistory();
    const newNotification = {
      id: Date.now() + Math.random(),
      title: notification.title,
      body: notification.body,
      timestamp: new Date().toISOString(),
      read: false,
      ...notification
    };

    history.unshift(newNotification);

    // Keep only latest MAX_NOTIFICATIONS
    const trimmed = history.slice(0, MAX_NOTIFICATIONS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));

    // Dispatch event to update UI
    window.dispatchEvent(new Event('notification-history-updated'));
  } catch (error) {
    console.error('Failed to save notification:', error);
  }
}

/**
 * Mark notification as read
 */
function markAsRead(id) {
  try {
    const history = getNotificationHistory();
    const updated = history.map(notif => 
      notif.id === id ? { ...notif, read: true } : notif
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('notification-history-updated'));
  } catch (error) {
    console.error('Failed to mark notification as read:', error);
  }
}

/**
 * Mark all notifications as read
 */
function markAllAsRead() {
  try {
    const history = getNotificationHistory();
    const updated = history.map(notif => ({ ...notif, read: true }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('notification-history-updated'));
  } catch (error) {
    console.error('Failed to mark all as read:', error);
  }
}

/**
 * Clear all notifications
 */
function clearAllNotifications() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    window.dispatchEvent(new Event('notification-history-updated'));
  } catch (error) {
    console.error('Failed to clear notifications:', error);
  }
}

function NotificationCenter() {
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const loadNotifications = () => {
      const history = getNotificationHistory();
      setNotifications(history);
      setUnreadCount(history.filter(n => !n.read).length);
    };

    loadNotifications();

    const handleUpdate = () => {
      loadNotifications();
    };

    window.addEventListener('notification-history-updated', handleUpdate);

    return () => {
      window.removeEventListener('notification-history-updated', handleUpdate);
    };
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleNotificationClick = (notification) => {
    if (!notification.read) {
      markAsRead(notification.id);
    }
  };

  const handleMarkAllRead = () => {
    markAllAsRead();
  };

  const handleClearAll = () => {
    if (window.confirm('Clear all notifications?')) {
      clearAllNotifications();
    }
  };

  const getNotificationIcon = (title) => {
    if (title.includes('Issue Updated') || title.includes('Status')) {
      return '📝';
    }
    if (title.includes('Comment')) {
      return '💬';
    }
    if (title.includes('Critical Zone')) {
      return '⚠️';
    }
    return '🔔';
  };

  const formatTime = (timestamp) => {
    try {
      const date = new Date(timestamp);
      const now = new Date();
      const diffMs = now - date;
      const diffMins = Math.floor(diffMs / 60000);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
      
      return date.toLocaleDateString();
    } catch (error) {
      return 'Unknown';
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:border-primary hover:text-primary"
        title="Notification Center"
        aria-label="Notification Center"
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-xs font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-96 rounded-lg border border-slate-800 bg-slate-900 shadow-xl">
          {/* Header */}
          <div className="border-b border-slate-800 px-4 py-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Notifications {unreadCount > 0 && `(${unreadCount})`}
              </h3>
              <div className="flex gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs text-primary hover:underline"
                  >
                    Mark all read
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-xs text-slate-500 hover:text-rose-400"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Notification List */}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                <div className="mb-2 text-4xl">🔔</div>
                <p>No notifications yet</p>
                <p className="mt-1 text-xs">You'll see updates here when they arrive</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {notifications.map((notification) => (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => handleNotificationClick(notification)}
                    className={`w-full px-4 py-3 text-left transition hover:bg-slate-800/50 ${
                      !notification.read ? 'bg-primary/5' : ''
                    }`}
                  >
                    <div className="flex gap-3">
                      <div className="flex-shrink-0 text-2xl">
                        {getNotificationIcon(notification.title)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-sm font-medium ${
                            !notification.read ? 'text-slate-100' : 'text-slate-300'
                          }`}>
                            {notification.title}
                          </p>
                          {!notification.read && (
                            <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary"></span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                          {notification.body}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatTime(notification.timestamp)}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="border-t border-slate-800 px-4 py-2 text-center">
              <p className="text-xs text-slate-500">
                Showing {Math.min(notifications.length, MAX_NOTIFICATIONS)} of {notifications.length} notifications
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationCenter;
