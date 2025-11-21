import { createContext, useContext, useEffect, useState } from 'react';
import getSocket from '../lib/socket.js';
import { handleSocketEvent } from '../utils/notificationHandlers.js';
import { canShowNotifications } from '../utils/notifications.js';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [isReady, setIsReady] = useState(false);
  const [notificationsEnabled, setNotificationsEnabledState] = useState(false);

  // Check auth status
  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('authToken');
      return !!token;
    };

    setIsReady(checkAuth());
    setNotificationsEnabledState(canShowNotifications());
  }, []);

  // Set up socket listeners when ready and notifications enabled
  useEffect(() => {
    if (!isReady || !notificationsEnabled) {
      return;
    }

    const socket = getSocket();

    // Unified handler that dispatches to notification logic
    const issueStatusUpdatedHandler = (payload) => {
      handleSocketEvent('issue:statusUpdated', payload);
    };

    const commentAddedHandler = (payload) => {
      handleSocketEvent('issue:commentAdded', payload);
    };

    const issueCreatedHandler = (payload) => {
      handleSocketEvent('issue:created', payload);
    };

    const criticalZoneHandler = (payload) => {
      handleSocketEvent('issue:criticalZoneDetected', payload);
    };

    // Register socket event listeners
    socket.on('issue:statusUpdated', issueStatusUpdatedHandler);
    socket.on('issue:commentAdded', commentAddedHandler);
    socket.on('issue:created', issueCreatedHandler);
    socket.on('issue:criticalZoneDetected', criticalZoneHandler);

    // Cleanup on unmount
    return () => {
      socket.off('issue:statusUpdated', issueStatusUpdatedHandler);
      socket.off('issue:commentAdded', commentAddedHandler);
      socket.off('issue:created', issueCreatedHandler);
      socket.off('issue:criticalZoneDetected', criticalZoneHandler);
    };
  }, [isReady, notificationsEnabled]);

  // Re-register listeners when notification settings change
  useEffect(() => {
    const handleNotificationChange = () => {
      setNotificationsEnabledState(canShowNotifications());
    };

    const handleAuthChange = () => {
      const token = localStorage.getItem('authToken');
      setIsReady(!!token);
      setNotificationsEnabledState(canShowNotifications());
    };

    window.addEventListener('notifications-changed', handleNotificationChange);
    window.addEventListener('auth-change', handleAuthChange);

    return () => {
      window.removeEventListener('notifications-changed', handleNotificationChange);
      window.removeEventListener('auth-change', handleAuthChange);
    };
  }, []);

  return (
    <NotificationContext.Provider value={{ isReady }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === null) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
}
