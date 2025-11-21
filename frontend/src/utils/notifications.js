/**
 * Browser Push Notifications Utility
 * Uses native Notification API with localStorage persistence
 */

import { saveNotificationToHistory } from '../components/NotificationCenter.jsx';

const STORAGE_KEY = 'notificationsEnabled';
const NOTIFICATION_ICON = '/favicon.png';
const DEDUPE_WINDOW_MS = 3000;

// In-memory deduplication cache
const recentNotifications = new Map();

/**
 * Check if notifications are enabled by user preference
 */
export function isNotificationsEnabled() {
  return localStorage.getItem(STORAGE_KEY) === 'true';
}

/**
 * Set notification preference
 */
export function setNotificationsEnabled(enabled) {
  localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
  window.dispatchEvent(new Event('notifications-changed'));
}

/**
 * Check if browser supports notifications and permission is granted
 */
export function canShowNotifications() {
  return (
    'Notification' in window &&
    Notification.permission === 'granted' &&
    isNotificationsEnabled()
  );
}

/**
 * Request notification permission from browser
 * @returns {Promise<boolean>} true if permission granted
 */
export async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission === 'denied') {
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  } catch (error) {
    console.error('Error requesting notification permission:', error);
    return false;
  }
}

/**
 * Show a browser notification with deduplication
 * @param {string} title - Notification title
 * @param {string} body - Notification body text
 * @param {Object} options - Additional options
 * @param {string} options.tag - Unique identifier for deduplication
 * @param {string} options.icon - Icon URL
 * @param {Function} options.onClick - Click handler
 */
export function notify(title, body, options = {}) {
  console.log('[notify] Called with:', { title, body, options });
  console.log('[notify] canShowNotifications():', canShowNotifications());
  
  if (!canShowNotifications()) {
    console.log('[notify] Blocked: canShowNotifications returned false');
    return null;
  }

  const { tag, icon = NOTIFICATION_ICON, onClick } = options;

  // Deduplication: skip if same tag was shown recently
  if (tag) {
    const lastShown = recentNotifications.get(tag);
    const now = Date.now();

    if (lastShown && now - lastShown < DEDUPE_WINDOW_MS) {
      console.log('[notify] Blocked: Duplicate within 3 seconds');
      return null;
    }

    recentNotifications.set(tag, now);

    // Cleanup old entries after 10 seconds
    setTimeout(() => {
      recentNotifications.delete(tag);
    }, DEDUPE_WINDOW_MS + 7000);
  }

  try {
    console.log('[notify] Creating notification...');
    const notification = new Notification(title, {
      body,
      icon,
      badge: icon,
      tag: tag || `notification-${Date.now()}`,
      requireInteraction: false,
      silent: false
    });

    console.log('[notify] Notification created successfully:', notification);

    // Save to history for notification center
    saveNotificationToHistory({
      title,
      body,
      tag,
      icon
    });

    if (onClick && typeof onClick === 'function') {
      notification.onclick = () => {
        window.focus();
        onClick();
        notification.close();
      };
    }

    // Auto-close after 6 seconds
    setTimeout(() => {
      notification.close();
    }, 6000);

    return notification;
  } catch (error) {
    console.error('[notify] Error showing notification:', error);
    return null;
  }
}

/**
 * Get current notification permission status
 */
export function getNotificationPermission() {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Clean up notification cache (for testing/debugging)
 */
export function clearNotificationCache() {
  recentNotifications.clear();
}
