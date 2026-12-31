export type PassengerTypeCode = 'ADT' | 'CHD' | 'INF';

export interface BookingPassengerForSeat {
  id: string;
  fullName: string;
  passengerType: PassengerTypeCode;
  dateOfBirth: string; // YYYY-MM-DD
  hasInfantAttached?: boolean;
}

export function calculateAgeOnDate(dobIso: string, targetDateIso: string): number {
  const dob = new Date(dobIso);
  const target = new Date(targetDateIso);
  if (Number.isNaN(dob.getTime()) || Number.isNaN(target.getTime())) {
    return 0;
  }
  let age = target.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = target.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && target.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export type ExitRowRestrictionReason = 'CHD' | 'INF_ATTACHED' | 'AGE_60_PLUS' | null;

export function getExitRowRestrictionReason(
  passenger: BookingPassengerForSeat,
  flightDateIso: string,
): ExitRowRestrictionReason {
  if (passenger.passengerType === 'CHD') {
    return 'CHD';
  }
  if (passenger.passengerType === 'ADT' && passenger.hasInfantAttached) {
    return 'INF_ATTACHED';
  }
  if (calculateAgeOnDate(passenger.dateOfBirth, flightDateIso) >= 60) {
    return 'AGE_60_PLUS';
  }
  return null;
}
