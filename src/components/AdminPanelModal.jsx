import React, { useState, useEffect } from 'react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  doc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  X,
  ShieldCheck,
  Check,
  Ban,
  Search,
  UserCog,
  Clock,
  CheckCircle2,
  XCircle
} from 'lucide-react';

export default function AdminPanelModal({ isOpen, onClose, currentUserUid }) {
  const [users, setUsers] = useState([]);
  const [filterTab, setFilterTab] = useState('pending'); // 'pending' | 'approved' | 'rejected' | 'all'
  const [searchText, setSearchText] = useState('');
  const [busyUid, setBusyUid] = useState(null);

  useEffect(() => {
    if (!isOpen || !db) return;
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUpdateUser = async (uid, patch) => {
    setBusyUid(uid);
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...patch,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Update user permission error:', err);
    } finally {
      setBusyUid(null);
    }
  };

  const counts = {
    pending: users.filter((u) => u.status === 'pending').length,
    approved: users.filter((u) => u.status === 'approved').length,
    rejected: users.filter((u) => u.status === 'rejected').length,
    all: users.length
  };

  const filtered = users.filter((u) => {
    if (filterTab !== 'all' && u.status !== filterTab) return false;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      return (
        u.email?.toLowerCase().includes(q) ||
        u.displayName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Quản Lý Quyền Truy Cập</h2>
              <p className="text-[11px] text-slate-400">Duyệt hoặc thu hồi quyền người dùng theo thời gian thực</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-3 border-b border-slate-800 flex flex-col sm:flex-row gap-2">
          <div className="flex gap-1.5 flex-wrap">
            {[
              { id: 'pending', label: `Chờ duyệt (${counts.pending})` },
              { id: 'approved', label: `Đã duyệt (${counts.approved})` },
              { id: 'rejected', label: `Từ chối (${counts.rejected})` },
              { id: 'all', label: `Tất cả (${counts.all})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
                  filterTab === tab.id
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[160px]">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm email hoặc tên..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Không có người dùng nào trong mục này.
            </div>
          ) : (
            filtered.map((u) => {
              const isSelf = u.uid === currentUserUid;
              const isBusy = busyUid === u.uid;
              return (
                <div
                  key={u.id}
                  className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {u.photoURL ? (
                      <img src={u.photoURL} alt="" className="w-9 h-9 rounded-full object-cover border border-slate-600 shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-200 shrink-0">
                        {(u.displayName || u.email || '?')[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-white truncate">
                          {u.displayName || 'Người dùng'}
                        </span>
                        {u.role === 'admin' && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/40 text-purple-200 text-[10px] font-bold">
                            ADMIN
                          </span>
                        )}
                        {u.status === 'pending' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                            <Clock size={10} /> Chờ duyệt
                          </span>
                        )}
                        {u.status === 'approved' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                            <CheckCircle2 size={10} /> Đã duyệt
                          </span>
                        )}
                        {u.status === 'rejected' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
                            <XCircle size={10} /> Từ chối
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {u.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateUser(u.uid, { status: 'approved' })}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={13} /> Duyệt
                      </button>
                    )}

                    {!isSelf && u.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateUser(u.uid, { status: 'rejected' })}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Ban size={13} /> {u.status === 'approved' ? 'Thu hồi' : 'Từ chối'}
                      </button>
                    )}

                    {!isSelf && u.status === 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdateUser(u.uid, {
                            role: u.role === 'admin' ? 'user' : 'admin'
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        title={u.role === 'admin' ? 'Hạ xuống User' : 'Nâng lên Admin'}
                      >
                        <UserCog size={13} /> {u.role === 'admin' ? 'Hạ User' : 'Cấp Admin'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
