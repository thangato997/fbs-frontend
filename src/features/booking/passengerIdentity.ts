import { normalizeIataName } from '@/lib/format';
import { normalizeDocumentNumber } from './schemas';

export interface PassengerIdentitySource {
  lastName: string;
  firstName: string;
  dob: string;
  documentNumber?: string | null;
}

export function getPassengerIdentityKeys(passenger: PassengerIdentitySource): string[] {
  const keys: string[] = [];
  const documentNumber = normalizeDocumentNumber(passenger.documentNumber ?? '');
  if (documentNumber) {
    keys.push(`document:${documentNumber}`);
  }

  const lastName = normalizeIataName(passenger.lastName);
  const firstName = normalizeIataName(passenger.firstName);
  if (lastName && firstName && passenger.dob) {
    keys.push(`name:${lastName}|${firstName}|${passenger.dob}`);
  }

  return keys;
}
