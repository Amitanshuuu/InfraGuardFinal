import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/axios.js';

const initialState = {
  name: '',
  email: '',
  password: '',
  role: 'citizen'
};

function RegisterPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(initialState);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSuccessRedirect = (role) => {
    if (role === 'admin') {
      navigate('/dashboard', { replace: true });
      return;
    }

    navigate('/report', { replace: true });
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

    return 'Unable to register. Please try again.';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await apiClient.post('/auth/register', formData);
      const { token, user } = response.data || {};

      if (!token || !user) {
        throw new Error('Missing authentication response');
      }

  localStorage.setItem('authToken', token);
  localStorage.setItem('authUser', JSON.stringify(user));
  window.dispatchEvent(new Event('auth-change'));
      handleSuccessRedirect(user.role);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-2xl rounded-lg border border-slate-800 bg-slate-900/80 p-8 shadow-md">
      <h1 className="text-2xl font-semibold text-slate-100">Create an account</h1>
      <p className="mt-2 text-sm text-slate-400">
        Join the community to submit issues and collaborate on timely resolutions.
      </p>

      <form className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2" onSubmit={handleSubmit} noValidate>
        <div className="space-y-2 md:col-span-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="name">
            Full name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={formData.name}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            placeholder="Alex Johnson"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="email">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={formData.email}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            placeholder="you@example.com"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={formData.password}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
            placeholder="Create a secure password"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-300" htmlFor="role">
            Role
          </label>
          <select
            id="role"
            name="role"
            value={formData.role}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-3 text-slate-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="citizen">Citizen</option>
            <option value="admin">Official</option>
          </select>
        </div>

        {error && (
          <div className="md:col-span-2">
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-md shadow-red-900/10">
              {error}
            </div>
          </div>
        )}

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-slate-950 shadow-md transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default RegisterPage;
