import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Calendar,
  CalendarPlus,
  CalendarSearch,
  CalendarX2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RefreshCw,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  cancelAppointment,
  listAppointments,
  scheduleAppointment,
} from './api/appointments';
import EndpointDock from './components/EndpointDock';
import VoiceWave from './components/VoiceWave';

const QUICK_REASONS = [
  'General Checkup',
  'Cardiology Consultation',
  'Lab Follow-up',
  'Pediatric Visit',
  'Dental Screening',
  'Urgent Care Triage',
];

const CLINIC_HOURS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
];

function formatDateInput(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDateString(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + deltaDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addMinutesToDateTime(dateStr, timeStr, minutesToAdd = 2) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return { nextDate: dateStr, nextTime: timeStr };
  }
  const dt = new Date(y, m - 1, d, hh, mm + minutesToAdd);
  const nextDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
  const nextTime = `${String(dt.getHours()).padStart(2, '0')}:${String(
    dt.getMinutes()
  ).padStart(2, '0')}`;
  return { nextDate, nextTime };
}

function formatDisplayTime(isoString) {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatSlot24To12(hhmm) {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

function extractHHMM(isoString) {
  if (!isoString) return '';
  const match = isoString.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${String(parsed.getHours()).padStart(2, '0')}:${String(
    parsed.getMinutes()
  ).padStart(2, '0')}`;
}

function formatDisplayDateTime(isoString) {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const [baseUrl, setBaseUrl] = useState(
    import.meta.env.VITE_API_BASE_URL || '/api'
  );
  const [showSettings, setShowSettings] = useState(false);

  const [activeTab, setActiveTab] = useState('schedule');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [lastApiMeta, setLastApiMeta] = useState(null);

  // Backend health status
  const [backendStatus, setBackendStatus] = useState('checking'); // checking | online | offline

  // Schedule form state
  const [patientName, setPatientName] = useState('');
  const [reason, setReason] = useState('General Checkup');
  const [scheduleDate, setScheduleDate] = useState(() => formatDateInput(1));
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [scheduling, setScheduling] = useState(false);
  const [bookedReceipt, setBookedReceipt] = useState(null);

  // Doctor availability (GET /list_appointments) state
  const [listDate, setListDate] = useState(() => formatDateInput(1));
  const [appointments, setAppointments] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  // Cancel form state
  const [cancelName, setCancelName] = useState('');
  const [cancelDate, setCancelDate] = useState(() => formatDateInput(1));
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Centered modal popup notification (stays until closed/cut by user)
  const [popup, setPopup] = useState(null);

  const showPopup = useCallback((type, title, message, details = null) => {
    setPopup({ id: Date.now(), type, title, message, details });
  }, []);

  const closePopup = useCallback(() => {
    setPopup(null);
  }, []);

  useEffect(() => {
    if (!popup) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closePopup();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [popup, closePopup]);

  const fetchAppointments = useCallback(
    async (targetDate, { silent = false } = {}) => {
      if (!targetDate) return;
      setLoadingList(true);
      try {
        const res = await listAppointments(baseUrl, targetDate);
        setAppointments(Array.isArray(res.data) ? res.data : []);
        setLastApiMeta(res.meta);
        setBackendStatus('online');
      } catch (err) {
        if (err.meta) setLastApiMeta(err.meta);
        setBackendStatus('offline');
        if (!silent) {
          showPopup('error', 'Failed to Check Availability', err.message);
        }
      } finally {
        setLoadingList(false);
      }
    },
    [baseUrl, showPopup]
  );

  // Initial load & when listDate or baseUrl changes
  useEffect(() => {
    fetchAppointments(listDate, { silent: true });
  }, [fetchAppointments, listDate]);

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) {
      showPopup('error', 'Patient Name Required', 'Please enter the patient full name.');
      return;
    }
    setScheduling(true);
    try {
      const startTimeIso = `${scheduleDate}T${scheduleTime}:00`;
      const res = await scheduleAppointment(baseUrl, {
        patient_name: patientName.trim(),
        reason: reason.trim() || 'General Consultation',
        start_time: startTimeIso,
      });
      setLastApiMeta(res.meta);
      setBookedReceipt(res.data);
      setBackendStatus('online');
      showPopup(
        'success',
        'Appointment Scheduled',
        `Your appointment for ${res.data.patient_name} has been confirmed.`,
        {
          id: `#${res.data.id}`,
          time: formatDisplayDateTime(res.data.start_time),
          reason: res.data.reason,
        }
      );
      setPatientName('');
      const { nextDate, nextTime } = addMinutesToDateTime(scheduleDate, scheduleTime, 2);
      setScheduleDate(nextDate);
      setScheduleTime(nextTime);
      if (scheduleDate === listDate) {
        fetchAppointments(listDate, { silent: true });
      }
    } catch (err) {
      if (err.meta) setLastApiMeta(err.meta);
      showPopup('error', 'Scheduling Failed', err.message);
    } finally {
      setScheduling(false);
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancelName.trim()) {
      showPopup('error', 'Patient Name Required', 'Enter the patient name to cancel.');
      return;
    }
    setCancelling(true);
    try {
      const dateIso = `${cancelDate}T00:00:00`;
      const res = await cancelAppointment(baseUrl, {
        patient_name: cancelName.trim(),
        date: dateIso,
        reason: cancelReason.trim() || null,
      });
      setLastApiMeta(res.meta);
      setBackendStatus('online');
      showPopup(
        'success',
        'Appointment Cancelled',
        res.data?.message || `Cancelled appointment for ${cancelName.trim()}.`
      );
      setCancelName('');
      setCancelReason('');
      fetchAppointments(listDate, { silent: true });
    } catch (err) {
      if (err.meta) setLastApiMeta(err.meta);
      showPopup('error', 'Cancellation Failed', err.message);
    } finally {
      setCancelling(false);
    }
  };

  // Extract only booked time slots (privacy-safe: no patient data)
  const bookedSlots = useMemo(() => {
    return appointments.map((appt, idx) => ({
      key: `${appt.start_time}-${idx}`,
      hhmm: extractHHMM(appt.start_time),
      displayTime: formatDisplayTime(appt.start_time),
    }));
  }, [appointments]);

  const bookedHHMMSet = useMemo(
    () => new Set(bookedSlots.map((s) => s.hhmm)),
    [bookedSlots]
  );

  const handlePickOpenSlot = (hhmm) => {
    setScheduleDate(listDate);
    setScheduleTime(hhmm);
    setActiveTab('schedule');
  };

  const isBusy = scheduling || loadingList || cancelling;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-950 text-slate-100">
      {/* Ambient animated background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.div
          animate={{ x: [0, 30, 0], y: [0, -20, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl"
        />
        <motion.div
          animate={{ x: [0, -25, 0], y: [0, 25, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/3 -right-32 h-[28rem] w-[28rem] rounded-full bg-cyan-500/10 blur-3xl"
        />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 text-slate-950 shadow-lg shadow-teal-500/20">
              <Stethoscope className="h-5 w-5 stroke-[2.25]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white">
                  MedVoice AI
                </span>
                <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                  Receptionist
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Hospital Appointment &amp; Voice Agent Desk
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Live Backend Status Pill */}
            <div
              className={`hidden sm:inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                backendStatus === 'online'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : backendStatus === 'checking'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendStatus === 'online'
                    ? 'bg-emerald-400 animate-pulse'
                    : backendStatus === 'checking'
                      ? 'bg-amber-400 animate-ping'
                      : 'bg-rose-400'
                }`}
              />
              {backendStatus === 'online'
                ? 'API Connected'
                : backendStatus === 'checking'
                  ? 'Connecting...'
                  : 'API Unreachable'}
            </div>

            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-teal-500/40 hover:text-white"
            >
              <Settings2 className="h-4 w-4 text-teal-400" />
              <span className="hidden sm:inline">Backend URL</span>
            </button>
          </div>
        </div>

        {/* Collapsible Backend URL Settings */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-slate-800/80 bg-slate-900/70"
            >
              <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Server className="h-4 w-4 text-teal-400" />
                  <span>
                    Default <code className="text-teal-300">/api</code> proxies to local FastAPI or Render via{' '}
                    <code className="text-teal-300">vercel.json</code>.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="/api or https://your-service.onrender.com"
                    className="w-full sm:w-80 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => fetchAppointments(listDate)}
                    className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
                  >
                    Test
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-slate-900/95 via-slate-900/80 to-teal-950/30 p-6 sm:p-8"
        >
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-2.5 max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/25 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-300">
                <Sparkles className="h-3.5 w-3.5" />
                Vapi Voice Agent · Live Hospital Desk
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                AI Hospital Receptionist Console
              </h1>
              <p className="text-sm leading-relaxed text-slate-400">
                Schedule patient visits, check doctor slot availability without exposing
                patient records, and process cancellations in real time.
              </p>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-slate-950/70 px-5 py-4">
              <VoiceWave active={isBusy} />
              <div className="border-l border-slate-800 pl-4">
                <div className="text-xs font-medium text-slate-400">
                  Booked on {listDate}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-white">
                    {appointments.length}
                  </span>
                  <span className="text-xs text-teal-400">booked slots</span>
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Easy-to-Find Endpoint Dock */}
        <EndpointDock
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          lastApiMeta={lastApiMeta}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((v) => !v)}
        />

        {/* Active Endpoint Workspace */}
        <AnimatePresence mode="wait">
          {activeTab === 'schedule' && (
            <motion.section
              key="schedule"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 gap-6 lg:grid-cols-5"
            >
              <form
                onSubmit={handleScheduleSubmit}
                className="lg:col-span-3 space-y-5 rounded-3xl border border-slate-800 bg-slate-900/70 p-6"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      Book Patient Appointment
                    </h2>
                    <p className="text-xs text-slate-400">
                      Calls <code className="text-emerald-300">POST /schedule_appointment</code>
                    </p>
                  </div>
                  <CalendarPlus className="h-5 w-5 text-emerald-400" />
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Patient Full Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        required
                        value={patientName}
                        onChange={(e) => setPatientName(e.target.value)}
                        placeholder="e.g. Ayesha Khan"
                        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Reason / Department
                    </label>
                    <input
                      type="text"
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Cardiology Consultation"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUICK_REASONS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setReason(preset)}
                          className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                            reason === preset
                              ? 'border-teal-400/60 bg-teal-500/15 text-teal-200'
                              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Appointment Date
                      </label>
                      <div className="relative">
                        <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type="date"
                          required
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-3 text-sm text-white focus:border-teal-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Appointment Time
                      </label>
                      <div className="relative">
                        <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type="time"
                          required
                          value={scheduleTime}
                          onChange={(e) => setScheduleTime(e.target.value)}
                          className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-3 text-sm text-white focus:border-teal-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={scheduling}
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-teal-500/20 transition hover:brightness-110 disabled:opacity-60"
                >
                  {scheduling ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Scheduling...
                    </>
                  ) : (
                    <>
                      <CalendarPlus className="h-4 w-4" />
                      Confirm Appointment
                    </>
                  )}
                </motion.button>
              </form>

              {/* Confirmation Receipt Panel */}
              <div className="lg:col-span-2 flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/50 p-6">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Activity className="h-4 w-4 text-teal-400" />
                    Booking Confirmation
                  </div>

                  {bookedReceipt ? (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="mt-4 space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5"
                    >
                      <div className="flex items-center gap-2 text-emerald-300">
                        <CheckCircle2 className="h-5 w-5" />
                        <span className="text-sm font-bold">Slot Confirmed</span>
                      </div>
                      <dl className="space-y-2.5 text-xs">
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Appointment ID</dt>
                          <dd className="font-mono font-semibold text-white">
                            #{bookedReceipt.id}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Patient</dt>
                          <dd className="font-semibold text-white">
                            {bookedReceipt.patient_name}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Reason</dt>
                          <dd className="text-slate-200">{bookedReceipt.reason}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-400">Start Time</dt>
                          <dd className="text-teal-300">
                            {formatDisplayDateTime(bookedReceipt.start_time)}
                          </dd>
                        </div>
                      </dl>
                      <button
                        type="button"
                        onClick={() => {
                          setListDate(bookedReceipt.start_time.slice(0, 10));
                          setActiveTab('list');
                        }}
                        className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                      >
                        Check Doctor Availability →
                      </button>
                    </motion.div>
                  ) : (
                    <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 p-8 text-center">
                      <CalendarPlus className="h-8 w-8 text-slate-600" />
                      <p className="mt-3 text-sm font-medium text-slate-300">
                        Ready for intake
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Submit the form to create a new appointment record in SQLite via FastAPI.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </motion.section>
          )}

          {activeTab === 'list' && (
            <motion.section
              key="list"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="space-y-6 rounded-3xl border border-slate-800 bg-slate-900/70 p-6"
            >
              {/* Header + Editable Date Controls */}
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">
                      Doctor Slot Availability
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      Patient Privacy Protected
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Calls <code className="text-cyan-300">GET /list_appointments?date={listDate}</code> · Shows only booked &amp; open time slots
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: 'Today', offset: 0 },
                    { label: 'Tomorrow', offset: 1 },
                    { label: '+5 Days', offset: 5 },
                  ].map((preset) => {
                    const presetVal = formatDateInput(preset.offset);
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setListDate(presetVal)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          listDate === presetVal
                            ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                            : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}

                  {/* Editable Date Picker with Prev/Next Day steppers */}
                  <div className="flex items-center rounded-xl border border-slate-700 bg-slate-950 p-0.5">
                    <button
                      type="button"
                      title="Previous day"
                      onClick={() => setListDate((d) => shiftDateString(d, -1))}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <input
                      type="date"
                      aria-label="Check doctor availability date"
                      value={listDate}
                      onChange={(e) => {
                        if (e.target.value) setListDate(e.target.value);
                      }}
                      className="bg-transparent px-2 py-1 text-xs font-medium text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      title="Next day"
                      onClick={() => setListDate((d) => shiftDateString(d, 1))}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchAppointments(listDate)}
                    disabled={loadingList}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                    Check
                  </button>
                </div>
              </div>

              {/* Booked Time Slots Only (No Patient Private Data) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Booked Slots on {listDate} ({bookedSlots.length})
                  </span>
                  <span className="text-slate-500">
                    Patient names &amp; reasons are hidden for privacy
                  </span>
                </div>

                {loadingList ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-16 animate-pulse rounded-2xl border border-slate-800 bg-slate-950/60"
                      />
                    ))}
                  </div>
                ) : bookedSlots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 py-8 text-center">
                    <CalendarSearch className="h-8 w-8 text-emerald-500/70" />
                    <p className="mt-2.5 text-sm font-semibold text-slate-200">
                      All slots are currently open on {listDate}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      No appointments booked yet for this date.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {bookedSlots.map((slot, index) => (
                      <motion.div
                        key={slot.key}
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: index * 0.03 }}
                        className="flex items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <Clock className="h-4 w-4 text-rose-300" />
                          <div>
                            <div className="text-sm font-bold text-white">
                              {slot.displayTime}
                            </div>
                            <div className="text-[11px] font-medium text-rose-300">
                              Slot Booked
                            </div>
                          </div>
                        </div>
                        <Lock className="h-3.5 w-3.5 text-rose-400/70" />
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>

              {/* Clinic Hours Availability Grid */}
              <div className="space-y-3 border-t border-slate-800/80 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Clinic Hours Overview (Click an open slot to book)
                  </span>
                  <div className="flex items-center gap-4 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-emerald-300">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-rose-300">
                      <span className="h-2 w-2 rounded-full bg-rose-400" />
                      Booked
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                  {CLINIC_HOURS.map((hhmm) => {
                    const isBooked = bookedHHMMSet.has(hhmm);
                    return (
                      <button
                        key={hhmm}
                        type="button"
                        disabled={isBooked}
                        onClick={() => handlePickOpenSlot(hhmm)}
                        className={`rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition ${
                          isBooked
                            ? 'cursor-not-allowed border-rose-500/30 bg-rose-500/10 text-rose-300/80 line-through'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400 hover:bg-emerald-500/20'
                        }`}
                      >
                        <div>{formatSlot24To12(hhmm)}</div>
                        <div className="mt-0.5 text-[10px] font-normal opacity-80">
                          {isBooked ? 'Booked' : 'Available'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.section>
          )}

          {activeTab === 'cancel' && (
            <motion.section
              key="cancel"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="mx-auto max-w-2xl rounded-3xl border border-slate-800 bg-slate-900/70 p-6"
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Cancel Patient Appointment
                  </h2>
                  <p className="text-xs text-slate-400">
                    Calls <code className="text-rose-300">POST /cancel_appointment</code>
                  </p>
                </div>
                <CalendarX2 className="h-5 w-5 text-rose-400" />
              </div>

              <form onSubmit={handleCancelSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Patient Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={cancelName}
                      onChange={(e) => setCancelName(e.target.value)}
                      placeholder="Exact patient name"
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Appointment Date
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="date"
                      required
                      value={cancelDate}
                      onChange={(e) => setCancelDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-10 pr-3 text-sm text-white focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Cancellation Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. Rescheduled by patient"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-rose-400 focus:outline-none"
                  />
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  disabled={cancelling}
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-rose-950/40 transition hover:brightness-110 disabled:opacity-60"
                >
                  {cancelling ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Cancelling...
                    </>
                  ) : (
                    <>
                      <CalendarX2 className="h-4 w-4" />
                      Cancel Appointment
                    </>
                  )}
                </motion.button>
              </form>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Large Centered Modal Popup (Dismissed only when user cuts/closes it) */}
      <AnimatePresence>
        {popup && (
          <motion.div
            key={popup.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closePopup}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className={`relative w-full max-w-md rounded-3xl border p-7 shadow-2xl ${
                popup.type === 'success'
                  ? 'border-emerald-500/40 bg-slate-900 text-emerald-100'
                  : 'border-rose-500/40 bg-slate-900 text-rose-100'
              }`}
            >
              {/* Cut / Close (X) Button */}
              <button
                type="button"
                onClick={closePopup}
                aria-label="Close popup"
                className="absolute right-4 top-4 rounded-xl border border-slate-700/80 bg-slate-800/80 p-2 text-slate-300 transition hover:border-slate-500 hover:bg-slate-700 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="flex flex-col items-center text-center">
                <div
                  className={`mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border ${
                    popup.type === 'success'
                      ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                      : 'border-rose-500/30 bg-rose-500/15 text-rose-400'
                  }`}
                >
                  {popup.type === 'success' ? (
                    <CheckCircle2 className="h-9 w-9" />
                  ) : (
                    <XCircle className="h-9 w-9" />
                  )}
                </div>

                <h3 className="text-xl font-extrabold text-white">{popup.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {popup.message}
                </p>

                {popup.details && (
                  <div className="mt-4 w-full space-y-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-left text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Booking ID</span>
                      <span className="font-mono font-semibold text-white">
                        {popup.details.id}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Date &amp; Time</span>
                      <span className="font-semibold text-teal-300">
                        {popup.details.time}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Reason</span>
                      <span className="text-slate-200">{popup.details.reason}</span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={closePopup}
                  className={`mt-6 w-full rounded-xl px-5 py-3 text-sm font-bold transition ${
                    popup.type === 'success'
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-rose-500 text-white hover:bg-rose-400'
                  }`}
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
