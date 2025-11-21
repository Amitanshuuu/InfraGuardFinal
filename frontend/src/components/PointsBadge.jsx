import { useEffect, useState } from 'react';
import axios from '../api/axios';

const PointsBadge = ({ userId, variant = 'full', className = '' }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const endpoint = userId ? `/gamification/user/${userId}` : '/gamification/me';
        const { data } = await axios.get(endpoint);
        setStats(data);
      } catch (error) {
        console.error('Failed to fetch gamification stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [userId]);

  if (loading) {
    return variant === 'mini' ? (
      <span className={`text-xs text-gray-500 ${className}`}>Loading...</span>
    ) : (
      <div className={`animate-pulse ${className}`}>
        <div className="h-16 bg-gray-200 rounded"></div>
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  const { points, level, currentPoints, pointsForNextLevel, progressPercentage } = stats;

  // Mini variant - compact display
  if (variant === 'mini') {
    return (
      <div className={`flex items-center gap-2 text-sm ${className}`}>
        <span className="font-semibold text-blue-600">{points}</span>
        <span className="text-gray-600">pts</span>
        <span className="text-xs text-gray-500">•</span>
        <span className="text-xs font-medium text-gray-700">{level}</span>
      </div>
    );
  }

  // Full variant - detailed display with progress bar
  return (
    <div className={`bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-4 border border-blue-200 ${className}`}>
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-sm font-medium text-gray-700">Level: {level}</div>
          <div className="text-2xl font-bold text-blue-600">{points} points</div>
        </div>
        <div className="text-4xl">
          {level === 'Citizen' && '👤'}
          {level === 'Active Reporter' && '📢'}
          {level === 'Community Helper' && '🤝'}
          {level === 'Community Hero' && '🏆'}
        </div>
      </div>
      
      {level !== 'Community Hero' && (
        <div className="mt-3">
          <div className="flex justify-between text-xs text-gray-600 mb-1">
            <span>{currentPoints} / {pointsForNextLevel}</span>
            <span>{Math.round(progressPercentage)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-gradient-to-r from-blue-500 to-indigo-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            ></div>
          </div>
        </div>
      )}

      <div className="mt-3 text-xs text-gray-600">
        <div className="flex justify-between">
          <span>Report Issue</span>
          <span className="font-medium text-green-600">+10</span>
        </div>
        <div className="flex justify-between">
          <span>Comment</span>
          <span className="font-medium text-green-600">+5</span>
        </div>
        <div className="flex justify-between">
          <span>Upvote Received</span>
          <span className="font-medium text-green-600">+2</span>
        </div>
      </div>
    </div>
  );
};

export default PointsBadge;
