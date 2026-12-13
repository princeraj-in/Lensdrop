import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { MailCheck, ShieldCheck, RefreshCw, Send, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { notify } from '../../lib/toast';
import { Loader } from '../../components/Loader';

export function AdminVerifyEmail() {
  const {
    user,
    loading,
    isAdmin,
    needsAdminVerification,
    sendVerificationEmail,
    refreshVerificationStatus,
    logout
  } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');

  // Countdown timer for resend button
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Auto-check when admin returns from inbox tab
  useEffect(() => {
    if (!needsAdminVerification) return;
    const handleWindowFocus = async () => {
      try {
        const verifiedAdmin = await refreshVerificationStatus();
        if (verifiedAdmin) {
          notify.success('Email verified! Welcome to Super Admin Console.');
          navigate('/admin/dashboard', { replace: true });
        }
      } catch {
        // silent background check
      }
    };
    window.addEventListener('focus', handleWindowFocus);
    return () => window.removeEventListener('focus', handleWindowFocus);
  }, [needsAdminVerification, refreshVerificationStatus, navigate]);

  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (!needsAdminVerification) return <Navigate to="/dashboard" replace />;

  const handleResend = async () => {
    if (cooldown > 0) return;
    setSending(true);
    setStatusMessage('');
    try {
      await sendVerificationEmail();
      setCooldown(60);
      setStatusMessage(`Verification link sent to ${user.email}. Please check your inbox and spam folder.`);
      notify.success('Verification email sent!');
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        setCooldown(60);
        setStatusMessage('A verification email was already sent recently. Please check your inbox or wait 60 seconds.');
      } else {
        setStatusMessage(err?.message || 'Failed to send verification email.');
      }
      notify.error('Could not resend verification email.');
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerification = async () => {
    setChecking(true);
    setStatusMessage('');
    try {
      const verifiedAdmin = await refreshVerificationStatus();
      if (verifiedAdmin) {
        notify.success('Email verified! Entering Admin Panel...');
        navigate('/admin/dashboard', { replace: true });
      } else {
        setStatusMessage('Email is still unverified. Click the verification link in your inbox first, then tap this button again.');
        notify.error('Email not verified yet.');
      }
    } catch (err: any) {
      setStatusMessage(err?.message || 'Unable to check verification status.');
      notify.error('Verification check failed.');
    } finally {
      setChecking(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-lg bg-slate-900/80 backdrop-blur-xl border border-emerald-500/30 rounded-3xl p-8 shadow-2xl text-slate-200"
      >
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <MailCheck className="w-8 h-8 text-emerald-400" />
          </div>
        </div>

        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Admin Security Gate</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Verify Your Email First
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Direct entry to the Super Admin Panel is disabled. Please verify your email address before accessing admin controls.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 mb-6">
          <p className="text-xs text-slate-400">Verification email target</p>
          <p className="text-sm font-semibold text-white mt-0.5 break-all">{user.email}</p>
          <ol className="mt-3 space-y-1.5 text-xs text-slate-400 list-decimal list-inside">
            <li>Open your email inbox (and check Spam/Promotions).</li>
            <li>Click the Firebase verification link sent to your email.</li>
            <li>Return here and click <span className="text-slate-200 font-medium">I&apos;ve Verified — Enter Admin Panel</span>.</li>
          </ol>
        </div>

        {statusMessage && (
          <div className="mb-6 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleCheckVerification}
            disabled={checking}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-60"
          >
            {checking ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{checking ? 'Checking Verification...' : "I've Verified — Enter Admin Panel"}</span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={sending || cooldown > 0}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4 text-emerald-400" />
            <span>
              {sending
                ? 'Sending Verification Link...'
                : cooldown > 0
                  ? `Resend Available in ${cooldown}s`
                  : 'Send / Resend Verification Email'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 text-xs font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out & Use Different Account</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
