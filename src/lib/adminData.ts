import { collection, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { LensDropUser } from '../contexts/AuthContext';

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: string;
  status: 'Active' | 'Banned';
  createdAt?: any;
  isLocalOnly?: boolean;
}

const LOCAL_USERS_KEY = 'lensdrop_admin_users';
const LOCAL_EVENTS_KEY = 'lensdrop_events';

function loadLocalEvents(): any[] {
  try {
    const raw = localStorage.getItem(LOCAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalUsers(currentUser: LensDropUser | any): AdminUserRecord[] {
  let stored: AdminUserRecord[] = [];
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) stored = parsed;
    }
  } catch {
    stored = [];
  }

  const byUid = new Map<string, AdminUserRecord>();
  stored.forEach((u) => {
    if (u?.uid) byUid.set(u.uid, u);
  });

  // Always include the currently logged-in admin so the directory is never empty
  if (currentUser?.uid && !byUid.has(currentUser.uid)) {
    byUid.set(currentUser.uid, {
      uid: currentUser.uid,
      email: currentUser.email || 'kusprince.raj@gmail.com',
      displayName: currentUser.displayName || 'Prince Raj',
      photoURL: currentUser.photoURL || '',
      role: 'admin',
      status: 'Active',
      isLocalOnly: true
    });
  }

  // Ensure any local event creator appears in the user directory
  const localEvents = loadLocalEvents();
  localEvents.forEach((evt) => {
    const creatorId = evt.createdBy || evt.photographerId;
    if (creatorId && !byUid.has(creatorId)) {
      byUid.set(creatorId, {
        uid: creatorId,
        email: `${creatorId}@lensdrop.local`,
        displayName: 'Host Studio',
        role: 'user',
        status: 'Active',
        isLocalOnly: true
      });
    }
  });

  const list = Array.from(byUid.values());
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
  return list;
}

export async function fetchAdminData(currentUser: any): Promise<{
  users: AdminUserRecord[];
  events: any[];
  usingLocalFallback: boolean;
}> {
  let usingLocalFallback = false;
  let usersData: AdminUserRecord[] = [];
  let eventsData: any[] = [];

  // 1. Fetch events (public read in Firestore + merge with localStorage events)
  const eventsById = new Map<string, any>();
  try {
    const eventsSnap = await getDocs(collection(db, 'events'));
    eventsSnap.docs.forEach((d) => {
      eventsById.set(d.id, { id: d.id, ...d.data() });
    });
  } catch (err) {
    console.warn('Firestore events fetch skipped, using local events:', err);
  }
  loadLocalEvents().forEach((localEvt) => {
    if (localEvt?.id && !eventsById.has(localEvt.id)) {
      eventsById.set(localEvt.id, localEvt);
    }
  });
  eventsData = Array.from(eventsById.values());

  // 2. Fetch users (requires active Firebase Auth session)
  if (auth.currentUser) {
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      usersData = usersSnap.docs.map((d) => {
        const data = d.data() as any;
        return {
          uid: d.id,
          email: data.email || '',
          displayName: data.displayName || 'Unknown User',
          photoURL: data.photoURL || '',
          role: data.role || 'user',
          status: data.status === 'Banned' ? 'Banned' : 'Active',
          createdAt: data.createdAt
        };
      });
    } catch (err) {
      console.warn('Firestore users fetch denied or offline, falling back to local cache:', err);
      usingLocalFallback = true;
      usersData = loadLocalUsers(currentUser);
    }
  } else {
    usingLocalFallback = true;
    usersData = loadLocalUsers(currentUser);
  }

  return { users: usersData, events: eventsData, usingLocalFallback };
}

export async function updateAdminUserStatus(
  uid: string,
  newStatus: 'Active' | 'Banned',
  usingLocalFallback: boolean
): Promise<void> {
  if (!usingLocalFallback && auth.currentUser) {
    await updateDoc(doc(db, 'users', uid), { status: newStatus });
  }
  // Keep local cache in sync
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const updated = parsed.map((u: any) => (u.uid === uid ? { ...u, status: newStatus } : u));
        localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(updated));
      }
    }
  } catch {
    // ignore
  }
}

export async function deleteAdminUser(
  uid: string,
  usingLocalFallback: boolean
): Promise<void> {
  if (!usingLocalFallback && auth.currentUser) {
    await deleteDoc(doc(db, 'users', uid));
  }
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const updated = parsed.filter((u: any) => u.uid !== uid);
        localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(updated));
      }
    }
  } catch {
    // ignore
  }
}
