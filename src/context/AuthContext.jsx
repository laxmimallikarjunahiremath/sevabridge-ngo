import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadProfileAndAuthorization = useCallback(async (userId) => {
    if (!supabase || !userId) {
      setProfile(null);
      setIsAdminVerified(false);
      return { profile: null, isAdmin: false };
    }

    const [profileRes, adminCheckRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, email, phone, role, created_at')
        .eq('id', userId)
        .maybeSingle(),
      supabase.rpc('is_admin'),
    ]);

    if (profileRes.error) {
      console.error('Error fetching user profile:', profileRes.error.message);
      setProfile(null);
      setIsAdminVerified(false);
      return { profile: null, isAdmin: false };
    }

    const loadedProfile = profileRes.data || null;
    const serverConfirmedAdmin =
      !adminCheckRes.error && adminCheckRes.data === true && loadedProfile?.role === 'admin';

    setProfile(loadedProfile);
    setIsAdminVerified(serverConfirmedAdmin);
    return { profile: loadedProfile, isAdmin: serverConfirmedAdmin };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    async function initAuth() {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (!isMounted) return;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);

      if (currentSession?.user) {
        await loadProfileAndAuthorization(currentSession.user.id);
      } else {
        setProfile(null);
        setIsAdminVerified(false);
      }

      if (isMounted) setLoading(false);
    }

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        await loadProfileAndAuthorization(nextSession.user.id);
      } else {
        setProfile(null);
        setIsAdminVerified(false);
      }
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileAndAuthorization]);

  const signIn = async ({ email, password }) => {
    if (!supabase) throw new Error('Supabase is not configured. Add keys to .env.local.');

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) throw error;

    const authState = data.user
      ? await loadProfileAndAuthorization(data.user.id)
      : { profile: null, isAdmin: false };

    return {
      user: data.user,
      session: data.session,
      profile: authState.profile,
      isAdmin: authState.isAdmin,
    };
  };

  const signUp = async ({ email, password, fullName, phone }) => {
    if (!supabase) throw new Error('Supabase is not configured. Add keys to .env.local.');

    // Public registration strictly creates standard 'user' accounts; never 'admin'
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: fullName.trim(),
          phone: phone.trim(),
          role: 'user',
        },
      },
    });

    if (error) throw error;

    // Supabase returns empty identities when email already exists and confirmation is enabled
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }

    if (data?.session && data?.user) {
      await loadProfileAndAuthorization(data.user.id);
    }

    return data;
  };

  const requestPasswordReset = async (email) => {
    if (!supabase) throw new Error('Supabase is not configured. Add keys to .env.local.');

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) throw error;
  };

  const updatePassword = async (newPassword) => {
    if (!supabase) throw new Error('Supabase is not configured. Add keys to .env.local.');

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setUser(null);
    setProfile(null);
    setIsAdminVerified(false);
  };

  const updateOwnProfile = async ({ fullName, phone }) => {
    if (!supabase || !user) throw new Error('You must be signed in.');

    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        phone: phone.trim(),
      })
      .eq('id', user.id)
      .select('id, full_name, email, phone, role, created_at')
      .single();

    if (error) throw error;
    setProfile(data);
    return data;
  };

  const value = {
    session,
    user,
    profile,
    loading,
    isAdmin: isAdminVerified,
    isSupabaseConfigured,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    updatePassword,
    updateOwnProfile,
    refreshProfile: () => loadProfileAndAuthorization(user?.id),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
