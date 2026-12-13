import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { Users, Calendar, HardDrive, Activity, Search, Eye, ShieldBan, Trash2, Info, X } from 'lucide-react';
import { motion } from 'motion/react';
import { notify } from '../lib/toast';
import { ConfirmModal } from '../components/ConfirmModal';
import { Loader } from '../components/Loader';
import {
  AdminUserRecord,
  fetchAdminData,
  updateAdminUserStatus,
  deleteAdminUser
} from '../lib/adminData';

export function AdminDashboard() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [userToDelete, setUserToDelete] = useState<AdminUserRecord | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const loadData = async () => {
      setLoading(true);
      try {
        const result = await fetchAdminData(user);
        if (!cancelled) {
          setUsers(result.users);
          setEvents(result.events);
          setUsingLocalFallback(result.usingLocalFallback);
        }
      } catch (error) {
        console.error("Error fetching admin data:", error);
        if (!cancelled) {
          notify.error("Failed to load dashboard data");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, authLoading]);

  const stats = useMemo(() => {
    const totalUsers = users.length;
    const totalEvents = events.length;
    let totalImages = 0;
    events.forEach(e => {
      if (Array.isArray(e.images)) totalImages += e.images.length;
    });
    const storageUsed = (totalImages * 2.5).toFixed(1);

    return {
      totalUsers,
      totalEvents,
      storageUsed: `${storageUsed} MB`,
    };
  }, [users, events]);

  const filteredUsers = useMemo(() => {
    return users.filter(u => 
      (u.displayName?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
      (u.email?.toLowerCase() || '').includes(searchQuery.toLowerCase())
    );
  }, [users, searchQuery]);

  const handleBanUser = async (uid: string) => {
    const userToUpdate = users.find(u => u.uid === uid);
    if (!userToUpdate) return;
    
    const newStatus = userToUpdate.status === 'Banned' ? 'Active' : 'Banned';
    
    try {
      await updateAdminUserStatus(uid, newStatus, usingLocalFallback);
      setUsers(prev => prev.map(u => (u.uid === uid ? { ...u, status: newStatus } : u)));
      notify.success(`User ${newStatus === 'Banned' ? 'banned' : 'unbanned'} successfully.`);
    } catch (error) {
      console.error("Error updating user status:", error);
      notify.error("Failed to update user status.");
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    
    try {
      await deleteAdminUser(userToDelete.uid, usingLocalFallback);
      setUsers(prev => prev.filter(u => u.uid !== userToDelete.uid));
      notify.success("User deleted successfully.");
    } catch (error) {
      console.error("Error deleting user:", error);
      notify.error("Failed to delete user.");
    } finally {
      setUserToDelete(null);
    }
  };

  if (authLoading) return <Loader />;
  if (!user || !isAdmin) return <Navigate to="/dashboard" replace />;
  if (loading) return <Loader />;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-8 text-slate-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Overview</h1>
          <p className="text-slate-400 mt-1">Platform statistics and user management.</p>
        </div>
      </div>

      {usingLocalFallback && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-sm">
          <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-300">Preview Admin Session (Local Directory)</p>
            <p className="text-xs text-amber-200/80 mt-0.5">
              Signed in via Instant 1-Click Access. Whitelist this preview domain in Firebase Authentication Settings and sign in with Google or Email/Password to manage live Firestore users directly.
            </p>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
              <Users className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <h3 className="text-slate-400 text-sm font-medium">Total Users</h3>
          <p className="text-3xl font-bold text-white mt-1">{stats.totalUsers}</p>
        </div>

        <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
              <Calendar className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <h3 className="text-slate-400 text-sm font-medium">Total Events Created</h3>
          <p className="text-3xl font-bold text-white mt-1">{stats.totalEvents}</p>
        </div>

        <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
              <HardDrive className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <h3 className="text-slate-400 text-sm font-medium">Total Storage Used</h3>
          <p className="text-3xl font-bold text-white mt-1">{stats.storageUsed}</p>
        </div>

        <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
              <Activity className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <h3 className="text-slate-400 text-sm font-medium">Server Status</h3>
          <div className="flex items-center gap-2 mt-1">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            <p className="text-xl font-bold text-white">Active</p>
          </div>
        </div>
      </div>

      {/* User Management Table */}
      <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-lg overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-white">User Management</h2>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-500" />
            </div>
            <input
              type="text"
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full sm:w-64 pl-10 pr-3 py-2 border border-slate-700 rounded-xl leading-5 bg-slate-800/50 text-slate-300 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 sm:text-sm transition-colors"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800">
            <thead className="bg-slate-900/80">
              <tr>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">User</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Events Hosted</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Storage Used</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Status</th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-medium text-slate-400 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-slate-900/30 divide-y divide-slate-800">
              {filteredUsers.map((u) => {
                const userEvents = events.filter(e => e.createdBy === u.uid || e.photographerId === u.uid);
                let userImages = 0;
                userEvents.forEach(e => {
                  if (Array.isArray(e.images)) userImages += e.images.length;
                });
                const userStorage = (userImages * 2.5).toFixed(1);

                return (
                  <tr key={u.uid} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10">
                          {u.photoURL ? (
                            <img className="h-10 w-10 rounded-full object-cover" src={u.photoURL} alt="" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold">
                              {(u.displayName || u.email || '?')[0].toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-white">{u.displayName || 'Unknown User'}</div>
                          <div className="text-sm text-slate-400">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-slate-300">{userEvents.length}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-slate-300">{userStorage} MB</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${
                        u.status === 'Banned' ? 'text-red-400' : 'text-emerald-400'
                      }`}>
                        {u.status || 'Active'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedUser(u)}
                          className="text-slate-400 hover:text-emerald-400 transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBanUser(u.uid)}
                          className={`${u.status === 'Banned' ? 'text-emerald-400 hover:text-emerald-300' : 'text-slate-400 hover:text-red-400'} transition-colors`} 
                          title={u.status === 'Banned' ? 'Unban User' : 'Ban User'}
                        >
                          <ShieldBan className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserToDelete(u)}
                          className="text-slate-400 hover:text-red-400 transition-colors" 
                          title="Delete User"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                    No users found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Details Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">User Details</h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Name</span>
                <span className="text-white font-medium">{selectedUser.displayName || 'Unknown'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Email</span>
                <span className="text-white font-medium truncate">{selectedUser.email}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Role</span>
                <span className="text-emerald-400 font-medium uppercase text-xs">{selectedUser.role || 'user'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Status</span>
                <span className={selectedUser.status === 'Banned' ? 'text-red-400 font-medium' : 'text-emerald-400 font-medium'}>
                  {selectedUser.status || 'Active'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">UID</span>
                <span className="text-slate-300 font-mono text-xs truncate max-w-[220px]">{selectedUser.uid}</span>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!userToDelete}
        title="Delete User"
        message={`Are you sure you want to permanently delete ${userToDelete?.displayName || userToDelete?.email}? This action cannot be undone.`}
        confirmText="Delete Permanently"
        onConfirm={handleDeleteUser}
        onCancel={() => setUserToDelete(null)}
      />
    </motion.div>
  );
}
