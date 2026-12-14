import { db } from '../data/dexieDb';
import { isSupabaseConfigured, supabase } from '../data/supabaseClient';
import { hashPasswordLocal, verifyPasswordLocal } from '../lib/crypto';
import { syncEngine } from '../sync/syncEngine';

const SESSION_KEY = 'depotflow_session_owner';

export interface AuthSessionState {
  ownerId: string;
  email: string;
  mode: 'supabase' | 'local';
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
        };
      }
    } catch {
      // Offline fallback to cached local session if already logged in on this device
    }
  }

  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthSessionState;
    const authRec = await db.local_auth.get('owner');
    if (authRec && authRec.owner_id === parsed.ownerId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocalSessionCache(session: AuthSessionState): void {
  if (typeof localStorage !== 'undefined') {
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
      updated_at: new Date().toISOString(),
    });

    const session: AuthSessionState = {
      ownerId: data.user.id,
      email: cleanEmail,
      mode: 'supabase',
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
    updated_at: new Date().toISOString(),
  });
}
