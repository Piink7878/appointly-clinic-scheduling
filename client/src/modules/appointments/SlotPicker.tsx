// ==============================================================================
// Appointly Client — Slot Picker (F-009)
// ==============================================================================
// Loads GET /doctors/:id/availability for one doctor, service and date and lets the
// user choose one start time. Used by the booking page and the reschedule dialog.
// ==============================================================================

import React, { useEffect, useState } from 'react';
import { AlertBanner, Skeleton } from '../../shared/components';
import { getAvailability } from './api';
import { type Availability, type AvailabilitySlot } from './types';

export interface SlotPickerProps {
  doctorId: string;
  serviceId: string;
  date: string;
  selected: string | null;
  onSelect: (slot: AvailabilitySlot) => void;
  /** Bump to force a reload (e.g. after a 409 on a slot that was just taken). */
  reloadKey?: number;
}

export const SlotPicker: React.FC<SlotPickerProps> = ({ doctorId, serviceId, date, selected, onSelect, reloadKey = 0 }) => {
  const [data, setData] = useState<Availability | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    getAvailability(doctorId, serviceId, date, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setIsLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(err instanceof Error && err.message ? err.message : 'Unable to load available times.');
        setIsLoading(false);
      });
    return () => controller.abort();
  }, [doctorId, serviceId, date, reloadKey]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" aria-busy="true" aria-label="Loading available times">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (error) return <AlertBanner variant="error" message={error} />;
  if (!data || !data.bookable) {
    return (
      <p className="text-sm text-slate-600">This doctor cannot be booked for the selected service right now.</p>
    );
  }
  if (data.slots.length === 0) {
    return <p className="text-sm text-slate-600">No times are available on this date. Please try another day.</p>;
  }

  return (
    <div role="group" aria-label="Available times" className="grid grid-cols-3 sm:grid-cols-4 gap-2">
      {data.slots.map((slot) => {
        const isSelected = slot.startDatetime === selected;
        return (
          <button
            key={slot.startDatetime}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(slot)}
            className={`px-3 py-2 rounded-lg border text-sm font-medium transition ${
              isSelected
                ? 'bg-sky-600 border-sky-600 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:border-sky-500'
            }`}
          >
            {slot.localTime}
          </button>
        );
      })}
    </div>
  );
};

export default SlotPicker;
