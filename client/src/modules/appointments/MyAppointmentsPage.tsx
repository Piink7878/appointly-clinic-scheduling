// ==============================================================================
// Appointly Client — My Appointments (/patient/appointments)
// ==============================================================================
// Reference: Sprint 2 Contracts F-013 (list), F-014 (reschedule / cancel), STS-S2-020.
// GET /appointments is scoped to the signed-in patient by the API. Upcoming / Past tabs,
// pagination, cancel (confirmation dialog) and reschedule (choose a new date and time).
// A 422 CUTOFF_EXCEEDED from the API is shown as a clear message; the UI never decides
// the cutoff itself.
// ==============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertBanner, Modal, Skeleton, StatusBadge } from '../../shared/components';
import { ApiClientError } from '../../shared/api';
import { getPublicSettings } from '../settings/api';
import { cancelAppointment, listAppointments, rescheduleAppointment } from './api';
import { clinicToday, DEFAULT_CLINIC_TIMEZONE } from './clinicDate';
import { SlotPicker } from './SlotPicker';
import { type Appointment, type AppointmentScope, type AvailabilitySlot } from './types';

const PAGE_SIZE = 10;

const actionErrorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof ApiClientError) {
    if (err.code === 'CUTOFF_EXCEEDED') return 'This appointment is too close to its start time to be changed online. Please contact the clinic.';
    if (err.code === 'SLOT_UNAVAILABLE') return 'That time is no longer available. Please choose another time.';
    if (err.message) return err.message;
  }
  return err instanceof Error && err.message ? err.message : fallback;
};

