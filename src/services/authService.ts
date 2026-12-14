import { db } from '../data/dexieDb';
import { isSupabaseConfigured, supabase } from '../data/supabaseClient';
import { generateUUID, hashPasswordLocal, verifyPasswordLocal } from '../lib/crypto';
import { syncEngine } from '../sync/syncEngine';

const SESSION_KEY = 'depotflow_session_owner';
export const MANUAL_LOCK_KEY = 'depotflow_manual_lock';

export interface AuthSessionState {
  ownerId: string;
  email: string;
  mode: 'supabase' | 'local';
  lockEnabled?: boolean;
}

export function clearLocalAuthFlags(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(MANUAL_LOCK_KEY);
}

export async function hasOwnerAccount(): Promise<boolean> {
  const localAuthCount = await db.local_auth.count();
  const profileCount = await db.profiles.count();
  return localAuthCount > 0 || profileCount > 0;
}

export async function getActiveSession(): Promise<AuthSessionState | null> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        return {
          ownerId: data.session.user.id,
          email: data.session.user.email || '',
          mode: 'supabase',
          lockEnabled: true,
        };
      }
    } catch {
      // Offline fallback to cached local session if already logged in on this device
    }
  }

  const isManuallyLocked = typeof localStorage !== 'undefined' && localStorage.getItem(MANUAL_LOCK_KEY) === '1';

  if (typeof localStorage !== 'undefined' && !isManuallyLocked) {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as AuthSessionState;
        const authRec = await db.local_auth.get('owner');
        if (authRec && authRec.owner_id === parsed.ownerId) {
          return {
            ...parsed,
            lockEnabled: authRec.lock_enabled !== false,
          };
        }
      } catch {
        // Ignore malformed cache and attempt IndexedDB auto-resume in local mode
      }
    }
  }

  // Anti-reset auto-resume for pure local mode whenever IndexedDB already holds depot data
  if (!isSupabaseConfigured && !isManuallyLocked) {
    const authRec = await db.local_auth.get('owner');
    if (authRec) {
      const resumed: AuthSessionState = {
        ownerId: authRec.owner_id,
        email: authRec.email,
        mode: 'local',
        lockEnabled: authRec.lock_enabled !== false,
      };
      saveLocalSessionCache(resumed);
      return resumed;
    }

    const existingProfile = await db.profiles.toCollection().first();
    if (existingProfile) {
      const { hash, salt } = await hashPasswordLocal(generateUUID());
      await db.local_auth.put({
        id: 'owner',
        owner_id: existingProfile.owner_id,
        email: 'lokal@depotflow.app',
        password_hash: hash,
        password_salt: salt,
        mode: 'local',
        lock_enabled: false,
        updated_at: new Date().toISOString(),
      });
      const resumed: AuthSessionState = {
        ownerId: existingProfile.owner_id,
        email: 'lokal@depotflow.app',
        mode: 'local',
        lockEnabled: false,
      };
      saveLocalSessionCache(resumed);
      return resumed;
    }
  }

  return null;
}

export function saveLocalSessionCache(session: AuthSessionState): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(MANUAL_LOCK_KEY);
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

export async function loginOwner(email: string, password: string): Promise<AuthSessionState> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Email dan kata sandi wajib diisi.');
  }

  if (isSupabaseConfigured && supabase && syncEngine.getIsOnline()) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Email atau kata sandi salah.');
    }

    const { hash, salt } = await hashPasswordLocal(password);
    await db.local_auth.put({
      id: 'owner',
      owner_id: data.user.id,
      email: cleanEmail,
      password_hash: hash,
      password_salt: salt,
      mode: 'supabase',
      lock_enabled: true,
      updated_at: new Date().toISOString(),
    });

    const session: AuthSessionState = {
      ownerId: data.user.id,
      email: cleanEmail,
      mode: 'supabase',
      lockEnabled: true,
    };
    saveLocalSessionCache(session);
    await syncEngine.pullFromServer(data.user.id);
    await syncEngine.flushQueue();
    return session;
  }

  // Offline / Local mode authentication using PBKDF2 local credentials
  const localAuth = await db.local_auth.get('owner');
  if (!localAuth) {
    throw new Error('Akun pemilik belum diatur di perangkat ini. Silakan lakukan Setup Awal.');
  }
  if (localAuth.email.toLowerCase() !== cleanEmail) {
    throw new Error('Email tidak cocok dengan akun pemilik yang terdaftar.');
  }
  const ok = await verifyPasswordLocal(password, localAuth.password_hash, localAuth.password_salt);
  if (!ok) {
    throw new Error('Kata sandi tidak valid.');
  }

  const session: AuthSessionState = {
    ownerId: localAuth.owner_id,
    email: localAuth.email,
    mode: isSupabaseConfigured ? 'supabase' : 'local',
    lockEnabled: localAuth.lock_enabled !== false,
  };
  saveLocalSessionCache(session);
  return session;
}

