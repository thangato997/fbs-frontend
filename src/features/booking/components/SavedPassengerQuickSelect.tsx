import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from '@/components/ui/select';
import { formatDisplayDate, type SavedPassenger } from '@/features/member';
import { validatePassengerAgeForSegments, type PassengerType } from '@/lib/passengerRules';

export interface SavedPassengerQuickSelectProps {
  id: string;
  passengerType: PassengerType;
  segmentDepartureDates: string[];
  savedPassengers: SavedPassenger[];
  isLoading?: boolean;
  onSelect: (passenger: SavedPassenger) => void;
}

export function SavedPassengerQuickSelect({
  id,
  passengerType,
  segmentDepartureDates,
  savedPassengers,
  isLoading = false,
  onSelect,
}: SavedPassengerQuickSelectProps) {
  const { t } = useTranslation('booking');
  const [selectedId, setSelectedId] = useState('');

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
      })),
    [matchingPassengers],
  );

  const selectedValue = useMemo(
    () =>
      selectedId && matchingPassengers.some((passenger) => String(passenger.id) === selectedId)
        ? selectedId
        : '',
    [matchingPassengers, selectedId],
  );

  if (!isLoading && options.length === 0) {
    return null;
  }

  const handleValueChange = (value: string) => {
    setSelectedId(value);
    const passenger = matchingPassengers.find((item) => String(item.id) === value);
    if (passenger) {
      onSelect(passenger);
    }
  };

  return (
    <Select
      id={id}
      label={t('passengerForm.passengers.quickSelectLabel')}
      placeholder={
        isLoading
          ? t('passengerForm.passengers.quickSelectLoading')
          : t('passengerForm.passengers.quickSelectPlaceholder')
      }
      value={selectedValue}
      onValueChange={handleValueChange}
      options={options}
      disabled={isLoading || options.length === 0}
      className="sm:col-span-2 lg:col-span-6"
    />
  );
}