export const MyAppointmentsPage: React.FC = () => {
  const location = useLocation();
  const justBooked = Boolean((location.state as { booked?: boolean } | null)?.booked);

  const [scope, setScope] = useState<AppointmentScope>('upcoming');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Appointment[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(justBooked ? 'Your appointment is confirmed.' : null);
  const [timezone, setTimezone] = useState(DEFAULT_CLINIC_TIMEZONE);
  const [reloadKey, setReloadKey] = useState(0);

  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newSlot, setNewSlot] = useState<AvailabilitySlot | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [slotReload, setSlotReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPublicSettings(controller.signal)
      .then((s) => !controller.signal.aborted && s.timezone && setTimezone(s.timezone))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    listAppointments(scope, page, PAGE_SIZE, controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return;
        setItems(Array.isArray(r.items) ? r.items : []);
        setTotal(typeof r.total === 'number' ? r.total : 0);
        setIsLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error && err.message ? err.message : 'Unable to load appointments.');
        setIsLoading(false);
      });
    return () => controller.abort();
  }, [scope, page, reloadKey]);

  const formatStart = useCallback(
    (iso: string) =>
      new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)),
    [timezone]
  );

  const closeDialogs = () => {
    setCancelTarget(null);
    setRescheduleTarget(null);
    setNewDate('');
    setNewSlot(null);
    setDialogError(null);
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setIsWorking(true);
    setDialogError(null);
    try {
      await cancelAppointment(cancelTarget.appointmentId);
      closeDialogs();
      setNotice('Your appointment was cancelled.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setDialogError(actionErrorMessage(err, 'Unable to cancel the appointment.'));
    } finally {
      setIsWorking(false);
    }
  };

  const confirmReschedule = async () => {
    if (!rescheduleTarget || !newSlot) return;
    setIsWorking(true);
    setDialogError(null);
    try {
      await rescheduleAppointment(rescheduleTarget.appointmentId, newSlot.startDatetime);
      closeDialogs();
      setNotice('Your appointment was rescheduled.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setDialogError(actionErrorMessage(err, 'Unable to reschedule the appointment.'));
      if (err instanceof ApiClientError && err.code === 'SLOT_UNAVAILABLE') {
        setNewSlot(null);
        setSlotReload((k) => k + 1);
      }
    } finally {
      setIsWorking(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const tabClass = (active: boolean) =>
    `px-4 py-2 text-sm font-medium rounded-lg ${active ? 'bg-sky-600 text-white' : 'bg-white border border-slate-300 text-slate-700 hover:border-sky-500'}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Appointments</h1>
          <p className="mt-1 text-sm text-slate-600">Your upcoming and past visits.</p>
        </div>
        <Link
          to="/patient/book"
          className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700"
        >
          Book an appointment
        </Link>
      </div>

      {notice && <AlertBanner variant="success" message={notice} onDismiss={() => setNotice(null)} />}
      {error && (
        <AlertBanner
          variant="error"
          message={error}
          action={<button type="button" className="underline text-sm" onClick={() => setReloadKey((k) => k + 1)}>Retry</button>}
        />
      )}

      <div role="tablist" aria-label="Appointment filter" className="flex gap-2">
        {(['upcoming', 'past'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={scope === s}
            className={tabClass(scope === s)}
            onClick={() => { setScope(s); setPage(1); }}
          >
            {s === 'upcoming' ? 'Upcoming' : 'Past'}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading appointments">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 && !error ? (
        <p className="text-sm text-slate-600">
          {scope === 'upcoming' ? 'You have no upcoming appointments.' : 'You have no past appointments.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((a) => (
            <li key={a.appointmentId} data-testid="appointment-row" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{a.serviceNameSnapshot}</p>
                  <p className="text-sm text-slate-600">{a.doctor.fullName} — {a.doctor.specialization}</p>
                  <p className="text-sm text-slate-700 mt-1">{formatStart(a.startDatetime)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={a.status} />
                  {a.status === 'CONFIRMED' && scope === 'upcoming' && (
                    <>
                      <button
                        type="button"
                        className="text-sm text-sky-700 hover:underline"
                        onClick={() => { setRescheduleTarget(a); setDialogError(null); }}
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        className="text-sm text-red-700 hover:underline"
                        onClick={() => { setCancelTarget(a); setDialogError(null); }}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {total > PAGE_SIZE && (
        <div className="flex items-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded border border-slate-300 disabled:opacity-50">Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button type="button" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded border border-slate-300 disabled:opacity-50">Next</button>
        </div>
      )}

      {cancelTarget && (
        <Modal
          title="Cancel appointment"
          description={`${cancelTarget.serviceNameSnapshot} with ${cancelTarget.doctor.fullName}, ${formatStart(cancelTarget.startDatetime)}`}
          onClose={closeDialogs}
          closeDisabled={isWorking}
          footer={
            <>
              <button type="button" disabled={isWorking} onClick={closeDialogs} className="px-4 py-2 text-sm rounded-lg border border-slate-300">Keep appointment</button>
              <button type="button" disabled={isWorking} onClick={confirmCancel} className="px-4 py-2 text-sm rounded-lg bg-red-600 text-white disabled:opacity-50">
                {isWorking ? 'Cancelling…' : 'Cancel appointment'}
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-700">Do you want to cancel this appointment? The time will be released for other patients.</p>
          {dialogError && <div className="mt-3"><AlertBanner variant="error" message={dialogError} /></div>}
        </Modal>
      )}

      {rescheduleTarget && (
        <Modal
          title="Reschedule appointment"
          description={`${rescheduleTarget.serviceNameSnapshot} with ${rescheduleTarget.doctor.fullName}, currently ${formatStart(rescheduleTarget.startDatetime)}`}
          onClose={closeDialogs}
          closeDisabled={isWorking}
          footer={
            <>
              <button type="button" disabled={isWorking} onClick={closeDialogs} className="px-4 py-2 text-sm rounded-lg border border-slate-300">Close</button>
              <button type="button" disabled={!newSlot || isWorking} onClick={confirmReschedule} className="px-4 py-2 text-sm rounded-lg bg-sky-600 text-white disabled:opacity-50">
                {isWorking ? 'Saving…' : 'Confirm new time'}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <label htmlFor="reschedule-date" className="block text-sm font-medium text-slate-700 mb-1">New date</label>
              <input
                id="reschedule-date"
                type="date"
                min={clinicToday(timezone)}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                value={newDate}
                onChange={(e) => { setNewDate(e.target.value); setNewSlot(null); }}
              />
            </div>
            {newDate && (
              <SlotPicker
                doctorId={rescheduleTarget.doctorId}
                serviceId={rescheduleTarget.serviceId}
                date={newDate}
                selected={newSlot?.startDatetime ?? null}
                reloadKey={slotReload}
                onSelect={setNewSlot}
              />
            )}
            {dialogError && <AlertBanner variant="error" message={dialogError} />}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default MyAppointmentsPage;
