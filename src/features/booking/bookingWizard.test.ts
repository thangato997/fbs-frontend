import { describe, expect, it } from 'vitest';
import {
  BOOKING_WIZARD_PIPELINE,
  advanceBookingWizard,
  resolveBookingWizardPath,
  retreatBookingWizard,
  type BookingWizardStepDefinition,
} from './bookingWizard';

describe('bookingWizard pipeline', () => {
  it('skips disabled SCR-05 until FE-15 lands and advances SCR-04 to SCR-06', () => {
    expect(advanceBookingWizard('SCR-04')).toBe('/booking/checkout');
    expect(advanceBookingWizard('SCR-06')).toBeNull();
    expect(retreatBookingWizard('SCR-06')).toBe('/booking/passengers');
    expect(retreatBookingWizard('SCR-04')).toBeNull();
  });

  it('routes SCR-04 -> SCR-05 -> SCR-06 once SCR-05 is enabled without changing FE-11', () => {
    const pipelineWithAddons: readonly BookingWizardStepDefinition[] = BOOKING_WIZARD_PIPELINE.map(
      (step) => (step.id === 'SCR-05' ? { ...step, enabled: true } : step),
    );

    expect(advanceBookingWizard('SCR-04', pipelineWithAddons)).toBe('/booking/addons');
    expect(advanceBookingWizard('SCR-05', pipelineWithAddons)).toBe('/booking/checkout');
    expect(retreatBookingWizard('SCR-06', pipelineWithAddons)).toBe('/booking/addons');
  });

  it('resolves unknown screens safely', () => {
    expect(resolveBookingWizardPath('SCR-04', 'next', [])).toBeNull();
  });
});
