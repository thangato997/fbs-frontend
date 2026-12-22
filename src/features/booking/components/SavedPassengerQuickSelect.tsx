import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from '@/components/ui/select';
import { formatDisplayDate, type SavedPassenger } from '@/features/member';
import { validatePassengerAgeForSegments, type PassengerType } from '@/lib/passengerRules';
import { getPassengerIdentityKeys } from '../passengerIdentity';

export interface SavedPassengerQuickSelectProps {
  id: string;
  passengerType: PassengerType;
  segmentDepartureDates: string[];
  savedPassengers: SavedPassenger[];
  usedPassengerKeys?: ReadonlySet<string>;
  onSelect: (passenger: SavedPassenger) => void;
}

export function SavedPassengerQuickSelect({
  id,
  passengerType,
  segmentDepartureDates,
  savedPassengers,
  usedPassengerKeys,
  onSelect,
}: SavedPassengerQuickSelectProps) {
  const { t } = useTranslation('booking');

  const matchingPassengers = useMemo(
    () =>
      savedPassengers.filter(
        (passenger) =>
          validatePassengerAgeForSegments(passenger.dob, passengerType, segmentDepartureDates)
            .valid,
      ),
    [savedPassengers, passengerType, segmentDepartureDates],
  );

  const options = useMemo(
    () =>
      matchingPassengers.map((passenger) => ({
        value: String(passenger.id),
        label: `${passenger.title} · ${passenger.fullNameIata} · ${formatDisplayDate(passenger.dob)}`,
        disabled: usedPassengerKeys
          ? getPassengerIdentityKeys(passenger).some((key) => usedPassengerKeys.has(key))
          : false,
      })),
    [matchingPassengers, usedPassengerKeys],
  );

  if (options.length === 0) {
    return null;
  }

  const handleValueChange = (value: string) => {
    const passenger = matchingPassengers.find((item) => String(item.id) === value);
    if (passenger) {
      onSelect(passenger);
    }
  };

  return (
    <Select
      id={id}
      label={t('passengerForm.passengers.quickSelectLabel')}
      placeholder={t('passengerForm.passengers.quickSelectPlaceholder')}
      value=""
      onValueChange={handleValueChange}
      options={options}
      className="sm:col-span-2 lg:col-span-6"
    />
  );
}
