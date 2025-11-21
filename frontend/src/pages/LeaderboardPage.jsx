import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '../api/axios';

const LeaderboardPage = () => {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(10);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchLeaderboard = async () => {
      setLoading(true);
      try {
        const { data } = await axios.get(`/gamification/leaderboard?limit=${limit}`);
        setLeaderboard(data.leaderboard || []);
      } catch (error) {
        console.error('Failed to fetch leaderboard:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchLeaderboard();
  }, [limit]);

  const getLevelEmoji = (level) => {
    switch (level) {
      case 'Community Hero':
        return '🏆';
      case 'Community Helper':
        return '🤝';
      case 'Active Reporter':
        return '📢';
      default:
        return '👤';
    }
  };

  const getRankColor = (rank) => {
    if (rank === 1) return 'text-yellow-500';
    if (rank === 2) return 'text-gray-400';
    if (rank === 3) return 'text-amber-600';
    return 'text-gray-600';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/3 mb-6"></div>
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-20 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold text-gray-800">🏆 Leaderboard</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setLimit(10)}
              className={`px-4 py-2 rounded ${limit === 10 ? 'bg-blue-600 text-white' : 'bg-white text-gray-700'}`}
            >
              Top 10
            </button>
            <button
              onClick={() => setLimit(25)}
              className={`px-4 py-2 rounded ${limit === 25 ? 'bg-blue-600 text-white' : 'bg-white text-gray-700'}`}
            >
              Top 25
            </button>
            <button
              onClick={() => setLimit(50)}
              className={`px-4 py-2 rounded ${limit === 50 ? 'bg-blue-600 text-white' : 'bg-white text-gray-700'}`}
            >
              Top 50
            </button>
          </div>
        </div>

        {leaderboard.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
            No users on the leaderboard yet.
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="divide-y divide-gray-200">
              {leaderboard.map((user) => (
                <div
                  key={user.userId}
                  onClick={() => navigate(`/users/${user.userId}`)}
                  className="flex items-center gap-4 p-4 hover:bg-gray-50 cursor-pointer transition-colors"
                >
                  {/* Rank */}
                  <div className={`text-2xl font-bold ${getRankColor(user.rank)} w-12 text-center`}>
                    {user.rank <= 3 ? (
                      <span className="text-3xl">
                        {user.rank === 1 && '🥇'}
                        {user.rank === 2 && '🥈'}
                        {user.rank === 3 && '🥉'}
                      </span>
                    ) : (
                      user.rank
                    )}
                  </div>

                  {/* Avatar */}
                  <div className="flex-shrink-0">
                    {user.profileImage ? (
                      <img
                        src={user.profileImage}
                        alt={user.name}
                        className="w-12 h-12 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white font-bold text-lg">
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* User Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-gray-800 truncate">{user.name}</div>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <span>{getLevelEmoji(user.level)}</span>
                      <span>{user.level}</span>
                    </div>
                  </div>

                  {/* Points */}
                  <div className="text-right">
                    <div className="text-2xl font-bold text-blue-600">{user.points}</div>
                    <div className="text-xs text-gray-500">points</div>
                  </div>

                  {/* Progress */}
                  {user.level !== 'Community Hero' && (
                    <div className="w-32 hidden md:block">
                      <div className="text-xs text-gray-500 mb-1">
                        {Math.round(user.progressPercentage)}% to next level
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-blue-500 to-indigo-500 h-2 rounded-full"
                          style={{ width: `${user.progressPercentage}%` }}
                        ></div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="font-semibold text-blue-900 mb-2">How to earn points:</h3>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• Report an Issue: <span className="font-semibold">+10 points</span></li>
            <li>• Comment on an Issue: <span className="font-semibold">+5 points</span></li>
            <li>• Receive an Upvote: <span className="font-semibold">+2 points</span></li>
            <li>• Give an Upvote: <span className="font-semibold">+1 point</span></li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default LeaderboardPage;
