import React, { useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
  isBootstrapAdminEmail
} from '../firebase';
import {
  Lock,
  Mail,
  KeyRound,
  User as UserIcon,
  LogOut,
  Clock,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  Settings
} from 'lucide-react';

const mapAuthError = (code) => {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký trước đó.';
    case 'auth/weak-password':
      return 'Mật khẩu phải có ít nhất 6 ký tự.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập Google.';
    case 'auth/too-many-requests':
      return 'Quá nhiều lần thử. Vui lòng đợi một lát rồi thử lại.';
    default:
      return 'Đăng nhập thất bại. Vui lòng thử lại.';
  }
};

export default function AuthGate({ children }) {
  const [authUser, setAuthUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [profileLoading, setProfileLoading] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  // Form state
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Listen to Firebase Auth state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthLoading(false);
      if (!user) {
        setProfile(null);
        setPendingCount(0);
      }
    });
    return () => unsub();
  }, []);

  // Ensure & subscribe to Firestore user profile in real time
  useEffect(() => {
    if (!isFirebaseConfigured || !db || !authUser) return;
    setProfileLoading(true);
    const userRef = doc(db, 'users', authUser.uid);
    const bootstrapAdmin = isBootstrapAdminEmail(authUser.email);

    let unsubSnapshot = null;

    const initAndSubscribe = async () => {
      try {
        const normalizedEmail = (authUser.email || '').trim().toLowerCase();
        let preApprovedData = null;
        if (normalizedEmail) {
          const preSnap = await getDoc(doc(db, 'allowed_emails', normalizedEmail)).catch(() => null);
          if (preSnap && preSnap.exists()) {
            preApprovedData = preSnap.data();
          }
        }

        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: authUser.uid,
            email: authUser.email || '',
            displayName: authUser.displayName || authUser.email?.split('@')[0] || 'Người dùng',
            photoURL: authUser.photoURL || '',
            role: bootstrapAdmin ? 'admin' : (preApprovedData?.role || 'user'),
            status: (bootstrapAdmin || preApprovedData) ? 'approved' : 'pending',
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp()
          });
        } else {
          const data = snap.data();
          const updates = { lastLoginAt: serverTimestamp() };
          if (bootstrapAdmin && (data.role !== 'admin' || data.status !== 'approved')) {
            updates.role = 'admin';
            updates.status = 'approved';
          } else if (preApprovedData && data.status === 'pending') {
            updates.status = 'approved';
            if (preApprovedData.role) updates.role = preApprovedData.role;
          }
          await updateDoc(userRef, updates).catch(() => {});
        }
      } catch (err) {
        console.error('Firestore profile sync error:', err);
      }

      unsubSnapshot = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            setProfile(docSnap.data());
          }
          setProfileLoading(false);
        },
        () => {
          setProfileLoading(false);
        }
      );
    };

    initAndSubscribe();

    return () => {
      if (unsubSnapshot) unsubSnapshot();
    };
  }, [authUser]);

  const isAdmin = Boolean(
    profile?.role === 'admin' || isBootstrapAdminEmail(authUser?.email)
  );
  const isApproved = Boolean(profile?.status === 'approved' || isBootstrapAdminEmail(authUser?.email));

  // Subscribe to pending users count for Admin badge
  useEffect(() => {
    if (!isFirebaseConfigured || !db || !isAdmin || !isApproved) {
      setPendingCount(0);
      return;
    }
    const q = query(collection(db, 'users'), where('status', '==', 'pending'));
    const unsub = onSnapshot(
      q,
      (snap) => setPendingCount(snap.size),
      () => setPendingCount(0)
    );
    return () => unsub();
  }, [isAdmin, isApproved]);

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err.code));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setSubmitting(true);
    try {
      if (isRegister) {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err.code));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    if (auth) {
      await signOut(auth);
    }
  };

  // 1. Firebase not configured yet -> show setup instructions
  if (!isFirebaseConfigured) {
    return (
      <div className="w-full h-[100dvh] bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Settings size={22} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Chưa cấu hình Firebase</h1>
              <p className="text-xs text-slate-400">Cần điền thông tin Firebase để bật đăng nhập & phân quyền</p>
            </div>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 space-y-2 leading-relaxed">
            <p>1. Tạo file <code className="text-sky-300 font-semibold">.env.local</code> ở thư mục gốc dự án (copy từ <code className="text-sky-300 font-semibold">.env.example</code>).</p>
            <p>2. Điền đầy đủ các biến <code className="text-amber-300">VITE_FIREBASE_*</code> lấy từ Firebase Console → Project Settings.</p>
            <p>3. Điền email Admin vào <code className="text-amber-300">VITE_ADMIN_EMAILS</code> (người này sẽ tự động được duyệt và có quyền cấp phép cho người khác).</p>
            <p>4. Bật <b>Authentication</b> (Google / Email-Password) và tạo <b>Firestore Database</b>, sau đó khởi động lại <code className="text-emerald-300">npm run dev</code>.</p>
          </div>
        </div>
      </div>
    );
  }

  // 2. Loading auth or profile
  if (authLoading || (authUser && profileLoading && !profile)) {
    return (
      <div className="w-full h-[100dvh] bg-slate-950 text-slate-200 flex flex-col items-center justify-center gap-3">
        <Loader2 size={32} className="animate-spin text-sky-400" />
        <p className="text-sm font-medium text-slate-400">Đang kiểm tra quyền truy cập...</p>
      </div>
    );
  }

  // 3. Not signed in -> Login / Register screen
  if (!authUser) {
    return (
      <div className="w-full min-h-[100dvh] bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl" />

        <div className="w-full max-w-md bg-slate-900/90 backdrop-blur-xl border border-slate-700/80 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5 relative z-10">
          <div className="text-center space-y-1.5">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500/25 to-purple-500/25 border border-sky-400/40 text-sky-300 mb-1">
              <Lock size={22} />
            </div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-sky-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
              GAME STUDIO
            </h1>
            <p className="text-xs text-slate-400">
              {isRegister
                ? 'Tạo tài khoản mới (cần Admin duyệt để sử dụng)'
                : 'Đăng nhập để tiếp tục sử dụng ứng dụng'}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-lg cursor-pointer transition-all"
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            Đăng nhập với Google
          </button>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <div className="flex-1 h-px bg-slate-800" />
            <span>hoặc bằng Email</span>
            <div className="flex-1 h-px bg-slate-800" />
          </div>

          <form onSubmit={handleEmailSubmit} autoComplete="off" className="space-y-3">
            {isRegister && (
              <div className="relative">
                <UserIcon size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  name="display_name_input"
                  autoComplete="off"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Tên hiển thị"
                  className="w-full bg-slate-950/80 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            )}

            <div className="relative">
              <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                name="auth_email_field"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                required
                className="w-full bg-slate-950/80 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="relative">
              <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                name="auth_password_field"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                required
                className="w-full bg-slate-950/80 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 hover:from-sky-400 hover:to-purple-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              {isRegister ? 'Đăng Ký Tài Khoản' : 'Đăng Nhập'}
            </button>
          </form>

          <div className="text-center text-xs text-slate-400">
            {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsRegister((v) => !v);
                setErrorMsg('');
              }}
              className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
            >
              {isRegister ? 'Đăng nhập ngay' : 'Đăng ký mới'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Signed in but not approved yet (pending or rejected)
  if (!isApproved) {
    const isRejected = profile?.status === 'rejected';
    return (
      <div className="w-full min-h-[100dvh] bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-2xl text-center space-y-4">
          <div
            className={`inline-flex items-center justify-center w-14 h-14 rounded-2xl border ${
              isRejected
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
            }`}
          >
            {isRejected ? <ShieldAlert size={28} /> : <Clock size={28} />}
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-white">
              {isRejected ? 'Quyền truy cập đã bị từ chối' : 'Đang chờ Admin cấp quyền'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isRejected
                ? 'Tài khoản của bạn hiện không có quyền truy cập vào ứng dụng. Vui lòng liên hệ Admin để được mở lại.'
                : 'Tài khoản của bạn đã đăng ký thành công và đang chờ Admin phê duyệt. Trang sẽ tự động mở ngay khi Admin bấm Duyệt.'}
            </p>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-left text-xs space-y-1">
            <div className="text-slate-400">
              Email: <span className="text-white font-semibold">{authUser.email}</span>
            </div>
            <div className="text-slate-400 flex items-center gap-1.5">
              Trạng thái:{' '}
              {isRejected ? (
                <span className="text-rose-400 font-semibold">Đã từ chối</span>
              ) : (
                <span className="text-amber-300 font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> Chờ duyệt
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut size={15} /> Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  // 5. Approved -> render App
  return children({
    user: authUser,
    profile,
    isAdmin,
    pendingCount,
    handleSignOut
  });
}
