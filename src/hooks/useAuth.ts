import { useEffect, useState } from 'react'
import { 
  User, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence
} from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, googleProvider, db } from '@/lib/firebase'
import { initializeWorkspace } from '@/lib/account'

interface UserData {
  uid: string
  email: string
  name: string
  role: 'owner' | 'admin' | 'analyst' | 'viewer'
  title?: string
  avatarUrl?: string
  workspaceId: string
  workspaceName?: string
  onboardingComplete: boolean
  createdAt: unknown
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [userData, setUserData] = useState<UserData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser)
      if (!firebaseUser) {
        setUserData(null)
        setLoading(false)
      } else {
        setLoading(true)
      }
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    if (!user) return

    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      setUserData(snapshot.exists() ? snapshot.data() as UserData : null)
      setLoading(false)
    }, (error) => {
      console.error('Unable to load account data', error)
      setUserData(null)
      setLoading(false)
    })
  }, [user])

  const initializeUserWorkspace = async (name: string, company?: string) => {
    try {
      await initializeWorkspace(name, company)
    } catch (error) {
      try {
        await firebaseSignOut(auth)
      } catch (signOutError) {
        console.error('Unable to sign out after workspace initialization failed', signOutError)
      }
      throw error
    }
  }

  const signIn = async (email: string, password: string, rememberMe = false) => {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence)
    const result = await signInWithEmailAndPassword(auth, email, password)
    await initializeUserWorkspace(result.user.displayName || email.split('@')[0], '')
    return result.user
  }

  const signUp = async (email: string, password: string, name: string, company: string) => {
    const result = await createUserWithEmailAndPassword(auth, email, password)
    await initializeUserWorkspace(name, company)
    return result.user
  }

  const signInWithGoogle = async () => {
    const result = await signInWithPopup(auth, googleProvider)
    await initializeUserWorkspace(result.user.displayName || result.user.email?.split('@')[0] || 'User')
    return result.user
  }

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email)
  }

  const signOut = async () => {
    await firebaseSignOut(auth)
  }

  return {
    user,
    userData,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    resetPassword,
    signOut,
    isAuthenticated: !!user,
    hasCompletedOnboarding: userData?.onboardingComplete ?? false,
  }
}
