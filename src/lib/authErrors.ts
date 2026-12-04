import { FirebaseError } from 'firebase/app'

export function getAuthErrorMessage(error: unknown, action: 'sign in' | 'sign up'): string {
  if (!(error instanceof FirebaseError)) {
    if (error instanceof Error && error.message) return error.message
    return `Unable to ${action}. Please try again.`
  }

  if (error.code === 'permission-denied') {
    return 'Firebase denied access to account data. Check that the latest Firestore rules are deployed.'
  }
  if (error.code === 'unavailable' || error.code === 'deadline-exceeded') {
    return 'Firebase is temporarily unavailable. Check your connection and try again.'
  }
  if (error.code === 'failed-precondition') {
    return 'Workspace setup is incomplete. Verify the Firestore database and rules are configured.'
  }

  switch (error.code) {
    case 'auth/unauthorized-domain':
      return 'This site is not authorized for Firebase Authentication. Use localhost or add this domain to Firebase Authentication’s authorized domains.'
    case 'auth/network-request-failed':
      return 'Cannot reach Firebase Authentication. Check your connection and Firebase project configuration.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method is disabled. Enable it in Firebase Authentication settings.'
    case 'auth/api-key-not-valid':
      return 'Firebase Authentication is misconfigured. Verify the web API key and project settings.'
    case 'auth/email-already-in-use':
      return 'This email is already registered. Sign in instead.'
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters.'
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait and try again.'
    default:
      if (error.code.startsWith('auth/api-key-not-valid')) {
        return 'Firebase Authentication is misconfigured. Verify the web API key and project settings.'
      }
      return `Unable to ${action} (${error.code}). Check Firebase Authentication and workspace setup.`
  }
}
