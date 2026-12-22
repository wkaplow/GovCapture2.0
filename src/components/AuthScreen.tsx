import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { SafeUser } from '../types/auth';
import { TenicaLogo } from './TenicaLogo';

interface AuthScreenProps {
  needsSetup: boolean;
  onAuthenticated: (token: string, user: SafeUser) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ needsSetup, onAuthenticated }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (needsSetup) {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const body = needsSetup
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: SafeUser;
        error?: string;
      };

      if (!res.ok || !payload.token || !payload.user) {
        setError(payload.error || 'Authentication failed. Please check your credentials.');
        return;
      }

      onAuthenticated(payload.token, payload.user);
    } catch {
      setError('Unable to reach the server. Please verify the application is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Panel */}
      <div className="lg:w-[44%] bg-[#14161A] text-slate-100 border-t-4 border-[#8E2439] p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center bg-white rounded-md px-5 py-3.5 shadow-xs">
            <TenicaLogo className="h-10 w-auto" />
          </div>
          <h1 className="mt-10 text-3xl sm:text-4xl font-display font-bold text-white tracking-tight leading-tight text-balance">
            Federal Capture & Acquisition Pipeline Management
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            Track TENICA Global Solutions opportunities from Initial Capture through Protest,
            coordinate government timeline milestones, assign capture workstreams, and generate
            executive briefings.
          </p>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 space-y-4">
          <div className="text-xs font-semibold text-slate-300">Role-Based Access Controls</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="font-semibold text-white">Administrator</div>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Full pipeline control, user provisioning, and role management.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">Member</div>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Manage pursuits, milestones, activities, amendments, and exports.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white">Read-Only</div>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Inspect pipeline, waterfall, calendar, and download briefings.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8">
          <div className="mb-6">
            {needsSetup && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E2439] mb-2">
                <ShieldCheck className="w-4 h-4" />
                First-Run System Setup
              </div>
            )}
            <h2 className="text-2xl font-display font-bold text-slate-900">
              {needsSetup ? 'Create Administrator Account' : 'Sign in to TENICA GovCapture'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              {needsSetup
                ? 'Configure the initial Administrator account to unlock your workspace and add team members.'
                : 'Enter your assigned email address and password to access your capture pipeline.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Jordan Vance"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@tenicags.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Password {needsSetup && <span className="text-slate-400 font-normal">(min. 8 characters)</span>}
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  minLength={needsSetup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#8E2439]/20 focus:border-[#8E2439]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#8E2439] rounded-md hover:bg-[#751C2E] disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {needsSetup ? 'Creating Account...' : 'Signing In...'}
                </>
              ) : needsSetup ? (
                'Create Administrator & Enter'
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {!needsSetup && (
            <p className="mt-6 text-xs text-slate-500 leading-relaxed">
              Need an account or a role change? Contact a system Administrator to provision your
              credentials.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
