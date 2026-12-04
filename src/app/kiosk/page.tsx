'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Avatar from '@/components/Avatar';
import { APP_NAME } from '@/config';
import { CheckCircle, Monitor, RefreshCw, AlertTriangle, WifiOff, UserPlus, Phone, Star, CalendarCheck, Lock, UserCheck, ShieldCheck } from 'lucide-react';
import { format } from 'date-fns';

interface Student {
  id: number;
  first_name: string;
  last_name: string;
  photo_url?: string;
  group_id?: number;
  group_name?: string;
  group_color?: string;
  grade?: string;
}

interface Group {
  id: number;
  name: string;
  color: string;
  type: string;
  parent_id?: number;
}

interface OfflineQueueItem {
  student_id: number;
  event_id: number;
  timestamp: number;
}

interface KioskEvent {
  id: number;
  name: string;
  ministry: string;
  type: string;
  date: string;
}

interface Leader {
  id: number;
  name: string;
  role: string;
  group_id?: number;
  group_name?: string;
  group_color?: string;
  is_approved_sub: number;
}

interface GuestResult {
  first_name: string;
  last_name: string;
  visit_count: number;
  converted: boolean;
  just_converted: boolean;
  is_first_visit: boolean;
}

const LEADER_ROLE_LABELS: Record<string, string> = {
  catechist: 'Catechist',
  core_team: 'Core Team',
  aide: 'Aide',
};

const OFFLINE_QUEUE_KEY = 'kiosk_offline_queue';
const GUEST_CHECKIN_THRESHOLD = 3; // convert after this many visits

type CheckInState = 'idle' | 'checking' | 'success' | 'already';

