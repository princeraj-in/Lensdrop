import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { motion } from 'motion/react';
import { Loader } from '../../components/Loader';
import { fetchAdminData } from '../../lib/adminData';

export function AdminEvents() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const loadEvents = async () => {
      try {
        const result = await fetchAdminData(user);
        if (!cancelled) {
          setEvents(result.events);
        }
      } catch (error) {
        console.error("Error fetching events:", error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadEvents();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, authLoading]);

  const filteredEvents = events.filter(e => 
    (e.title?.toLowerCase() || '').includes(searchQuery.toLowerCase())
  );

  if (authLoading) return <Loader />;
  if (!user || !isAdmin) return <Navigate to="/dashboard" replace />;
  if (loading) return <Loader />;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-8 text-slate-200"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Platform Events</h1>
          <p className="text-slate-400 mt-1">Review all events created across the platform.</p>
        </div>
      </div>

      <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-lg overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-white">All Events</h2>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-500" />
            </div>
            <input
              type="text"
              placeholder="Search events..."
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
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Event ID</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Title</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Moderation</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Creator</th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">Photos</th>
              </tr>
            </thead>
            <tbody className="bg-slate-900/30 divide-y divide-slate-800">
              {filteredEvents.map((e) => {
                const photos = Array.isArray(e.images) ? e.images : [];
                const pendingCount = photos.filter((p: any) => p.status === 'pending').length;

                return (
                  <tr key={e.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400 font-mono">{e.id}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-white">{e.title || 'Untitled'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {e.moderationEnabled ? (
                        <span className="text-xs font-medium text-emerald-400">
                          Approval Queue
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">
                          Auto-Publish
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">{e.createdBy || e.photographerId || 'Unknown'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-300">
                      <span className="font-semibold text-white">{photos.length}</span>
                      {pendingCount > 0 && (
                        <span className="ml-2 text-xs text-amber-400 font-medium">
                          · {pendingCount} pending
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredEvents.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                    No events found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
