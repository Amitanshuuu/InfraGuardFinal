/**
 * Centralized Socket Event Handler for Push Notifications
 * Filters events and triggers notifications only for relevant users
 */

import { notify, canShowNotifications } from '../utils/notifications.js';

/**
 * Get current authenticated user from localStorage
 */
function getCurrentUser() {
  try {
    const userStr = localStorage.getItem('authUser');
    return userStr ? JSON.parse(userStr) : null;
  } catch (error) {
    console.error('Failed to parse auth user:', error);
    return null;
  }
}

/**
 * Extract user ID from various formats
 */
function extractUserId(user) {
  if (!user) return null;
  return user._id || user.id || null;
}

/**
 * Check if current user is the issue reporter
 */
function isIssueReporter(issue) {
  const currentUser = getCurrentUser();
  if (!currentUser) return false;

  const currentUserId = extractUserId(currentUser);
  const reporterId = extractUserId(issue.createdBy) || issue.reporterId;

  return currentUserId === reporterId;
}

/**
 * Handle issue status update notification
 * Only notify if the current user is the issue reporter
 */
export function handleIssueStatusUpdate(payload) {
  if (!canShowNotifications()) {
    return;
  }

  const { issue, newStatus, title } = payload;

  if (!issue && !payload._id) {
    return;
  }

  // Check if current user is the reporter
  if (isIssueReporter(payload)) {
    const issueTitle = title || issue?.title || 'Your issue';
    const status = newStatus || payload.status || 'updated';

    notify(
      'Issue Updated',
      `${issueTitle} is now ${status}.`,
      {
        tag: `status-${payload._id || issue._id}`,
        onClick: () => {
          // Focus window when notification is clicked
          window.focus();
        }
      }
    );
  }
}

/**
 * Handle new comment notification
 * Only notify if current user is the issue reporter
 */
export function handleCommentAdded(payload) {
  if (!canShowNotifications()) {
    return;
  }

  const { issue, comment, issueId } = payload;

  if (!comment) {
    return;
  }

  // Don't notify if the commenter is the current user
  const currentUser = getCurrentUser();
  const currentUserId = extractUserId(currentUser);
  const commenterId = extractUserId(comment.user);
  
  if (currentUserId === commenterId) {
    return;
  }

  // Check if current user is the reporter of this issue
  const issueData = issue || { _id: issueId };
  
  if (issue && isIssueReporter(issueData)) {
    const commenterName = comment.user?.name || comment.authorName || 'Someone';
    const issueTitle = issue?.title || 'your issue';

    notify(
      'New Comment',
      `${commenterName} commented on ${issueTitle}.`,
      {
        tag: `comment-${comment._id || Date.now()}`,
        onClick: () => {
          window.focus();
        }
      }
    );
  }
}

/**
 * Handle new issue created (optional - location-based)
 * Currently disabled unless location-based subscription is implemented
 */
export function handleIssueCreated(payload) {
  // Skip for now - would require location-based filtering
  // const { issue } = payload;
  // const currentUser = getCurrentUser();
  
  // Future: Check if issue is in user's area/ward
  // if (isInUserArea(issue.location, currentUser.location)) {
  //   notify('New Local Issue', `${issue.title} reported nearby.`);
  // }
}

/**
 * Handle critical zone detected notification
 * Notify all users about critical zones (public safety concern)
 */
export function handleCriticalZoneDetected(payload) {
  if (!canShowNotifications()) {
    return;
  }

  const { zone } = payload;

  if (!zone) {
    return;
  }

  const category = zone.category || 'Unknown';
  const count = zone.count || zone.issueIds?.length || 0;

  notify(
    'Critical Zone Alert',
    `${count} reports in ${category} category detected in an area.`,
    {
      tag: `critical-${zone.category}-${zone.center?.lat}`,
      onClick: () => {
        window.focus();
      }
    }
  );
}

/**
 * Central event dispatcher for socket events
 * Routes events to appropriate notification handlers
 */
export function handleSocketEvent(eventName, payload) {
  switch (eventName) {
    case 'issue:statusUpdated':
      handleIssueStatusUpdate(payload);
      break;

    case 'issue:commentAdded':
      handleCommentAdded(payload);
      break;

    case 'issue:created':
      handleIssueCreated(payload);
      break;

    case 'issue:criticalZoneDetected':
      handleCriticalZoneDetected(payload);
      break;

    default:
      // Ignore unknown events
      break;
  }
}