export async function logoutOwner(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore offline signout error
    }
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(SESSION_KEY);
    localStorage.setItem(MANUAL_LOCK_KEY, '1');
  }
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Reset password via email memerlukan koneksi Supabase. Pada Mode Lokal, ubah password dari Pengaturan -> Akun setelah login.',
    );
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function updateOwnerPassword(currentPassword: string, newPassword: string): Promise<void> {
  if (newPassword.length < 8) {
    throw new Error('Kata sandi baru minimal 8 karakter.');
  }
  const localAuth = await db.local_auth.get('owner');
  if (!localAuth) {
    throw new Error('Data autentikasi tidak ditemukan.');
  }
  const valid = await verifyPasswordLocal(currentPassword, localAuth.password_hash, localAuth.password_salt);
  if (!valid) {
    throw new Error('Kata sandi saat ini salah.');
  }

  if (isSupabaseConfigured && supabase && syncEngine.getIsOnline()) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }

  const { hash, salt } = await hashPasswordLocal(newPassword);
  await db.local_auth.update('owner', {
    password_hash: hash,
    password_salt: salt,
    lock_enabled: true,
    updated_at: new Date().toISOString(),
  });
}

export async function enableLocalPasswordLock(email: string, newPassword: string): Promise<AuthSessionState> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Masukkan alamat email yang valid untuk kunci aplikasi.');
  }
  if (newPassword.length < 8) {
    throw new Error('Kata sandi minimal 8 karakter.');
  }
  const localAuth = await db.local_auth.get('owner');
  if (!localAuth) {
    throw new Error('Data autentikasi lokal tidak ditemukan.');
  }

  const { hash, salt } = await hashPasswordLocal(newPassword);
  await db.local_auth.update('owner', {
    email: cleanEmail,
    password_hash: hash,
    password_salt: salt,
    lock_enabled: true,
    updated_at: new Date().toISOString(),
  });

  const session: AuthSessionState = {
    ownerId: localAuth.owner_id,
    email: cleanEmail,
    mode: 'local',
    lockEnabled: true,
  };
  saveLocalSessionCache(session);
  return session;
}

export async function disableLocalPasswordLock(currentPassword?: string): Promise<AuthSessionState> {
  if (isSupabaseConfigured) {
    throw new Error('Mode cloud Supabase mewajibkan autentikasi akun.');
  }
  const localAuth = await db.local_auth.get('owner');
  if (!localAuth) {
    throw new Error('Data autentikasi lokal tidak ditemukan.');
  }
  if (localAuth.lock_enabled !== false) {
    if (!currentPassword) {
      throw new Error('Masukkan kata sandi saat ini untuk menonaktifkan kunci.');
    }
    const valid = await verifyPasswordLocal(currentPassword, localAuth.password_hash, localAuth.password_salt);
    if (!valid) {
      throw new Error('Kata sandi saat ini salah.');
    }
  }

  await db.local_auth.update('owner', {
    lock_enabled: false,
    updated_at: new Date().toISOString(),
  });

  const session: AuthSessionState = {
    ownerId: localAuth.owner_id,
    email: localAuth.email,
    mode: 'local',
    lockEnabled: false,
  };
  saveLocalSessionCache(session);
  return session;
}
