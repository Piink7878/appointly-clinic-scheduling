// ==============================================================================
// Appointly Client — Book an Appointment (/patient/book)
// ==============================================================================
// Reference: Sprint 2 Contracts F-009 (availability) and F-010 (booking), STS-S2-020.
// Flow: choose a service -> choose a doctor who provides it -> choose a date -> choose a
// time -> confirm. POST /appointments carries an Idempotency-Key. The key belongs to one exact
// request (service, doctor, date and time): a retry of the same time reuses its key, so a
// request whose answer was lost can never book twice; choosing a different time uses a
// different key, so the server never sees one key with two different payloads. Changing the
// service, doctor or date starts over. A 409 SLOT_UNAVAILABLE (someone else took the time)
// reloads the times and asks for another one.
// ==============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../../shared/components';
import { listServices } from '../services/api';
import { type MedicalService } from '../services/types';
import { listDoctors } from '../doctors/api';
import { type Doctor } from '../doctors/types';
import { ApiClientError } from '../../shared/api';
import { getPublicSettings } from '../settings/api';
import { createAppointment, newIdempotencyKey } from './api';
import { clinicToday, DEFAULT_CLINIC_TIMEZONE } from './clinicDate';
import { SlotPicker } from './SlotPicker';
import { type AvailabilitySlot } from './types';

const bookingErrorMessage = (err: unknown): string => {
  if (err instanceof ApiClientError) {
    if (err.code === 'SLOT_UNAVAILABLE') return 'That time was just taken. Please choose another time.';
    if (err.status === 422) return err.message || 'This booking is not allowed.';
  }
  return err instanceof Error && err.message ? err.message : 'Unable to book the appointment.';
};

export const BookingPage: React.FC = () => {
  const navigate = useNavigate();
  const [services, setServices] = useState<MedicalService[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [serviceId, setServiceId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<AvailabilitySlot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [timezone, setTimezone] = useState(DEFAULT_CLINIC_TIMEZONE);
  // One Idempotency-Key per slot start for the current service/doctor/date (see header).
  const keysRef = useRef<Map<string, string>>(new Map());
  const keyFor = (slotStart: string): string => {
    let key = keysRef.current.get(slotStart);
    if (!key) {
      key = newIdempotencyKey();
      keysRef.current.set(slotStart, key);
    }
    return key;
  };

  useEffect(() => {
    const controller = new AbortController();
    listServices({ signal: controller.signal })
      .then((r) => !controller.signal.aborted && setServices(r.filter((s) => s.serviceStatus === 'ACTIVE')))
      .catch((e) => !controller.signal.aborted && setLoadError(e instanceof Error ? e.message : 'Unable to load services.'));
    return () => controller.abort();
  }, []);

  // The clinic's timezone decides which day is "today" (not the browser's timezone).
  useEffect(() => {
    const controller = new AbortController();
    getPublicSettings(controller.signal)
      .then((st) => !controller.signal.aborted && st.timezone && setTimezone(st.timezone))
      .catch(() => undefined); // keep the default zone
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setDoctors([]);
    if (!serviceId) return;
    const controller = new AbortController();
    listDoctors({ serviceId, signal: controller.signal })
      .then((r) => !controller.signal.aborted && setDoctors(r.filter((d) => d.profileStatus === 'ACTIVE')))
      .catch((e) => !controller.signal.aborted && setLoadError(e instanceof Error ? e.message : 'Unable to load doctors.'));
    return () => controller.abort();
  }, [serviceId]);

  // A different service, doctor or date is a different request: forget every key.
  const resetAttempt = () => {
    setSlot(null);
    setError(null);
    keysRef.current.clear();
  };

  const canPickTime = Boolean(serviceId && doctorId && date);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await createAppointment({ serviceId, doctorId, startDatetime: slot.startDatetime }, keyFor(slot.startDatetime));
      navigate('/patient/appointments', { state: { booked: true } });
    } catch (err) {
      setError(bookingErrorMessage(err));
      if (err instanceof ApiClientError && err.code === 'SLOT_UNAVAILABLE') {
        setSlot(null);
        keysRef.current.delete(slot.startDatetime); // that attempt is settled (rejected); a later try is a new request
        setReloadKey((k) => k + 1);
      }
      setIsSubmitting(false);
    }
  };

  const fieldClass = 'block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none';

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Book an Appointment</h1>
        <p className="mt-1 text-sm text-slate-600">Choose a service, a doctor, a date and a time.</p>
      </div>

      {loadError && <AlertBanner variant="error" message={loadError} onDismiss={() => setLoadError(null)} />}
      {error && <AlertBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="book-service" className="block text-sm font-medium text-slate-700 mb-1">Service</label>
          <select
            id="book-service"
            className={fieldClass}
            value={serviceId}
            onChange={(e) => { setServiceId(e.target.value); setDoctorId(''); resetAttempt(); }}
          >
            <option value="">Select a service</option>
            {services.map((s) => (
              <option key={s.serviceId} value={s.serviceId}>{s.serviceName} ({s.durationMinutes} mins)</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="book-doctor" className="block text-sm font-medium text-slate-700 mb-1">Doctor</label>
          <select
            id="book-doctor"
            className={fieldClass}
            value={doctorId}
            disabled={!serviceId}
            onChange={(e) => { setDoctorId(e.target.value); resetAttempt(); }}
          >
            <option value="">{serviceId ? 'Select a doctor' : 'Select a service first'}</option>
            {doctors.map((d) => (
              <option key={d.doctorId} value={d.doctorId}>{d.fullName} — {d.specialization}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="book-date" className="block text-sm font-medium text-slate-700 mb-1">Date</label>
          <input
            id="book-date"
            type="date"
            className={fieldClass}
            min={clinicToday(timezone)}
            value={date}
            onChange={(e) => { setDate(e.target.value); resetAttempt(); }}
          />
        </div>

        <div>
          <p className="block text-sm font-medium text-slate-700 mb-2">Time</p>
          {canPickTime ? (
            <SlotPicker
              doctorId={doctorId}
              serviceId={serviceId}
              date={date}
              selected={slot?.startDatetime ?? null}
              reloadKey={reloadKey}
              onSelect={(s) => { setSlot(s); setError(null); }}
            />
          ) : (
            <p className="text-sm text-slate-500">Choose a service, doctor and date to see available times.</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={!slot || isSubmitting}
            className="inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Booking…' : 'Confirm booking'}
          </button>
          <Link to="/patient/appointments" className="text-sm text-slate-600 hover:underline">Cancel</Link>
        </div>
      </form>
    </div>
  );
};

export default BookingPage;
