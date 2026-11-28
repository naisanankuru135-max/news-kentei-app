import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  User,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  Firestore,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_FIREBASE_CONFIG, FirebaseConfig } from '../config/firebaseConfig';
import { ManualMockRecord, MockHistoryRecord, UserProgress } from '../types/app';

const CONFIG_STORAGE_KEY = 'quiz_firebase_config_v1';

export function getStoredFirebaseConfig(): FirebaseConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as FirebaseConfig;
  } catch {
    // fallback to default
  }
  return DEFAULT_FIREBASE_CONFIG;
}

export function getFirebaseServices(): {
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
} {
  const config = getStoredFirebaseConfig();
  if (!config.apiKey || !config.projectId) return { app: null, auth: null, db: null };
  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(config);
    return { app, auth: getAuth(app), db: getFirestore(app) };
  } catch (e) {
    console.error('Firebase init error:', e);
    return { app: null, auth: null, db: null };
  }
}

export async function loginWithGoogle(): Promise<User | null> {
  const { auth } = getFirebaseServices();
  if (!auth) throw new Error('Firebase 設定が取得できません。');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const res = await signInWithPopup(auth, provider);
    return res.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const { auth } = getFirebaseServices();
  if (!auth) throw new Error('Firebase 設定が取得できません。');
  const res = await signInWithEmailAndPassword(auth, email.trim(), password);
  return res.user;
}

export async function signUpWithEmail(email: string, password: string): Promise<User> {
  const { auth } = getFirebaseServices();
  if (!auth) throw new Error('Firebase 設定が取得できません。');
  const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return res.user;
}

