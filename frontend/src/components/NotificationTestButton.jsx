import { useState } from 'react';
import { 
  notify, 
  canShowNotifications, 
  getNotificationPermission,
  isNotificationsEnabled 
} from '../utils/notifications.js';

/**
 * Debug component to test notifications manually
 * Remove this in production or add conditional rendering for dev mode only
 */
function NotificationTestButton() {
  const [debugInfo, setDebugInfo] = useState(null);

  const testNotification = () => {
    console.log('=== NOTIFICATION TEST START ===');
    console.log('Can show notifications:', canShowNotifications());
    console.log('Permission:', getNotificationPermission());
    console.log('Enabled in localStorage:', isNotificationsEnabled());

    try {
      const result = notify(
        'Test Notification',
        'This is a test notification to verify the system is working.',
        {
          tag: 'test-notification',
          onClick: () => {
            console.log('Test notification clicked');
          }
        }
      );

      console.log('Notify result:', result);
      console.log('=== NOTIFICATION TEST END ===');

      if (!result) {
        setDebugInfo({
          success: false,
          permission: getNotificationPermission(),
          enabled: isNotificationsEnabled(),
          canShow: canShowNotifications(),
          error: 'notify() returned null'
        });
      } else {
        setDebugInfo({
          success: true,
          permission: getNotificationPermission(),
          enabled: isNotificationsEnabled(),
          canShow: canShowNotifications(),
          message: 'Notification created! Check your system tray or notification center.'
        });
      }
    } catch (error) {
      console.error('Exception in test:', error);
      setDebugInfo({
        success: false,
        permission: getNotificationPermission(),
        enabled: isNotificationsEnabled(),
        canShow: canShowNotifications(),
        error: error.message
      });
    }

    setTimeout(() => setDebugInfo(null), 8000);
  };

  // Only show in development
  if (import.meta.env.MODE !== 'development') {
    return null;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={testNotification}
        className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-primary hover:text-primary"
        title="Test notification - Check console (F12) for detailed logs"
      >
        🔔 Test
      </button>

      {debugInfo && (
        <div className={`absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border p-3 text-xs shadow-lg ${
          debugInfo.success 
            ? 'border-emerald-500/50 bg-slate-800 text-slate-300' 
            : 'border-rose-500/50 bg-slate-800 text-slate-300'
        }`}>
          <div className={`font-semibold mb-2 ${debugInfo.success ? 'text-emerald-300' : 'text-rose-300'}`}>
            {debugInfo.success ? '✅ Notification Created' : '❌ Cannot Show Notification'}
          </div>
          <div className="space-y-1">
            <div>Permission: <span className={debugInfo.permission === 'granted' ? 'text-emerald-400' : 'text-rose-400'}>{debugInfo.permission}</span></div>
            <div>Enabled: <span className={debugInfo.enabled ? 'text-emerald-400' : 'text-rose-400'}>{String(debugInfo.enabled)}</span></div>
            <div>Can Show: <span className={debugInfo.canShow ? 'text-emerald-400' : 'text-rose-400'}>{String(debugInfo.canShow)}</span></div>
          </div>
          {debugInfo.error && (
            <div className="mt-2 text-rose-300 text-xs">
              Error: {debugInfo.error}
            </div>
          )}
          {debugInfo.message && (
            <div className="mt-2 text-emerald-300 text-xs">
              {debugInfo.message}
            </div>
          )}
          <div className="mt-2 text-amber-300 text-xs">
            💡 Check browser console (F12) for detailed logs
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationTestButton;
