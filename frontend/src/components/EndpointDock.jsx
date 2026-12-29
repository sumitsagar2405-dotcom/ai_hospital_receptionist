import { motion, AnimatePresence } from 'framer-motion';
import { CalendarPlus, CalendarSearch, CalendarX2, Terminal, ChevronDown, ChevronUp } from 'lucide-react';

const ENDPOINTS = [
  {
    id: 'schedule',
    method: 'POST',
    path: '/schedule_appointment',
    label: 'Schedule Appointment',
    description: 'Book a new patient slot',
    icon: CalendarPlus,
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  {
    id: 'list',
    method: 'GET',
    path: '/list_appointments',
    label: 'Doctor Availability',
    description: 'Check booked & open slots by date',
    icon: CalendarSearch,
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  {
    id: 'cancel',
    method: 'POST',
    path: '/cancel_appointment',
    label: 'Cancel Appointment',
    description: 'Cancel by patient & date',
    icon: CalendarX2,
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
];

export default function EndpointDock({
  activeTab,
  onSelectTab,
  lastApiMeta,
  inspectorOpen,
  onToggleInspector,
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
          <span className="inline-block h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
          Active Backend Endpoints
        </div>
        <button
          type="button"
          onClick={onToggleInspector}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-teal-500/40 hover:text-teal-200"
        >
          <Terminal className="h-3.5 w-3.5 text-teal-400" />
          API Inspector
          {inspectorOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {ENDPOINTS.map((ep) => {
          const Icon = ep.icon;
          const isActive = activeTab === ep.id;
          return (
            <motion.button
              key={ep.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => onSelectTab(ep.id)}
              className={`relative flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all ${
                isActive
                  ? 'border-teal-400/60 bg-slate-900/95 shadow-lg shadow-teal-950/40'
                  : 'border-slate-800/90 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900/80'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="activeEndpointGlow"
                  className="absolute inset-0 rounded-2xl bg-gradient-to-br from-teal-500/10 via-transparent to-cyan-500/10 pointer-events-none"
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                />
              )}
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${ep.badgeClass}`}
                >
                  {ep.method}
                </span>
                <Icon className={`h-4 w-4 ${isActive ? 'text-teal-300' : 'text-slate-400'}`} />
              </div>
              <div>
                <div className="font-mono text-xs text-slate-300">{ep.path}</div>
                <div className="mt-0.5 text-sm font-semibold text-white">{ep.label}</div>
                <div className="text-xs text-slate-400">{ep.description}</div>
              </div>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {inspectorOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-4 font-mono text-xs text-slate-300">
              {lastApiMeta ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-teal-300">
                        {lastApiMeta.method}
                      </span>
                      <span className="text-slate-200">{lastApiMeta.url}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={
                          lastApiMeta.status >= 200 && lastApiMeta.status < 300
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }
                      >
                        Status: {lastApiMeta.status}
                      </span>
                      <span className="text-slate-500">{lastApiMeta.durationMs} ms</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">
                        Request Payload
                      </div>
                      <pre className="max-h-40 overflow-auto rounded-lg bg-slate-900/90 p-2.5 text-[11px] text-slate-300">
                        {lastApiMeta.requestBody
                          ? JSON.stringify(lastApiMeta.requestBody, null, 2)
                          : '// No request body'}
                      </pre>
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">
                        Response Body
                      </div>
                      <pre className="max-h-40 overflow-auto rounded-lg bg-slate-900/90 p-2.5 text-[11px] text-teal-200">
                        {JSON.stringify(lastApiMeta.responseBody, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-slate-500">
                  No API requests recorded yet. Trigger any endpoint above to inspect live payloads.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
