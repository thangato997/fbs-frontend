/**
 * Booking wizard pipeline shared by the checkout screens.
 *
 * `SCR-04` submits through `advanceBookingWizard('SCR-04')` instead of hardcoding
 * the next route. When `FE-15` (SCR-05) lands, enable its step in this pipeline
 * (or adjust the step list) and the passenger form automatically routes through
 * `SCR-05` before `SCR-06` without touching `FE-11`.
 */
export type BookingWizardScreenId = 'SCR-04' | 'SCR-05' | 'SCR-06';

export interface BookingWizardStepDefinition {
  id: BookingWizardScreenId;
  path: string;
  enabled: boolean;
}

export const BOOKING_WIZARD_PIPELINE: readonly BookingWizardStepDefinition[] = [
  { id: 'SCR-04', path: '/booking/passengers', enabled: true },
  // Disabled until FE-15 implements SCR-05 (2D seat map & ancillaries).
  { id: 'SCR-05', path: '/booking/addons', enabled: false },
  { id: 'SCR-06', path: '/booking/checkout', enabled: true },
];

export type BookingWizardDirection = 'next' | 'previous';

export function resolveBookingWizardPath(
  currentId: BookingWizardScreenId,
  direction: BookingWizardDirection,
  pipeline: readonly BookingWizardStepDefinition[] = BOOKING_WIZARD_PIPELINE,
): string | null {
  const currentIndex = pipeline.findIndex((step) => step.id === currentId);
  if (currentIndex === -1) {
    return null;
  }

  const delta = direction === 'next' ? 1 : -1;
  for (let index = currentIndex + delta; index >= 0 && index < pipeline.length; index += delta) {
    const candidate = pipeline[index];
    if (candidate?.enabled) {
      return candidate.path;
    }
  }

  return null;
}

export function advanceBookingWizard(
  currentId: BookingWizardScreenId,
  pipeline: readonly BookingWizardStepDefinition[] = BOOKING_WIZARD_PIPELINE,
): string | null {
  return resolveBookingWizardPath(currentId, 'next', pipeline);
}

export function retreatBookingWizard(
  currentId: BookingWizardScreenId,
  pipeline: readonly BookingWizardStepDefinition[] = BOOKING_WIZARD_PIPELINE,
): string | null {
  return resolveBookingWizardPath(currentId, 'previous', pipeline);
}