export async function resetPasswordByEmail(email: string): Promise<void> {
  const { auth } = getFirebaseServices();
  if (!auth) throw new Error('Firebase 設定が取得できません。');
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutFromFirebase(): Promise<void> {
  const { auth } = getFirebaseServices();
  if (auth) await signOut(auth);
}

export function onAuthStatusChange(callback: (user: User | null) => void): () => void {
  const { auth } = getFirebaseServices();
  if (!auth) {
    callback(null);
    return () => {};
  }
  getRedirectResult(auth).catch(() => {});
  return onAuthStateChanged(auth, callback);
}

export function mergeUserProgress(
  local: UserProgress,
  cloud: UserProgress,
  validQuizIds?: string[]
): UserProgress {
  const mergedHistory = { ...(cloud.history || {}) };
  for (const [quizId, localRecord] of Object.entries(local.history || {})) {
    const cloudRecord = mergedHistory[quizId];
    if (!cloudRecord) {
      mergedHistory[quizId] = localRecord;
    } else {
      const isNewer =
        new Date(localRecord.answeredAt).getTime() >
        new Date(cloudRecord.answeredAt).getTime();
      const isFullyCorrect = localRecord.isFullyCorrect || cloudRecord.isFullyCorrect;
      mergedHistory[quizId] = {
        ...(isNewer ? localRecord : cloudRecord),
        isFullyCorrect,
      };
    }
  }

  const mergedBookmarks = Array.from(
    new Set([...(local.bookmarks || []), ...(cloud.bookmarks || [])])
  );

  const streakCurrent = Math.max(local.streak?.current || 0, cloud.streak?.current || 0);
  const lastActiveDate =
    (local.streak?.lastActiveDate || '') > (cloud.streak?.lastActiveDate || '')
      ? local.streak?.lastActiveDate
      : cloud.streak?.lastActiveDate;

  const activityMap = new Map<string, { count: number; correctCount: number }>();
  for (const item of [...(cloud.activityHistory || []), ...(local.activityHistory || [])]) {
    const prev = activityMap.get(item.date) || { count: 0, correctCount: 0 };
    activityMap.set(item.date, {
      count: Math.max(prev.count, item.count),
      correctCount: Math.max(prev.correctCount, item.correctCount),
    });
  }
  const mergedActivityHistory = Array.from(activityMap.entries())
    .map(([date, data]) => ({ date, ...data }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const localTime = new Date(
    local.sessionUpdatedAt || local.activeSession?.timestamp || 0
  ).getTime();
  const cloudTime = new Date(
    cloud.sessionUpdatedAt || cloud.activeSession?.timestamp || 0
  ).getTime();
  const mergedActiveSession =
    cloudTime > localTime
      ? cloud.activeSession
      : localTime > cloudTime
        ? local.activeSession
        : local.activeSession || cloud.activeSession || null;
  const mergedSessionUpdatedAt =
    cloudTime > localTime
      ? cloud.sessionUpdatedAt
      : local.sessionUpdatedAt || cloud.sessionUpdatedAt;

  const mergedSR = { ...(cloud.spacedRepetition || {}), ...(local.spacedRepetition || {}) };

  let finalHistory = mergedHistory;
  let finalBookmarks = mergedBookmarks;
  let finalSR = mergedSR;
  if (validQuizIds && validQuizIds.length > 0) {
    const validSet = new Set(validQuizIds);
    finalHistory = Object.fromEntries(
      Object.entries(mergedHistory).filter(([id]) => validSet.has(id))
    );
    finalBookmarks = mergedBookmarks.filter((id) => validSet.has(id));
    finalSR = Object.fromEntries(
      Object.entries(mergedSR).filter(([id]) => validSet.has(id))
    );
  }

  const mergedDailyLogs: UserProgress['dailyLogs'] = {};
  const allLogDates = new Set([
    ...Object.keys(local.dailyLogs || {}),
    ...Object.keys(cloud.dailyLogs || {}),
  ]);
  for (const date of allLogDates) {
    const byKey = new Map<string, UserProgress['dailyLogs'][string][number]>();
    for (const item of [
      ...((local.dailyLogs || {})[date] || []),
      ...((cloud.dailyLogs || {})[date] || []),
    ]) {
      const key = `${item.quizId}_${item.answeredAt}`;
      const prev = byKey.get(key);
      if (!prev) byKey.set(key, item);
      else if (!prev.mode && item.mode) byKey.set(key, { ...prev, mode: item.mode });
    }
    mergedDailyLogs[date] = Array.from(byKey.values());
  }

  const mockMap = new Map<string, MockHistoryRecord>();
  for (const item of [...(local.mockHistory || []), ...(cloud.mockHistory || [])]) {
    mockMap.set(item.id, item);
  }
  const mergedMockHistory = Array.from(mockMap.values())
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    .slice(0, 50);

  const manualMockMap = new Map<string, ManualMockRecord>();
  for (const item of [...(cloud.manualMocks || []), ...(local.manualMocks || [])]) {
    const prev = manualMockMap.get(item.id);
    if (!prev || (item.updatedAt || '') > (prev.updatedAt || '')) {
      manualMockMap.set(item.id, item);
    }
  }
  const mergedManualMocks = Array.from(manualMockMap.values()).sort((a, b) =>
    b.takenDate.localeCompare(a.takenDate)
  );

  return {
    history: finalHistory,
    bookmarks: finalBookmarks,
    streak: {
      current: streakCurrent,
      lastActiveDate: lastActiveDate || '',
    },
    dailyGoal: local.dailyGoal || cloud.dailyGoal || 30,
    activityHistory: mergedActivityHistory,
    activeSession: mergedActiveSession,
    sessionUpdatedAt: mergedSessionUpdatedAt,
    spacedRepetition: finalSR,
    dailyLogs: mergedDailyLogs,
    mockHistory: mergedMockHistory,
    manualMocks: mergedManualMocks,
    examTarget: local.examTarget || cloud.examTarget,
    shuffleOptions: local.shuffleOptions ?? cloud.shuffleOptions ?? true,
    readNewsIds: Array.from(new Set([...(local.readNewsIds || []), ...(cloud.readNewsIds || [])])),
    bookmarkedNewsIds: Array.from(
      new Set([...(local.bookmarkedNewsIds || []), ...(cloud.bookmarkedNewsIds || [])])
    ),
  };
}

export async function fetchProgressFromCloud(userId: string): Promise<UserProgress | null> {
  const { db } = getFirebaseServices();
  if (!db) return null;
  const snapshot = await getDoc(doc(db, 'quiz_users', userId));
  if (!snapshot.exists()) return null;
  return (snapshot.data()?.progress as UserProgress) || null;
}

export async function saveProgressToCloud(userId: string, progress: UserProgress): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) return;
  const sanitized = JSON.parse(JSON.stringify(progress));
  await setDoc(doc(db, 'quiz_users', userId), {
    progress: sanitized,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeToCloudProgress(
  userId: string,
  onUpdate: (cloudProgress: UserProgress) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  if (!db) return () => {};
  return onSnapshot(
    doc(db, 'quiz_users', userId),
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data?.progress) onUpdate(data.progress as UserProgress);
      }
    },
    (err) => console.warn('Realtime progress sync error:', err)
  );
}
