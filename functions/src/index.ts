import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions'

initializeApp()

const db = getFirestore()
const allowedGoals = new Set([
  'Increase category awareness',
  'Accelerate competitive response',
  'Identify emerging demand',
  'Improve content resonance',
  'Enable executive planning',
  'Reduce research overhead',
])

function readText(value: unknown, label: string, maxLength: number, required = false): string {
  if (typeof value !== 'string') {
    if (required) throw new HttpsError('invalid-argument', `${label} is required.`)
    return ''
  }

  const text = value.trim()
  if ((required && !text) || text.length > maxLength) {
    throw new HttpsError('invalid-argument', `${label} is invalid.`)
  }
  return text
}

function requireAuth(uid: string | undefined): string {
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in to continue.')
  return uid
}

export const initializeWorkspace = onCall(async (request) => {
  const uid = requireAuth(request.auth?.uid)
  const email = readText(request.auth?.token.email, 'Email', 254, true).toLowerCase()
  const name = readText(request.data?.name, 'Name', 120, true)
  const requestedCompany = readText(request.data?.company, 'Company', 120)
  const company = requestedCompany || `${name}'s workspace`
  const userRef = db.collection('users').doc(uid)

  try {
    return await db.runTransaction(async (transaction) => {
      const userSnapshot = await transaction.get(userRef)
      const currentWorkspaceId = userSnapshot.get('workspaceId')

      if (typeof currentWorkspaceId === 'string' && currentWorkspaceId) {
        const existingMemberRef = db
          .collection('workspaces')
          .doc(currentWorkspaceId)
          .collection('members')
          .doc(uid)
        const existingMember = await transaction.get(existingMemberRef)
        if (existingMember.exists) {
          return { workspaceId: currentWorkspaceId }
        }
      }

      const workspaceRef = db.collection('workspaces').doc()
      const memberRef = workspaceRef.collection('members').doc(uid)
      const timestamp = FieldValue.serverTimestamp()

      transaction.create(workspaceRef, {
        name: company,
        ownerUid: uid,
        createdAt: timestamp,
      })
      transaction.create(memberRef, {
        uid,
        email,
        name,
        role: 'owner',
        joinedAt: timestamp,
      })
      transaction.set(userRef, {
        uid,
        email,
        name,
        workspaceId: workspaceRef.id,
        workspaceName: company,
        role: 'owner',
        onboardingComplete: false,
        createdAt: userSnapshot.exists ? userSnapshot.get('createdAt') ?? timestamp : timestamp,
      }, { merge: true })

      return { workspaceId: workspaceRef.id }
    })
  } catch (error) {
    if (error instanceof HttpsError) throw error
    logger.error('Workspace initialization failed', { uid, error })
    throw new HttpsError('internal', 'Workspace setup failed. Please try signing in again.')
  }
})

export const completeWorkspaceOnboarding = onCall(async (request) => {
  const uid = requireAuth(request.auth?.uid)
  const data = request.data as Record<string, unknown> | undefined
  const profile = {
    company: readText(data?.company, 'Company name', 120, true),
    domain: readText(data?.domain, 'Company domain', 253, true).toLowerCase(),
    sector: readText(data?.sector, 'Sector', 80, true),
    size: readText(data?.size, 'Company size', 80, true),
    region: readText(data?.region, 'Operating region', 100, true),
    audiences: readText(data?.audiences, 'Target audiences', 2000),
    offerings: readText(data?.offerings, 'Products and services', 2000),
    differentiators: readText(data?.differentiators, 'Differentiators', 2000),
    competitors: readText(data?.competitors, 'Competitors', 2000),
    goals: Array.isArray(data?.goals) ? data.goals : [],
  }

  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(profile.domain)) {
    throw new HttpsError('invalid-argument', 'Enter a valid company domain.')
  }
  if (
    profile.goals.length > allowedGoals.size ||
    profile.goals.some((goal) => typeof goal !== 'string' || !allowedGoals.has(goal))
  ) {
    throw new HttpsError('invalid-argument', 'One or more selected goals are invalid.')
  }

  const userRef = db.collection('users').doc(uid)
  try {
    await db.runTransaction(async (transaction) => {
      const userSnapshot = await transaction.get(userRef)
      const workspaceId = userSnapshot.get('workspaceId')
      if (!userSnapshot.exists || typeof workspaceId !== 'string' || !workspaceId) {
        throw new HttpsError('failed-precondition', 'Workspace setup has not completed.')
      }

      const workspaceRef = db.collection('workspaces').doc(workspaceId)
      const memberRef = workspaceRef.collection('members').doc(uid)
      const memberSnapshot = await transaction.get(memberRef)
      if (!memberSnapshot.exists) {
        throw new HttpsError('permission-denied', 'Workspace membership could not be verified.')
      }
      const role = memberSnapshot.get('role')
      if (role !== 'owner' && role !== 'admin') {
        throw new HttpsError('permission-denied', 'Workspace administrators must complete setup.')
      }

      transaction.update(workspaceRef, {
        name: profile.company,
        profile,
        setupComplete: true,
        updatedAt: FieldValue.serverTimestamp(),
      })
      transaction.update(userRef, {
        name: readText(userSnapshot.get('name'), 'Name', 120) || profile.company,
        workspaceName: profile.company,
        onboardingComplete: true,
        onboardingCompletedAt: FieldValue.serverTimestamp(),
      })
    })
  } catch (error) {
    if (error instanceof HttpsError) throw error
    logger.error('Workspace onboarding could not be saved', { uid, error })
    throw new HttpsError('internal', 'Workspace setup could not be saved. Please try again.')
  }

  return { complete: true }
})
