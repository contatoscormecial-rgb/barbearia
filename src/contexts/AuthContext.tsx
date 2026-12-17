import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { UserProfile } from '../types/domain';

const BOOTSTRAP_ADMIN_EMAIL = 'contatoscormecial@gmail.com';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  loadingAuth: boolean;
  authError: string | null;
  isAdmin: boolean;
  isStaff: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setAuthError(null);
      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      setUser(firebaseUser);
      const email = (firebaseUser.email || '').toLowerCase().trim();

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const data = userSnap.data() as UserProfile;
          if (!data.active) {
            setAuthError('Sua conta de colaborador está desativada. Fale com o administrador.');
            setProfile(null);
          } else {
            setProfile(data);
          }
          setAuthReady(true);
          return;
        }

        // First login: check if bootstrap admin or invited barber
        if (email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified) {
          const batch = writeBatch(db);
          const now = serverTimestamp();
          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            email,
            displayName: (firebaseUser.displayName || 'Administrador').slice(0, 120),
            photoUrl: (firebaseUser.photoURL || '').slice(0, 500),
            role: 'admin',
            barberId: '',
            active: true,
            createdAt: now,
            updatedAt: now,
          };
          batch.set(doc(db, 'admins', firebaseUser.uid), {
            uid: firebaseUser.uid,
            email,
            createdAt: now,
          });
          batch.set(userRef, newProfile);
          await batch.commit();
          setProfile(newProfile);
          setAuthReady(true);
          return;
        }

        // Check staffInvites/{email}
        if (email && firebaseUser.emailVerified) {
          const inviteSnap = await getDoc(doc(db, 'staffInvites', email));
          if (inviteSnap.exists()) {
            const invite = inviteSnap.data() as { role: 'admin' | 'barber'; barberId?: string };
            const now = serverTimestamp();
            const newProfile: UserProfile = {
              uid: firebaseUser.uid,
              email,
              displayName: (firebaseUser.displayName || email.split('@')[0]).slice(0, 120),
              photoUrl: (firebaseUser.photoURL || '').slice(0, 500),
              role: invite.role || 'barber',
              barberId: invite.barberId || '',
              active: true,
              createdAt: now,
              updatedAt: now,
            };
            await setDoc(userRef, newProfile);
            setProfile(newProfile);
            setAuthReady(true);
            return;
          }
        }

        setProfile(null);
        setAuthError(
          `A conta "${email}" ainda não possui convite da barbearia. Solicite ao administrador que adicione seu e-mail no cadastro de barbeiros ou equipe.`,
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
        } catch (wrapped) {
          setAuthError(wrapped instanceof Error ? wrapped.message : 'Erro ao carregar perfil.');
        }
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setLoadingAuth(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar com Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setLoadingAuth(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setUser(null);
  };

  const isAdmin = Boolean(profile?.active && profile.role === 'admin');
  const isStaff = Boolean(profile?.active && (profile.role === 'admin' || profile.role === 'barber'));

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        loadingAuth,
        authError,
        isAdmin,
        isStaff,
        signInWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider');
  return ctx;
}
