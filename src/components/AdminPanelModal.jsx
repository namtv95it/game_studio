import React, { useState, useEffect } from 'react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  doc,
  setDoc,
  deleteDoc,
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
  XCircle,
  UserPlus,
  Trash2
} from 'lucide-react';

export default function AdminPanelModal({ isOpen, onClose, currentUserUid }) {
  const [users, setUsers] = useState([]);
  const [allowedEmails, setAllowedEmails] = useState([]);
  const [filterTab, setFilterTab] = useState('pending'); // 'pending' | 'approved' | 'rejected' | 'all'
  const [searchText, setSearchText] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('user');
  const [busyUid, setBusyUid] = useState(null);
  const [addingEmail, setAddingEmail] = useState(false);
  const [actionError, setActionError] = useState('');
  const [brokenAvatars, setBrokenAvatars] = useState({});

  useEffect(() => {
    if (!isOpen || !db) return;
    const qUsers = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const unsubUsers = onSnapshot(
      qUsers,
      (snap) => {
        setUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        setActionError(`Lỗi đọc danh sách người dùng: ${err.message}`);
      }
    );

    const qAllowed = query(collection(db, 'allowed_emails'), orderBy('createdAt', 'desc'));
    const unsubAllowed = onSnapshot(
      qAllowed,
      (snap) => {
        setAllowedEmails(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubUsers();
      unsubAllowed();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUpdateUser = async (uid, patch) => {
    setActionError('');
    setBusyUid(uid);
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...patch,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Update user permission error:', err);
      setActionError(
        'Không thể cập nhật quyền (kiểm tra lại Firestore Rules trong Firebase Console đã Publish bản mới nhất chưa).'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddAllowedEmail = async (e) => {
    e.preventDefault();
    setActionError('');
    const normalized = newEmail.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setActionError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    setAddingEmail(true);
    try {
      await setDoc(doc(db, 'allowed_emails', normalized), {
        email: normalized,
        role: newRole,
        addedBy: currentUserUid || '',
        createdAt: serverTimestamp()
      });

      // Nếu người dùng đó đã từng đăng nhập và đang trong danh sách users, duyệt luôn
      const existing = users.find((u) => (u.email || '').trim().toLowerCase() === normalized);
      if (existing) {
        await updateDoc(doc(db, 'users', existing.uid), {
          status: 'approved',
          role: newRole,
          updatedAt: serverTimestamp()
        });
      }
      setNewEmail('');
    } catch (err) {
      console.error('Add allowed email error:', err);
      setActionError(
        'Không thể thêm email cấp quyền (kiểm tra lại Firestore Rules trong Firebase Console đã Publish bản mới nhất chưa).'
      );
    } finally {
      setAddingEmail(false);
    }
  };

  const handleRemoveAllowedEmail = async (emailKey) => {
    setActionError('');
    try {
      await deleteDoc(doc(db, 'allowed_emails', emailKey));
    } catch (err) {
      setActionError(`Không thể xóa email: ${err.message}`);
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

  // Các email đã cấp trước nhưng người dùng chưa từng đăng nhập vào app
  const pendingFirstLoginEmails = allowedEmails.filter(
    (ae) => !users.some((u) => (u.email || '').trim().toLowerCase() === ae.id)
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Quản Lý Quyền Truy Cập</h2>
              <p className="text-[11px] text-slate-400">Duyệt tài khoản hoặc thêm email cấp quyền trước</p>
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

        {/* Form thêm email cấp quyền trước */}
        <form onSubmit={handleAddAllowedEmail} className="p-3 border-b border-slate-800 bg-slate-950/50 space-y-2">
          <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
            <UserPlus size={13} /> Thêm email cấp quyền trước (không cần đợi người dùng đăng nhập)
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Nhập email cần cấp quyền (VD: user@gmail.com)..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={addingEmail}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <UserPlus size={13} /> Cấp quyền ngay
            </button>
          </div>

          {pendingFirstLoginEmails.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {pendingFirstLoginEmails.map((ae) => (
                <span
                  key={ae.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-200"
                >
                  <span>{ae.email}</span>
                  {ae.role === 'admin' && <b className="text-purple-300">(Admin)</b>}
                  <button
                    type="button"
                    onClick={() => handleRemoveAllowedEmail(ae.id)}
                    className="text-rose-300 hover:text-rose-200 cursor-pointer"
                    title="Xóa khỏi danh sách cấp trước"
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </form>

        {actionError && (
          <div className="mx-3 mt-3 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium">
            {actionError}
          </div>
        )}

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
                    {u.photoURL && !brokenAvatars[u.id] ? (
                      <img
                        src={u.photoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenAvatars((prev) => ({ ...prev, [u.id]: true }))}
                        className="w-9 h-9 rounded-full object-cover border border-slate-600 shrink-0"
                      />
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
