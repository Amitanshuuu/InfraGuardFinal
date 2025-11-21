import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../api/axios.js';
import PointsBadge from '../components/PointsBadge.jsx';

const initialFormState = {
  name: '',
  profileImage: ''
};

const formatDate = (value) => {
  if (!value) {
    return 'Unknown';
  }

  try {
    const date = new Date(value);
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } catch (error) {
    return 'Unknown';
  }
};

const formatDateTime = (value) => {
  if (!value) {
    return 'N/A';
  }

  try {
    const date = new Date(value);
    return date.toLocaleString();
  } catch (error) {
    return 'N/A';
  }
};

const formatCategory = (value) =>
  (value || '')
    .split(' ')
    .map((segment) => (segment ? segment[0].toUpperCase() + segment.slice(1) : segment))
    .join(' ');

const activityBadgeClass = {
  reported: 'bg-primary/15 text-primary border border-primary/20',
  upvoted: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  downvoted: 'bg-rose-500/15 text-rose-300 border border-rose-500/30',
  commented: 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
};

const extractErrorMessage = (err) => {
  if (err.response?.data?.message) {
    return err.response.data.message;
  }

  if (err.response?.data?.errors?.length) {
    return err.response.data.errors[0].msg;
  }

  if (err.message === 'Network Error') {
    return 'Cannot reach the API server. Confirm it is running and the base URL is correct.';
  }

  return 'Unable to complete the request. Please try again.';
};