export default function KioskPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<number | null>(null);
  const [todaysEvents, setTodaysEvents] = useState<KioskEvent[]>([]);
  const [activeEvent, setActiveEvent] = useState<KioskEvent | null>(null);

  // Catechist / substitute check-in
  const [leaderOpen, setLeaderOpen] = useState(false);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [leaderIn, setLeaderIn] = useState<Set<number>>(new Set());
  const [subStep, setSubStep] = useState<'none' | 'pick-sub' | 'pick-class'>('none');
  const [pendingSub, setPendingSub] = useState<Leader | null>(null);
  const [leaderDone, setLeaderDone] = useState<{ name: string; isSub: boolean; cls?: string } | null>(null);
  const [leaderBusy, setLeaderBusy] = useState<number | null>(null);

  // Exit-to-dashboard (PIN protected so students can't wander out)
  const [exitOpen, setExitOpen] = useState(false);
  const [exitPin, setExitPin] = useState('');
  const [exitError, setExitError] = useState('');
  const [exitBusy, setExitBusy] = useState(false);
  const [checkedIn, setCheckedIn] = useState<Set<number>>(new Set());
  const [checkInState, setCheckInState] = useState<CheckInState>('idle');
  const [lastCheckedIn, setLastCheckedIn] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [today] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [search, setSearch] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [offlineCount, setOfflineCount] = useState(0);

  // Medical alert modal state

  // Guest check-in state
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestForm, setGuestForm] = useState({ first_name: '', last_name: '', phone: '' });
  const [guestChecking, setGuestChecking] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [guestResult, setGuestResult] = useState<GuestResult | null>(null);

  // Undo-present state — tapping a student who's already present asks first,
  // so a double tap can't quietly un-mark someone.
  const [undoStudent, setUndoStudent] = useState<Student | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState('');
  const [undoDone, setUndoDone] = useState<Student | null>(null);

  // Service point lookup state
  const [pointsModalOpen, setPointsModalOpen] = useState(false);
  const [pointsQuery, setPointsQuery] = useState('');
  const [pointsResults, setPointsResults] = useState<{
    first_name: string; last_name: string; grade: string; total: number;
    tier: { label: string; min: number } | null;
  }[] | null>(null);
  const [pointsBusy, setPointsBusy] = useState(false);

  const processingQueue = useRef(false);

  // ── Offline queue helpers ──────────────────────────────────────
  const getOfflineQueue = (): OfflineQueueItem[] => {
    try { return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]'); } catch { return []; }
  };

  const updateOfflineCount = useCallback(() => {
    setOfflineCount(getOfflineQueue().length);
  }, []);

  const processOfflineQueue = useCallback(async () => {
    if (processingQueue.current) return;
    const queue = getOfflineQueue();
    if (queue.length === 0) return;
    processingQueue.current = true;
    const failed: OfflineQueueItem[] = [];
    for (const item of queue) {
      try {
        const res = await fetch('/api/attendance/checkin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ student_id: item.student_id, event_id: item.event_id, kiosk_mode: true }),
        });
        if (!res.ok) failed.push(item);
        else setCheckedIn(prev => new Set([...prev, item.student_id]));
      } catch { failed.push(item); }
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(failed));
    processingQueue.current = false;
    updateOfflineCount();
  }, [updateOfflineCount]);

  const loadData = useCallback(() => {
    setLoading(true);
    // Both endpoints a paired tablet may read: the roster carries names and
    // photos only, never medical or household details.
    Promise.all([
      fetch('/api/kiosk/roster').then(r => r.json()),
      fetch('/api/kiosk/events').then(r => r.json()),
    ]).then(([roster, evs]) => {
      setStudents(Array.isArray(roster?.students) ? roster.students : []);
      setGroups(Array.isArray(roster?.groups) ? roster.groups : []);
      const list: KioskEvent[] = Array.isArray(evs) ? evs : [];
      setTodaysEvents(list);
      // Auto-select when there's exactly one event today; keep current if still valid
      setActiveEvent(prev => {
        if (prev && list.some(e => e.id === prev.id)) return prev;
        return list.length === 1 ? list[0] : null;
      });
    }).finally(() => setLoading(false));
  }, [today]);

  // Load who's already checked in whenever the active event changes
  useEffect(() => {
    if (!activeEvent) { setCheckedIn(new Set()); return; }
    fetch(`/api/attendance?event_id=${activeEvent.id}`).then(r => r.json()).then(att => {
      setCheckedIn(new Set<number>(
        Array.isArray(att)
          ? att.filter((a: { check_in_time?: string }) => a.check_in_time)
               .map((a: { student_id: number }) => a.student_id)
          : []
      ));
    }).catch(() => {});
  }, [activeEvent]);

  useEffect(() => {
    loadData();
    updateOfflineCount();
    const handleOnline = () => { setIsOnline(true); processOfflineQueue(); };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setIsOnline(navigator.onLine);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadData, updateOfflineCount, processOfflineQueue]);

  // Auto-dismiss regular success screen
  useEffect(() => {
    if (checkInState === 'success' || checkInState === 'already') {
      // Short on purpose — students queue up behind each other on a Sunday.
      const t = setTimeout(dismissSplash, 1200);
      return () => clearTimeout(t);
    }
  }, [checkInState]);

  // Auto-dismiss guest success screen
  useEffect(() => {
    if (guestResult) {
      const delay = guestResult.just_converted ? 6000 : 3500;
      const t = setTimeout(() => { setGuestResult(null); }, delay);
      return () => clearTimeout(t);
    }
  }, [guestResult]);

  // Auto-dismiss the "no longer present" screen
  useEffect(() => {
    if (undoDone) {
      const t = setTimeout(() => setUndoDone(null), 2500);
      return () => clearTimeout(t);
    }
  }, [undoDone]);

  /** Clear the confirmation and hand the kiosk to the next student. */
  function dismissSplash() {
    setCheckInState('idle');
    setLastCheckedIn(null);
    setSearch('');
  }

  // ── Regular student check-in ──────────────────────────────────
  async function performCheckIn(student: Student) {
    if (!activeEvent) return;
    setCheckInState('checking');
    setLastCheckedIn(student);
    try {
      const res = await fetch('/api/attendance/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: student.id, event_id: activeEvent.id, kiosk_mode: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setCheckedIn(prev => new Set([...prev, student.id]));
        setCheckInState(data.already_checked_in ? 'already' : 'success');
      } else {
        setCheckInState('idle');
      }
    } catch {
      const queue = getOfflineQueue();
      queue.push({ student_id: student.id, event_id: activeEvent.id, timestamp: Date.now() });
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
      setCheckedIn(prev => new Set([...prev, student.id]));
      setCheckInState('success');
      updateOfflineCount();
    }
  }

  async function handleStudentClick(student: Student) {
    if (checkInState !== 'idle') return;
    if (!activeEvent) return; // no event selected — nothing to check into

    // Already present → confirm before undoing
    if (checkedIn.has(student.id)) {
      setUndoError('');
      setUndoStudent(student);
      return;
    }

    await performCheckIn(student);
  }

  async function performUndoPresent() {
    if (!undoStudent || !activeEvent) return;
    const student = undoStudent;
    const markUndone = () => {
      setCheckedIn(prev => { const next = new Set(prev); next.delete(student.id); return next; });
      setUndoDone(student);
      setUndoStudent(null);
    };

    // Marked present while offline and not yet synced? Just drop it from the
    // queue — otherwise it would re-mark them present when the connection returns.
    const queue = getOfflineQueue();
    const remaining = queue.filter(q => !(q.student_id === student.id && q.event_id === activeEvent.id));
    if (remaining.length !== queue.length) {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
      updateOfflineCount();
      markUndone();
      return;
    }

    setUndoBusy(true);
    setUndoError('');
    try {
      const res = await fetch('/api/attendance/correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: student.id, event_id: activeEvent.id, action: 'remove', kiosk_mode: true,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setUndoError(data.error || 'Could not undo — please find a leader');
        return;
      }
      markUndone();
    } catch {
      setUndoError('No connection — please find a leader');
    } finally {
      setUndoBusy(false);
    }
  }

  // ── Catechist / substitute check-in ───────────────────────────
  const loadLeaders = useCallback(() => {
    fetch('/api/kiosk/leaders').then(r => r.json())
      .then(d => setLeaders(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  const loadLeaderAttendance = useCallback(() => {
    if (!activeEvent) { setLeaderIn(new Set()); return; }
    fetch(`/api/leaders/checkin?event_id=${activeEvent.id}`).then(r => r.json())
      .then(d => {
        const ids = Array.isArray(d.attendance)
          ? d.attendance
              .filter((a: { check_in_time?: string; check_out_time?: string }) => a.check_in_time && !a.check_out_time)
              .map((a: { leader_id: number }) => a.leader_id)
          : [];
        setLeaderIn(new Set<number>(ids));
      }).catch(() => {});
  }, [activeEvent]);

  useEffect(() => { loadLeaders(); }, [loadLeaders]);
  useEffect(() => { loadLeaderAttendance(); }, [loadLeaderAttendance]);

  // Auto-dismiss the leader success screen
  useEffect(() => {
    if (leaderDone) {
      const t = setTimeout(() => { setLeaderDone(null); setLeaderOpen(false); }, 2500);
      return () => clearTimeout(t);
    }
  }, [leaderDone]);

  async function checkInLeaderNow(leader: Leader, coveringGroupId?: number) {
    if (!activeEvent) return;
    const isSub = coveringGroupId !== undefined;
    setLeaderBusy(leader.id);
    try {
      const res = await fetch('/api/leaders/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leader_id: leader.id,
          event_id: activeEvent.id,
          kiosk_mode: true,
          is_sub: isSub,
          covering_group_id: coveringGroupId ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error || 'Could not check in'); return; }
      setLeaderIn(prev => new Set([...prev, leader.id]));
      const cls = coveringGroupId
        ? leaders.find(l => l.group_id === coveringGroupId)?.group_name
          || groups.find(g => g.id === coveringGroupId)?.name
        : undefined;
      setLeaderDone({ name: leader.name, isSub, cls });
      setSubStep('none');
      setPendingSub(null);
    } catch {
      alert('No connection — please find a leader');
    } finally {
      setLeaderBusy(null);
    }
  }

  async function submitExitPin() {
    if (exitPin.length < 4) return;
    setExitBusy(true);
    setExitError('');
    try {
      const res = await fetch('/api/kiosk/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: exitPin }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        window.location.href = '/dashboard';
        return;
      }
      setExitError(data.error || 'That PIN was not recognized');
      setExitPin('');
    } catch {
      setExitError('Could not check the PIN — no connection');
    } finally {
      setExitBusy(false);
    }
  }

  async function lookupPoints(e: React.FormEvent) {
    e.preventDefault();
    if (!pointsQuery.trim()) return;
    setPointsBusy(true);
    try {
      const res = await fetch(`/api/service/lookup?name=${encodeURIComponent(pointsQuery.trim())}`);
      const data = await res.json();
      setPointsResults(Array.isArray(data.results) ? data.results : []);
    } catch {
      setPointsResults([]);
    } finally {
      setPointsBusy(false);
    }
  }

  // ── Guest check-in ────────────────────────────────────────────
  async function submitGuestCheckIn(e: React.FormEvent) {
    e.preventDefault();
    setGuestError('');
    if (!guestForm.first_name.trim() || !guestForm.last_name.trim()) {
      setGuestError('Please enter both first and last name.'); return;
    }
    if (!guestForm.phone.trim()) {
      setGuestError('An emergency contact number is required.'); return;
    }
    setGuestChecking(true);
    try {
      const res = await fetch('/api/guests/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...guestForm, date: today }),
      });
      const data = await res.json();
      if (!res.ok) { setGuestError(data.error || 'Check-in failed.'); setGuestChecking(false); return; }
      setGuestModalOpen(false);
      setGuestForm({ first_name: '', last_name: '', phone: '' });
      setGuestResult({
        first_name: data.first_name,
        last_name: data.last_name,
        visit_count: data.visit_count,
        converted: data.converted,
        just_converted: data.just_converted,
        is_first_visit: data.is_first_visit,
      });
    } catch {
      setGuestError('Network error — please try again.');
    }
    setGuestChecking(false);
  }

  const visibleStudents = students.filter(s => {
    if (selectedGroup !== null && s.group_id !== selectedGroup) return false;
    if (search) {
      const name = `${s.first_name} ${s.last_name}`.toLowerCase();
      if (!name.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  const activeGroupIds = new Set(students.map(s => s.group_id));
  const visibleGroups = groups.filter(g => activeGroupIds.has(g.id));

  // Leaders grouped by the class they normally lead
  const classesWithCatechist = groups
    .filter(g => leaders.some(l => l.group_id === g.id))
    .map(g => {
      const mine = leaders.filter(l => l.group_id === g.id);
      return {
        groupId: g.id,
        groupName: g.name,
        leaders: mine,
        catechists: mine.filter(l => l.role === 'catechist').map(l => l.name),
      };
    });
  const approvedSubs = leaders.filter(l => l.is_approved_sub === 1);
  const unassignedLeaders = leaders.filter(l => !l.group_id);

  // ── Guest success screen ──────────────────────────────────────
  if (guestResult) {
    const isConversion = guestResult.just_converted;
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-8 text-center
        ${isConversion
          ? 'bg-gradient-to-br from-amber-600 to-orange-700'
          : 'bg-gradient-to-br from-teal-700 to-teal-900'}`}>

        <div className={`w-36 h-36 rounded-full flex items-center justify-center mx-auto mb-6 shadow-el4
          ${isConversion ? 'bg-amber-400' : 'bg-teal-500'}`}>
          {isConversion ? <Star size={68} className="text-white" /> : <UserPlus size={68} className="text-white" />}
        </div>

        <h1 className="text-5xl font-medium text-white mt-2">
          {guestResult.is_first_visit ? 'Welcome!' : isConversion ? "You're Family!" : 'Welcome Back!'}
        </h1>

        <p className="text-2xl text-white/80 mt-3 font-light">
          {guestResult.first_name} {guestResult.last_name}
        </p>

        {!isConversion && (
          <div className="mt-4 bg-white/15 rounded-2xl px-6 py-3">
            <p className="text-white font-medium text-lg">
              Guest Visit #{guestResult.visit_count}
            </p>
            {guestResult.visit_count < GUEST_CHECKIN_THRESHOLD && (
              <p className="text-white/60 text-sm mt-0.5">
                {GUEST_CHECKIN_THRESHOLD - guestResult.visit_count + 1} more visit{GUEST_CHECKIN_THRESHOLD - guestResult.visit_count + 1 !== 1 ? 's' : ''} until enrollment
              </p>
            )}
          </div>
        )}

        {isConversion && (
          <div className="mt-6 bg-white/15 rounded-3xl px-8 py-5 max-w-sm">
            <p className="text-white font-semibold text-xl mb-2">You&apos;ve been enrolled! 🎉</p>
            <p className="text-white/75 text-base leading-relaxed">
              We&apos;ve started your student profile. A staff member will reach out to complete your registration.
            </p>
          </div>
        )}

        <p className="text-white/40 mt-6 text-sm">Checked in successfully</p>
      </div>
    );
  }

  // ── Regular check-in success/already screen ───────────────────
  // Drawn over the kiosk rather than replacing it: the roster stays mounted,
  // so the next student can tap the moment this clears.
  const showSplash = checkInState === 'success' || checkInState === 'already';
  const splash = showSplash ? (() => {
    const success = checkInState === 'success';
    return (
      <div
        onClick={dismissSplash}
        className={`fixed inset-0 z-[60] flex flex-col items-center justify-center p-8 cursor-pointer
        ${success ? 'bg-gradient-to-br from-primary-700 to-primary-900' : 'bg-gradient-to-br from-amber-600 to-amber-800'}`}>
        <div className="text-center">
          <div className={`w-36 h-36 rounded-full flex items-center justify-center mx-auto mb-6 shadow-el4
            ${success ? 'bg-green-500' : 'bg-amber-500'}`}>
            <CheckCircle size={72} className="text-white" />
          </div>
          {lastCheckedIn && (
            <div className="mb-4">
              <Avatar
                name={`${lastCheckedIn.first_name} ${lastCheckedIn.last_name}`}
                photoUrl={lastCheckedIn.photo_url}
                size="xl"
                color={lastCheckedIn.group_color}
              />
            </div>
          )}
          <h1 className="text-5xl font-medium text-white mt-2">
            {success ? 'Welcome!' : 'Already Checked In!'}
          </h1>
          {lastCheckedIn && (
            <p className="text-2xl text-white/80 mt-3 font-light">
              {lastCheckedIn.first_name} {lastCheckedIn.last_name}
            </p>
          )}
          {lastCheckedIn?.group_name && (
            <p className="text-lg text-white/60 mt-1">{lastCheckedIn.group_name}</p>
          )}
          <p className="text-white/50 mt-6 text-base">
            {success ? 'You have been checked in successfully.' : 'You were already checked in for today.'}
          </p>
          {offlineCount > 0 && (
            <p className="text-white/40 mt-2 text-sm flex items-center justify-center gap-1">
              <WifiOff size={14} /> {offlineCount} check-in(s) queued offline
            </p>
          )}
          <p className="text-white/40 mt-8 text-sm">Tap anywhere for the next person</p>
        </div>
      </div>
    );
  })() : null;

  // ── Main kiosk screen ──────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {splash}

      {/* MD3 Top App Bar */}
      <header className="bg-primary-700 shadow-el3">
        <div className="h-1 bg-gold-400 w-full" />
        <div className="px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Monitor size={22} className="text-gold-400" />
            <div>
              <h1 className="text-white font-medium text-lg">{APP_NAME} — Kiosk</h1>
              <p className="text-primary-300 text-sm">
                {activeEvent ? activeEvent.name : format(new Date(), 'EEEE, MMMM d, yyyy')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {!isOnline && (
              <div className="flex items-center gap-1.5 bg-amber-500/20 text-amber-300 rounded-2xl px-3 py-1.5 text-xs">
                <WifiOff size={14} />
                Offline {offlineCount > 0 && `· ${offlineCount} queued`}
              </div>
            )}
            <div className="bg-white/10 rounded-2xl px-4 py-2 text-center">
              <p className="text-white font-medium text-xl leading-tight">{checkedIn.size}</p>
              <p className="text-primary-300 text-xs">Checked In</p>
            </div>
            <button
              onClick={loadData}
              className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-primary-200 hover:bg-white/20 transition-colors"
              title="Refresh"
            >
              <RefreshCw size={16} />
            </button>
            <button
              onClick={() => { setLeaderOpen(true); setSubStep('none'); setPendingSub(null); setLeaderDone(null); }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gold-400 text-primary-900 font-semibold text-sm hover:bg-gold-500 transition-colors"
            >
              <UserCheck size={16} /> Catechist Check-In
            </button>
            <button
              onClick={() => { setExitOpen(true); setExitPin(''); setExitError(''); }}
              className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-primary-200 hover:bg-white/20 transition-colors"
              title="Exit Kiosk Mode"
            >
              <Lock size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Active-event selector / no-event banner */}
      {todaysEvents.length === 0 ? (
        <div className="px-6 py-3 bg-amber-500/15 text-amber-200 text-sm flex items-center gap-2 border-b border-amber-500/20">
          <CalendarCheck size={16} />
          No event scheduled for today. Create one under <span className="font-semibold">Events</span> before checking students in.
        </div>
      ) : todaysEvents.length > 1 ? (
        <div className="px-6 py-3 bg-gray-900 flex gap-2 overflow-x-auto items-center border-b border-gray-800">
          <span className="text-xs text-gray-500 flex-shrink-0 mr-1">Taking attendance for:</span>
          {todaysEvents.map(ev => (
            <button key={ev.id} onClick={() => setActiveEvent(ev)}
              className={`px-4 py-2 min-h-[44px] rounded-full text-sm font-medium flex-shrink-0 transition-all border-2
                ${activeEvent?.id === ev.id
                  ? 'bg-primary-500 border-primary-500 text-white'
                  : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'}`}>
              {ev.name}
            </button>
          ))}
        </div>
      ) : null}

      {/* Group filter chips + search */}
      <div className="px-6 py-4 bg-gray-900 flex gap-2 overflow-x-auto items-center">
        <button
          onClick={() => setSelectedGroup(null)}
          className={`px-6 py-3 min-h-[48px] rounded-full text-base font-medium flex-shrink-0 transition-all border-2
            ${selectedGroup === null
              ? 'bg-primary-500 border-primary-500 text-white shadow-el2'
              : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'}`}
        >
          All Groups
        </button>
        {visibleGroups.map(g => (
          <button
            key={g.id}
            onClick={() => setSelectedGroup(g.id === selectedGroup ? null : g.id)}
            className="px-6 py-3 min-h-[48px] rounded-full text-base font-medium flex-shrink-0 transition-all border-2"
            style={selectedGroup === g.id
              ? { backgroundColor: g.color, borderColor: g.color, color: '#fff' }
              : { borderColor: '#374151', color: '#9ca3af' }}
          >
            {g.name}
          </button>
        ))}
        <div className="flex-1 min-w-[220px]">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Type your name…"
            className="w-full px-5 py-3 min-h-[48px] bg-gray-800 text-white placeholder-gray-500 rounded-full text-base outline-none border-2 border-gray-700 focus:border-primary-500 transition-colors"
          />
        </div>
      </div>

      {/* Student grid */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-14 h-14 rounded-full border-4 border-primary-900 border-t-primary-400 animate-spin" />
        </div>
      ) : (
        <div className="flex-1 p-6 overflow-y-auto">
          {visibleStudents.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-500 text-center px-6">
              <p className="text-xl font-medium">We couldn&apos;t find that name</p>
              <p className="text-base mt-2 text-gray-600">
                Try just the first name — or if you&apos;re visiting,
                tap <span className="text-teal-400 font-semibold">Guest Check-In</span> below
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
              {visibleStudents.map(s => {
                const isIn = checkedIn.has(s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => handleStudentClick(s)}
                    disabled={checkInState === 'checking'}
                    className={`relative flex flex-col items-center p-5 rounded-3xl transition-all active:scale-95 border-2
                      ${isIn
                        ? 'bg-green-950 border-green-600 shadow-el2'
                        : 'bg-gray-900 border-gray-800 hover:border-primary-500 hover:bg-gray-800'}`}
                    style={{ minHeight: '176px' }}
                  >
                    {isIn && (
                      <div className="absolute top-3 right-3 w-7 h-7 bg-green-500 rounded-full flex items-center justify-center shadow-el1">
                        <CheckCircle size={16} className="text-white" />
                      </div>
                    )}
                    <Avatar
                      name={`${s.first_name} ${s.last_name}`}
                      photoUrl={s.photo_url}
                      size="lg"
                      color={isIn ? '#16a34a' : (s.group_color || '#337da8')}
                    />
                    <p className={`mt-3 font-semibold text-center text-lg leading-tight ${isIn ? 'text-green-400' : 'text-white'}`}>
                      {s.first_name}
                    </p>
                    <p className={`text-sm text-center ${isIn ? 'text-green-500' : 'text-gray-400'}`}>
                      {s.last_name}
                    </p>
                    {s.group_name && (
                      <span
                        className="mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium text-white"
                        style={{ backgroundColor: (s.group_color || '#666') + 'cc' }}
                      >
                        {s.group_name.split(' ')[0]}
                      </span>
                    )}
                    {isIn && <p className="text-sm text-green-500 mt-1 font-medium">✓ Present</p>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Footer with Guest Check-In CTA */}
      <footer className="bg-gray-900 border-t border-gray-800 px-6 py-4 flex items-center justify-between gap-4">
        <p className="text-gray-500 text-sm hidden sm:block">
          Tap your name to check in or out &nbsp;·&nbsp; {visibleStudents.length} shown
        </p>
        <div className="flex gap-3 flex-wrap justify-end">
          <button
            onClick={() => { setPointsModalOpen(true); setPointsQuery(''); setPointsResults(null); }}
            className="flex items-center gap-2.5 px-6 py-3.5 min-h-[52px] rounded-full bg-amber-600 hover:bg-amber-500 active:scale-95 text-white text-base font-semibold transition-all shadow-el2 flex-shrink-0"
          >
            <Star size={19} />
            My Service Points
          </button>
          <button
            onClick={() => { setGuestModalOpen(true); setGuestError(''); setGuestForm({ first_name: '', last_name: '', phone: '' }); }}
            className="flex items-center gap-2.5 px-6 py-3.5 min-h-[52px] rounded-full bg-teal-600 hover:bg-teal-500 active:scale-95 text-white text-base font-semibold transition-all shadow-el2 flex-shrink-0"
          >
            <UserPlus size={20} />
            Guest Check-In
          </button>
        </div>
      </footer>


      {/* ── Guest Check-In Modal ────────────────────────────────── */}
      {guestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-white rounded-3xl shadow-el4 w-full max-w-sm">

            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-teal-100 flex items-center justify-center flex-shrink-0">
                  <UserPlus size={22} className="text-teal-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Guest Check-In</h2>
                  <p className="text-sm text-gray-500">Visiting today? Check in here</p>
                </div>
              </div>
            </div>

            <form onSubmit={submitGuestCheckIn} className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    First Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={guestForm.first_name}
                    onChange={e => setGuestForm(p => ({ ...p, first_name: e.target.value }))}
                    placeholder="First"
                    required
                    autoFocus
                    className="w-full px-4 py-3.5 min-h-[52px] rounded-2xl border-2 border-gray-200 text-gray-900 text-base focus:border-teal-500 focus:outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Last Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={guestForm.last_name}
                    onChange={e => setGuestForm(p => ({ ...p, last_name: e.target.value }))}
                    placeholder="Last"
                    required
                    className="w-full px-4 py-3.5 min-h-[52px] rounded-2xl border-2 border-gray-200 text-gray-900 text-base focus:border-teal-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Phone size={14} className="text-teal-600" />
                    Emergency Contact Number <span className="text-red-500">*</span>
                  </span>
                </label>
                <input
                  type="tel"
                  value={guestForm.phone}
                  onChange={e => setGuestForm(p => ({ ...p, phone: e.target.value }))}
                  placeholder="(555) 555-5555"
                  required
                  className="w-full px-4 py-3.5 min-h-[52px] rounded-2xl border-2 border-gray-200 text-gray-900 text-base focus:border-teal-500 focus:outline-none transition-colors"
                />
                <p className="text-xs text-gray-400 mt-1.5 ml-1">
                  Used only in case of emergency
                </p>
              </div>

              {guestError && (
                <div className="flex items-center gap-2 px-4 py-3 bg-red-50 text-red-700 rounded-2xl text-sm border border-red-200">
                  <AlertTriangle size={15} className="flex-shrink-0" />
                  {guestError}
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setGuestModalOpen(false)}
                  className="flex-1 px-4 py-4 min-h-[52px] border-2 border-gray-200 rounded-2xl text-base font-medium text-gray-700 hover:bg-gray-50 active:scale-95 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={guestChecking}
                  className="flex-1 px-4 py-4 min-h-[52px] bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white rounded-2xl text-base font-semibold transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  {guestChecking
                    ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    : <CheckCircle size={16} />}
                  {guestChecking ? 'Checking in…' : 'Check In as Guest'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Undo Present — confirm ─────────────────────────────── */}
      {undoStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="bg-white rounded-3xl shadow-el4 max-w-md w-full p-6">
            <div className="text-center mb-5">
              <h2 className="text-xl font-bold text-gray-900">
                {undoStudent.first_name} {undoStudent.last_name} is already present
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Tapped by mistake? You can take the present mark off.
              </p>
            </div>

            {undoError && (
              <div className="flex items-center gap-2 px-4 py-3 mb-4 bg-red-50 text-red-700 rounded-2xl text-sm border border-red-200">
                <AlertTriangle size={15} className="flex-shrink-0" />
                {undoError}
              </div>
            )}

            <div className="space-y-2">
              {/* The safe choice is the big, obvious one */}
              <button
                onClick={() => setUndoStudent(null)}
                disabled={undoBusy}
                className="w-full px-4 py-4 min-h-[56px] rounded-2xl bg-primary-600 hover:bg-primary-700 text-white text-lg font-semibold active:scale-95 transition-all"
              >
                Keep {undoStudent.first_name} present
              </button>
              <button
                onClick={performUndoPresent}
                disabled={undoBusy}
                className="w-full px-4 py-3.5 min-h-[52px] rounded-2xl border-2 border-red-200 text-red-700 hover:bg-red-50 text-base font-medium active:scale-95 transition-all disabled:opacity-50"
              >
                {undoBusy ? 'Undoing…' : 'Undo — not present'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Undo Present — done ────────────────────────────────── */}
      {undoDone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary-950/95">
          <div className="text-center px-6">
            <h2 className="text-3xl font-bold text-white">
              {undoDone.first_name} {undoDone.last_name}
            </h2>
            <p className="text-xl text-primary-200 mt-3">is no longer marked present</p>
          </div>
        </div>
      )}

      {/* ── Service Points Lookup Modal ─────────────────────────── */}
      {pointsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="bg-white rounded-3xl shadow-el4 max-w-md w-full p-6">
            <div className="text-center mb-5">
              <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-3">
                <Star size={26} className="text-amber-600" />
              </div>
              <h2 className="text-xl font-bold text-gray-900">My Service Points</h2>
              <p className="text-sm text-gray-500 mt-1">Type your name to see your total (grades 6–12)</p>
            </div>

            <form onSubmit={lookupPoints} className="flex gap-2">
              <input
                type="text"
                value={pointsQuery}
                onChange={e => setPointsQuery(e.target.value)}
                placeholder="Your name…"
                autoFocus
                className="flex-1 px-4 py-3 min-h-[52px] rounded-2xl border-2 border-gray-200 text-gray-900 text-base focus:border-amber-500 focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={pointsBusy || !pointsQuery.trim()}
                className="px-5 py-3 min-h-[52px] rounded-2xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-base font-semibold transition-all active:scale-95"
              >
                {pointsBusy ? '…' : 'Look Up'}
              </button>
            </form>

            {pointsResults !== null && (
              <div className="mt-4 space-y-3 max-h-72 overflow-y-auto">
                {pointsResults.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-3">
                    No match found — try just your first name, and make sure you&apos;re in grades 6–12
                  </p>
                ) : pointsResults.map((r, i) => {
                  const pct = Math.min((r.total / 125) * 100, 100);
                  return (
                    <div key={i} className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-gray-900">{r.first_name} {r.last_name}</p>
                        <p className="text-2xl font-bold text-amber-700">{r.total} <span className="text-sm font-normal">pts</span></p>
                      </div>
                      <div className="w-full bg-amber-200/60 rounded-full h-2.5 mt-2">
                        <div className="h-2.5 rounded-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-xs text-amber-800 mt-1.5 font-medium">
                        {r.tier
                          ? `🎉 ${r.tier.label} scholarship earned!`
                          : `${25 - r.total > 0 ? 25 - r.total : 0} pts to your first scholarship ($25 off an event)`}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              onClick={() => setPointsModalOpen(false)}
              className="w-full mt-5 px-4 py-3.5 min-h-[52px] border-2 border-gray-200 rounded-2xl text-base font-medium text-gray-600 hover:bg-gray-50 active:scale-95 transition-all"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ── Catechist / substitute check-in ── */}
      {leaderOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-6 z-50"
          onClick={() => { if (!leaderBusy) { setLeaderOpen(false); setSubStep('none'); setPendingSub(null); } }}>
          <div className="bg-white rounded-3xl p-7 w-full max-w-2xl max-h-[88vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}>

            {/* Success */}
            {leaderDone ? (
              <div className="text-center py-10">
                <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle size={40} className="text-green-600" />
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Thanks, {leaderDone.name.split(' ')[0]}!</h2>
                <p className="text-gray-500 mt-1">
                  {leaderDone.isSub
                    ? `Checked in as substitute${leaderDone.cls ? ` for ${leaderDone.cls}` : ''}`
                    : 'You are checked in'}
                </p>
              </div>
            ) : !activeEvent ? (
              <div className="text-center py-10">
                <CalendarCheck size={36} className="mx-auto mb-3 text-gray-300" />
                <p className="font-medium text-gray-700">No event selected</p>
                <p className="text-sm text-gray-500 mt-1">Pick today&apos;s session first.</p>
              </div>

            /* Step 2 — which class is the sub covering? */
            ) : subStep === 'pick-class' && pendingSub ? (
              <>
                <button onClick={() => setSubStep('pick-sub')} className="text-sm text-gray-400 hover:text-gray-700 mb-3">← Back</button>
                <h2 className="text-2xl font-bold text-gray-900">Which class are you covering?</h2>
                <p className="text-gray-500 mt-1 mb-5">{pendingSub.name} — substituting today</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {classesWithCatechist.map(c => (
                    <button key={c.groupId} disabled={leaderBusy !== null}
                      onClick={() => checkInLeaderNow(pendingSub, c.groupId)}
                      className="p-4 rounded-2xl border-2 border-gray-200 hover:border-primary-500 hover:bg-primary-50 active:scale-[0.98] transition-all text-left disabled:opacity-40">
                      <p className="font-semibold text-gray-900">{c.groupName}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {c.catechists.length ? `Covering for ${c.catechists.join(', ')}` : 'No catechist assigned'}
                      </p>
                    </button>
                  ))}
                </div>
              </>

            /* Step 1 — approved substitutes only */
            ) : subStep === 'pick-sub' ? (
              <>
                <button onClick={() => setSubStep('none')} className="text-sm text-gray-400 hover:text-gray-700 mb-3">← Back</button>
                <h2 className="text-2xl font-bold text-gray-900">Approved substitutes</h2>
                <p className="text-gray-500 mt-1 mb-5">Tap your name to continue</p>
                {approvedSubs.length === 0 ? (
                  <div className="text-center py-10">
                    <ShieldCheck size={32} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium text-gray-700">No approved substitutes yet</p>
                    <p className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">
                      An admin can mark cleared volunteers as approved subs under Admin → Catechists.
                    </p>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {approvedSubs.map(l => (
                      <button key={l.id} disabled={leaderBusy !== null}
                        onClick={() => { setPendingSub(l); setSubStep('pick-class'); }}
                        className="p-4 rounded-2xl border-2 border-gray-200 hover:border-primary-500 hover:bg-primary-50 active:scale-[0.98] transition-all text-left disabled:opacity-40">
                        <p className="font-semibold text-gray-900">{l.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {l.group_name ? `Usually ${l.group_name}` : 'Substitute'}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </>

            /* Landing — tap your own name */
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">Catechist Check-In</h2>
                    <p className="text-gray-500 mt-1">Tap your name — {activeEvent.name}</p>
                  </div>
                  <button onClick={() => setLeaderOpen(false)}
                    className="text-gray-400 hover:text-gray-700 text-sm font-medium">Close</button>
                </div>

                {leaders.length === 0 ? (
                  <div className="text-center py-10">
                    <UserCheck size={32} className="mx-auto mb-3 text-gray-300" />
                    <p className="font-medium text-gray-700">No catechists on file yet</p>
                    <p className="text-sm text-gray-500 mt-1">Add them under Admin → Catechists.</p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {classesWithCatechist.filter(c => c.leaders.length).map(c => (
                      <div key={c.groupId}>
                        <p className="text-xs font-bold uppercase tracking-wider text-primary-500 mb-2">{c.groupName}</p>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {c.leaders.map(l => {
                            const inNow = leaderIn.has(l.id);
                            return (
                              <button key={l.id} disabled={inNow || leaderBusy !== null}
                                onClick={() => checkInLeaderNow(l)}
                                className={`p-3.5 rounded-2xl border-2 text-left transition-all active:scale-[0.98]
                                  ${inNow
                                    ? 'border-green-300 bg-green-50 cursor-default'
                                    : 'border-gray-200 hover:border-primary-500 hover:bg-primary-50'} disabled:active:scale-100`}>
                                <div className="flex items-center gap-2">
                                  <p className={`font-semibold ${inNow ? 'text-green-800' : 'text-gray-900'}`}>{l.name}</p>
                                  {inNow && <CheckCircle size={15} className="text-green-600" />}
                                </div>
                                <p className="text-xs text-gray-500 mt-0.5">
                                  {inNow ? 'Checked in' : LEADER_ROLE_LABELS[l.role] || 'Catechist'}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {unassignedLeaders.length > 0 && (
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-primary-500 mb-2">Core Team &amp; helpers</p>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {unassignedLeaders.map(l => {
                            const inNow = leaderIn.has(l.id);
                            return (
                              <button key={l.id} disabled={inNow || leaderBusy !== null}
                                onClick={() => checkInLeaderNow(l)}
                                className={`p-3.5 rounded-2xl border-2 text-left transition-all active:scale-[0.98]
                                  ${inNow ? 'border-green-300 bg-green-50 cursor-default' : 'border-gray-200 hover:border-primary-500 hover:bg-primary-50'}`}>
                                <div className="flex items-center gap-2">
                                  <p className={`font-semibold ${inNow ? 'text-green-800' : 'text-gray-900'}`}>{l.name}</p>
                                  {inNow && <CheckCircle size={15} className="text-green-600" />}
                                </div>
                                <p className="text-xs text-gray-500 mt-0.5">
                                  {inNow ? 'Checked in' : LEADER_ROLE_LABELS[l.role] || 'Helper'}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <button onClick={() => setSubStep('pick-sub')}
                  className="w-full mt-6 py-4 rounded-2xl border-2 border-dashed border-gray-300 text-gray-600 font-medium hover:border-primary-400 hover:text-primary-700 transition-colors">
                  I&apos;m substituting today
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Exit Kiosk Mode (PIN) ── */}
      {exitOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-6 z-50"
          onClick={() => !exitBusy && setExitOpen(false)}>
          <div className="bg-white rounded-3xl p-8 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-full bg-primary-100 flex items-center justify-center mx-auto mb-3">
                <Lock size={24} className="text-primary-700" />
              </div>
              <h2 className="text-xl font-semibold text-gray-900">Exit Kiosk Mode</h2>
              <p className="text-sm text-gray-500 mt-1">Enter your leader PIN to return to the dashboard</p>
            </div>

            {/* PIN display */}
            <div className="flex justify-center gap-2.5 mb-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className={`w-3 h-3 rounded-full transition-colors ${
                  i < exitPin.length ? 'bg-primary-600' : i < 4 ? 'bg-gray-200' : 'bg-gray-100'}`} />
              ))}
            </div>

            {exitError && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 mb-4 text-center">
                {exitError}
              </p>
            )}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-3">
              {['1','2','3','4','5','6','7','8','9'].map(d => (
                <button key={d} disabled={exitBusy}
                  onClick={() => { setExitError(''); setExitPin(p => (p + d).slice(0, 8)); }}
                  className="h-16 rounded-2xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-2xl font-medium text-gray-800 transition-all disabled:opacity-40">
                  {d}
                </button>
              ))}
              <button disabled={exitBusy} onClick={() => { setExitPin(''); setExitError(''); }}
                className="h-16 rounded-2xl bg-gray-50 hover:bg-gray-200 active:scale-95 text-sm font-medium text-gray-500 transition-all disabled:opacity-40">
                Clear
              </button>
              <button disabled={exitBusy}
                onClick={() => { setExitError(''); setExitPin(p => (p + '0').slice(0, 8)); }}
                className="h-16 rounded-2xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-2xl font-medium text-gray-800 transition-all disabled:opacity-40">
                0
              </button>
              <button disabled={exitBusy} onClick={() => { setExitPin(p => p.slice(0, -1)); setExitError(''); }}
                className="h-16 rounded-2xl bg-gray-50 hover:bg-gray-200 active:scale-95 text-sm font-medium text-gray-500 transition-all disabled:opacity-40">
                ⌫
              </button>
            </div>

            <div className="flex gap-3 mt-5">
              <button onClick={() => setExitOpen(false)} disabled={exitBusy}
                className="flex-1 py-3.5 rounded-2xl border-2 border-gray-200 text-gray-600 font-medium hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button onClick={submitExitPin} disabled={exitBusy || exitPin.length < 4}
                className="flex-1 py-3.5 rounded-2xl bg-primary-600 text-white font-semibold hover:bg-primary-700 disabled:opacity-40 transition-colors">
                {exitBusy ? 'Checking…' : 'Unlock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
