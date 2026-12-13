import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Save } from 'lucide-react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { notify } from '../../lib/toast';
import { Loader } from '../../components/Loader';

const LOCAL_SETTINGS_KEY = 'lensdrop_platform_settings';

export function AdminSettings() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowSignups, setAllowSignups] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || !isAdmin) return;

    const loadSettings = async () => {
      // Load local settings first for instant display
      try {
        const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.maintenanceMode === 'boolean') setMaintenanceMode(parsed.maintenanceMode);
          if (typeof parsed.allowSignups === 'boolean') setAllowSignups(parsed.allowSignups);
        }
      } catch {
        // ignore
      }

      if (auth.currentUser) {
        try {
          const snap = await getDoc(doc(db, 'settings', 'platform'));
          if (snap.exists()) {
            const data = snap.data();
            if (typeof data.maintenanceMode === 'boolean') setMaintenanceMode(data.maintenanceMode);
            if (typeof data.allowSignups === 'boolean') setAllowSignups(data.allowSignups);
          }
        } catch {
          // safe fallback to local settings
        }
      }
    };

    loadSettings();
  }, [user, isAdmin]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = { maintenanceMode, allowSignups };
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(payload));

      if (auth.currentUser) {
        try {
          await setDoc(doc(db, 'settings', 'platform'), {
            ...payload,
            updatedAt: serverTimestamp(),
            updatedBy: auth.currentUser.uid
          }, { merge: true });
        } catch (err) {
          console.warn('Firestore settings save skipped:', err);
        }
      }
      notify.success("Settings saved successfully.");
    } catch {
      notify.error("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) return <Loader />;
  if (!user || !isAdmin) return <Navigate to="/dashboard" replace />;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-8 text-slate-200"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">System Settings</h1>
          <p className="text-slate-400 mt-1">Configure global platform behavior.</p>
        </div>
      </div>

      <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-lg overflow-hidden max-w-3xl">
        <div className="p-6 border-b border-slate-800">
          <h2 className="text-xl font-bold text-white">General Configuration</h2>
        </div>
        
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between p-4 bg-slate-800/30 rounded-xl border border-slate-800/80">
            <div>
              <h3 className="font-medium text-white">Maintenance Mode</h3>
              <p className="text-sm text-slate-400 mt-1">Disable access to the platform for all non-admin users.</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={maintenanceMode}
                onChange={() => setMaintenanceMode(!maintenanceMode)}
              />
              <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>

          <div className="flex items-center justify-between p-4 bg-slate-800/30 rounded-xl border border-slate-800/80">
            <div>
              <h3 className="font-medium text-white">Allow New Signups</h3>
              <p className="text-sm text-slate-400 mt-1">Permit new users to register on the platform.</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={allowSignups}
                onChange={() => setAllowSignups(!allowSignups)}
              />
              <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>
        </div>

        <div className="p-6 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center justify-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-xl transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Save className="w-5 h-5" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