function ProfilePage() {
  const { userId } = useParams(); // Get userId from URL params if viewing another user's profile
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [activity, setActivity] = useState([]);
  const [formData, setFormData] = useState(initialFormState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchProfile = async () => {
      setLoading(true);
      setError('');

      try {
        // If userId is provided, fetch that user's profile, otherwise fetch current user
        const endpoint = userId ? `/user/${userId}/profile` : '/user/profile';
        const response = await apiClient.get(endpoint);
        
        if (!isMounted) {
          return;
        }

        const profileData = response.data?.profile ?? null;
        const activityData = Array.isArray(response.data?.activity) ? response.data.activity : [];
        const ownProfile = response.data?.isOwnProfile ?? !userId;

        setProfile(profileData);
        setActivity(activityData);
        setIsOwnProfile(ownProfile);
        
        if (ownProfile) {
          setFormData({
            name: profileData?.name ?? '',
            profileImage: profileData?.profileImage ?? ''
          });
        }
      } catch (err) {
        if (!isMounted) {
          return;
        }
        setError(extractErrorMessage(err));
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchProfile();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const totals = useMemo(() => profile?.totals ?? {}, [profile]);

  const gamification = useMemo(() => {
    const summary = profile?.gamification;
    if (summary) {
      return {
        ...summary,
        level: summary.level ?? profile?.level ?? 'Citizen',
        points: summary.points ?? profile?.points ?? 0
      };
    }

    return {
      level: profile?.level ?? 'Citizen',
      points: profile?.points ?? 0,
      currentLevelMinPoints: 0,
      nextLevel: null,
      nextLevelMinPoints: null,
      progressPercentage: profile?.points ? Math.min(100, Math.round(Math.min(profile.points, 100))) : 0,
      pointsToNext: 0
    };
  }, [profile]);

  const progressPercent = useMemo(
    () => Math.min(100, Math.max(0, gamification.progressPercentage ?? 0)),
    [gamification.progressPercentage]
  );

  const levelLabel = gamification.level ?? 'Citizen';
  const nextLevelLabel = gamification.nextLevel ?? null;
  const pointsToNext = Math.max(0, Math.round(gamification.pointsToNext ?? 0));

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleImageUpload = async (event) => {
    const [file] = event.target.files || [];
    if (!file) {
      return;
    }

    setError('');
    setSuccess('');
    setIsUploading(true);

    try {
      const data = new FormData();
      data.append('image', file);

      const response = await apiClient.post('/upload', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const uploadedUrl = response.data?.url;
      if (!uploadedUrl) {
        throw new Error('Upload failed. Please try again.');
      }

      setFormData((prev) => ({
        ...prev,
        profileImage: uploadedUrl
      }));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setIsSaving(true);

    try {
      const payload = {
        name: formData.name,
        profileImage: formData.profileImage
      };

      const response = await apiClient.patch('/user/profile', payload);
      const updatedUser = response.data?.user;

      if (!updatedUser) {
        throw new Error('Profile update failed.');
      }

      setProfile((prev) => {
        const nextGamification = updatedUser.gamification ?? prev?.gamification;
        const nextLevel = nextGamification?.level ?? updatedUser.level ?? prev?.level;
        const nextPoints = nextGamification?.points ?? updatedUser.points ?? prev?.points ?? 0;

        if (prev) {
          return {
            ...prev,
            name: updatedUser.name,
            profileImage: updatedUser.profileImage ?? '',
            level: nextLevel,
            points: nextPoints,
            gamification: nextGamification ?? {
              level: nextLevel,
              points: nextPoints,
              currentLevelMinPoints: prev?.gamification?.currentLevelMinPoints ?? 0,
              nextLevel: prev?.gamification?.nextLevel ?? null,
              nextLevelMinPoints: prev?.gamification?.nextLevelMinPoints ?? null,
              progressPercentage: prev?.gamification?.progressPercentage ?? 0,
              pointsToNext: prev?.gamification?.pointsToNext ?? 0
            }
          };
        }

        return prev;
      });

      setFormData({
        name: updatedUser.name ?? '',
        profileImage: updatedUser.profileImage ?? ''
      });

  localStorage.setItem('authUser', JSON.stringify(updatedUser));
      if (updatedUser.role) {
        localStorage.setItem('authRole', updatedUser.role);
      }
      window.dispatchEvent(new Event('auth-change'));

      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="flex h-72 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/80 text-sm text-slate-300">
        Loading your profile…
      </section>
    );
  }

  if (error && !profile) {
    return (
      <section className="rounded-xl border border-red-500/20 bg-red-500/10 px-6 py-8 text-sm text-red-200 shadow-md">
        {error}
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <header className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-slate-100">
            {isOwnProfile ? 'Your Profile' : `${profile?.name}'s Profile`}
          </h1>
          <p className="text-sm text-slate-400">
            {isOwnProfile 
              ? 'Manage your account details and review recent activity across the community.'
              : 'View user stats and activity history.'
            }
          </p>
        </div>
        {!isOwnProfile && (
          <button
            onClick={() => navigate('/profile')}
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:border-primary hover:text-primary"
          >
            View My Profile
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/80 p-6 shadow-md lg:col-span-1">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="h-32 w-32 overflow-hidden rounded-full border border-slate-800 bg-slate-900">
              {formData.profileImage ? (
                <img src={formData.profileImage} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-semibold text-primary">
                  {(profile?.name || 'User')
                    .split(' ')
                    .filter(Boolean)
                    .map((segment) => segment[0]?.toUpperCase())
                    .join('')
                    .slice(0, 2)}
                </div>
              )}
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-100">{profile?.name}</h2>
              {profile?.email && <p className="text-sm text-slate-400">{profile.email}</p>}
              {!profile?.email && !isOwnProfile && (
                <p className="text-xs text-slate-500">Email hidden</p>
              )}
            </div>
          </div>

          <div className="w-full space-y-2 text-center">
            <span className="inline-flex items-center justify-center rounded-full border border-primary/40 bg-primary/10 px-4 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
              {levelLabel}
            </span>
            <p className="text-sm font-medium text-slate-200">{gamification.points} points earned</p>
          </div>

          {/* Gamification Card */}
          <div className="mt-4">
            <PointsBadge userId={isOwnProfile ? null : userId} variant="full" />
          </div>

          <div className="w-full space-y-2">
            <div className="flex justify-between text-[11px] uppercase tracking-wide text-slate-500">
              <span>{gamification.currentLevelMinPoints ?? 0} pts</span>
              <span>{nextLevelLabel ? `${gamification.nextLevelMinPoints ?? 0} pts` : 'Max level'}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800">
              <div
                className="h-2 rounded-full bg-primary transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {nextLevelLabel ? `${pointsToNext} pts until ${nextLevelLabel}` : 'Top tier achieved'}
            </p>
          </div>

          <dl className="space-y-2 text-sm text-slate-300">
            <div className="flex justify-between">
              <dt className="text-slate-500">Role</dt>
              <dd className="font-medium text-slate-200">{profile?.role}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Joined</dt>
              <dd className="font-medium text-slate-200">{formatDate(profile?.joinedAt)}</dd>
            </div>
          </dl>

          {isOwnProfile && (
            <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2 text-left">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="name">
                Display name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                value={formData.name}
                onChange={handleInputChange}
                className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-sm text-slate-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                placeholder="Your name"
              />
            </div>

            <div className="space-y-2 text-left">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="profileImage">
                Profile photo
              </label>
              <input
                id="profileImage"
                name="profileImage"
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="w-full cursor-pointer rounded-lg border border-dashed border-slate-700 bg-slate-900/40 px-4 py-3 text-sm text-slate-400 focus:outline-none"
                disabled={isUploading}
              />
              {isUploading && (
                <p className="text-xs text-slate-500">Uploading photo…</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving || isUploading}
              className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-slate-950 shadow-md transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSaving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
          )}
        </aside>

        <div className="space-y-6 rounded-xl border border-slate-800 bg-slate-900/80 p-6 shadow-md lg:col-span-2">
          <h2 className="text-lg font-semibold text-slate-100">Account overview</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Experience points</p>
              <p className="mt-2 text-3xl font-bold text-primary">{gamification.points}</p>
              <p className="mt-1 text-xs text-slate-500">Level: {levelLabel}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Issues reported</p>
              <p className="mt-2 text-2xl font-bold text-slate-100">{totals.issuesReported ?? 0}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comments made</p>
              <p className="mt-2 text-2xl font-bold text-slate-100">{totals.commentsMade ?? 0}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Upvotes cast</p>
              <p className="mt-2 text-2xl font-bold text-emerald-300">{totals.upvotes ?? 0}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Downvotes cast</p>
              <p className="mt-2 text-2xl font-bold text-rose-300">{totals.downvotes ?? 0}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">Recent activity</h3>
              <span className="text-xs uppercase tracking-wide text-slate-500">Last {activity.length} events</span>
            </div>

            {activity.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-6 text-center text-sm text-slate-400">
                No recent activity yet. Report an issue, leave a comment, or support a neighbour to get started.
              </div>
            ) : (
              <ul className="space-y-3">
                {activity.map((entry) => (
                  <li
                    key={`${entry.type}-${entry.issueId}-${entry.timestamp}`}
                    className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-3 shadow-sm md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-100">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                            activityBadgeClass[entry.type] ?? 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {entry.type === 'reported'
                            ? 'Reported'
                            : entry.type === 'commented'
                              ? 'Commented'
                              : entry.type === 'downvoted'
                                ? 'Downvoted'
                                : 'Upvoted'}
                        </span>
                        <span className="font-semibold">{entry.title ?? 'Unknown issue'}</span>
                        {entry.category && (
                          <span className="text-xs text-slate-400">• {formatCategory(entry.category)}</span>
                        )}
                        {entry.status && (
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-300">
                            {entry.status}
                          </span>
                        )}
                      </div>
                      {entry.type === 'commented' && entry.commentText && (
                        <p className="text-xs text-slate-400">“{entry.commentText}”</p>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 md:text-right">{formatDateTime(entry.timestamp)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default ProfilePage;
