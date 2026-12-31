import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as seatApi from '@/api/seatAncillaryApi';
import { SeatMapAncillariesPage } from '@/pages/SeatMapAncillariesPage';
import '@/i18n';

function renderPage(state: unknown) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: '/booking/addons', state }]}>
        <SeatMapAncillariesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FE-15 SCR-05 SeatMapAncillariesPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks EXIT_ROW seat selection for CHD passenger and shows safety notice', async () => {
    vi.spyOn(seatApi, 'fetchSeatMap').mockResolvedValue({
      flightId: 10214,
      rows: [
        {
          rowNumber: 12,
          seats: [
            { seatNumber: '12A', seatType: 'EXIT_ROW', status: 'AVAILABLE', extraFee: 150000 },
          ],
        },
      ],
    } as never);
    vi.spyOn(seatApi, 'fetchFlightAncillaries').mockResolvedValue({} as never);
    const holdSpy = vi.spyOn(seatApi, 'postHoldSeat');

    renderPage({
      passengers: [
        { id: 'pax_chd', fullName: 'CHILD A', passengerType: 'CHD', dateOfBirth: '2018-01-01' },
      ],
    });

    const seatBtn = await screen.findByRole('button', { name: /12A/ });
    fireEvent.click(seatBtn);

    expect(holdSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/trẻ em \(CHD\)/i);
  });

  it('marks seat 12B as Occupied and shows toast when seats/hold returns 409', async () => {
    vi.spyOn(seatApi, 'fetchSeatMap').mockResolvedValue({
      flightId: 10214,
      rows: [
        {
          rowNumber: 12,
          seats: [
            { seatNumber: '12B', seatType: 'STANDARD', status: 'AVAILABLE', extraFee: 0 },
          ],
        },
      ],
    } as never);
    vi.spyOn(seatApi, 'fetchFlightAncillaries').mockResolvedValue({} as never);
    vi.spyOn(seatApi, 'postHoldSeat').mockRejectedValueOnce(
      new seatApi.SeatHoldConflictError('12B', 'Conflict'),
    );

    renderPage({
      passengers: [
        { id: 'pax_adt', fullName: 'ADULT A', passengerType: 'ADT', dateOfBirth: '1990-01-01' },
      ],
    });

    const seatBtn = await screen.findByRole('button', { name: /12B/ });
    fireEvent.click(seatBtn);

    await waitFor(() => {
      expect(seatBtn).toHaveAttribute('data-seat-state', 'Occupied');
      expect(screen.getByRole('alert')).toHaveTextContent(/12B/);
    });
  });
});
