import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { normalizeDomain } from '@/lib/domain'

export interface WorkspaceOnboarding {
  company: string
  domain: string
  sector: string
  size: string
  region: string
  audiences: string
  offerings: string
  differentiators: string
  competitors: string
  goals: string[]
}

const allowedGoals = [
  'Increase category awareness',
  'Accelerate competitive response',
  'Identify emerging demand',
  'Improve content resonance',
  'Enable executive planning',
  'Reduce research overhead',
]

export async function initializeWorkspace(name: string, company?: string): Promise<string> {
  const user = auth.currentUser
  if (!user) throw new Error('Sign in before creating a workspace.')

  const userRef = doc(db, 'users', user.uid)
  let workspaceId = ''

  await runTransaction(db, async (transaction) => {
    const userSnapshot = await transaction.get(userRef)
    if (userSnapshot.exists()) {
      const currentWorkspaceId = userSnapshot.get('workspaceId')
      if (typeof currentWorkspaceId !== 'string' || !currentWorkspaceId) {
        throw new Error('Your account has no valid workspace. Contact support.')
      }
      workspaceId = currentWorkspaceId
      return
    }

    const email = user.email?.trim().toLowerCase()
    const displayName = name.trim()
    const workspaceName = company?.trim() || `${displayName}'s workspace`
    if (!email || email.length > 254 || !displayName || displayName.length > 120 || workspaceName.length > 120) {
      throw new Error('A valid email, name, and workspace name are required.')
    }

    const workspaceRef = doc(collection(db, 'workspaces'))
    const memberRef = doc(db, 'workspaces', workspaceRef.id, 'members', user.uid)
    workspaceId = workspaceRef.id
    const timestamp = serverTimestamp()

    transaction.set(workspaceRef, {
      name: workspaceName,
      ownerUid: user.uid,
      createdAt: timestamp,
    })
    transaction.set(memberRef, {
      uid: user.uid,
      email,
      name: displayName,
      role: 'owner',
      joinedAt: timestamp,
    })
    transaction.set(userRef, {
      uid: user.uid,
      email,
      name: displayName,
      workspaceId,
      workspaceName,
      role: 'owner',
      onboardingComplete: false,
      createdAt: timestamp,
    })
  })

  return workspaceId
}

export async function completeWorkspaceOnboarding(data: WorkspaceOnboarding): Promise<void> {
  const user = auth.currentUser
  if (!user) throw new Error('Sign in before completing workspace setup.')

  const domain = normalizeDomain(data.domain)
  const profile: WorkspaceOnboarding = {
    company: data.company.trim(),
    domain,
    sector: data.sector.trim(),
    size: data.size.trim(),
    region: data.region.trim(),
    audiences: data.audiences.trim(),
    offerings: data.offerings.trim(),
    differentiators: data.differentiators.trim(),
    competitors: data.competitors.trim(),
    goals: data.goals,
  }
  if (!profile.company || profile.company.length > 120 || !profile.domain) {
    throw new Error('Enter a company name and a valid company domain.')
  }
  if (
    !profile.sector || profile.sector.length > 80 ||
    !profile.size || profile.size.length > 80 ||
    !profile.region || profile.region.length > 100 ||
    profile.audiences.length > 2000 ||
    profile.offerings.length > 2000 ||
    profile.differentiators.length > 2000 ||
    profile.competitors.length > 2000 ||
    profile.goals.length > allowedGoals.length ||
    profile.goals.some((goal) => !allowedGoals.includes(goal))
  ) {
    throw new Error('Review your workspace details and selected objectives.')
  }

  const userRef = doc(db, 'users', user.uid)
  await runTransaction(db, async (transaction) => {
    const userSnapshot = await transaction.get(userRef)
    const workspaceId = userSnapshot.get('workspaceId')
    if (!userSnapshot.exists() || typeof workspaceId !== 'string' || !workspaceId) {
      throw new Error('Workspace initialization has not completed.')
    }

    const workspaceRef = doc(db, 'workspaces', workspaceId)
    const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid)
    const memberSnapshot = await transaction.get(memberRef)
    const role = memberSnapshot.get('role')
    if (!memberSnapshot.exists() || (role !== 'owner' && role !== 'admin')) {
      throw new Error('Workspace membership could not be verified.')
    }
    await transaction.get(workspaceRef)

    transaction.update(workspaceRef, {
      name: profile.company,
      profile,
      setupComplete: true,
      updatedAt: serverTimestamp(),
    })
    transaction.update(userRef, {
      workspaceName: profile.company,
      onboardingComplete: true,
      onboardingCompletedAt: serverTimestamp(),
    })
  })
}
