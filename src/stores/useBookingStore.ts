import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { components } from '@/api/generated/schema';
import { calcServerClockOffset } from '@/lib/passengerRules';

export type BookingSearchRequest = components['schemas']['FlightSearchRequest'];
export type BookingRepriceData = components['schemas']['RepriceData'];
export type BookingCreateRequest = components['schemas']['CreateBookingRequest'];
export type BookingCreatedData = components['schemas']['BookingCreatedData'];

export type BookingPriceBreakdown = BookingCreatedData['priceBreakdown'];
export type BookingIdentity = Pick<BookingCreatedData, 'bookingId' | 'pnrCode'>;

export type BookingContact = BookingCreateRequest['contact'];
export type BookingPassenger = BookingCreateRequest['passengers'][number];
export type BookingSeatSelection = NonNullable<BookingCreateRequest['seatSelections']>[number];
export type BookingAncillarySelection = NonNullable<BookingCreateRequest['ancillaries']>[number];

export interface BookingSearchCriteria {
  tripType: BookingSearchRequest['tripType'];
  segments: BookingSearchRequest['segments'];
  passengers: BookingSearchRequest['passengers'];
  cabinClass: BookingSearchRequest['cabinClass'];
}

export interface BookingStoreData {
  searchCriteria: BookingSearchCriteria | null;
  itinerary: BookingRepriceData | null;
  repriceToken: string | null;
  serverClockOffsetMs: number;
  contact: BookingContact | null;
  passengers: BookingPassenger[];
  seatSelections: BookingSeatSelection[];
  ancillaries: BookingAncillarySelection[];
  seatQuoteTotal: number | null;
  ancillaryQuoteTotal: number | null;
  promoCode: string | null;
  sessionId: string | null;
  bookingCreated: BookingCreatedData | null;
}

export interface BookingStoreState extends BookingStoreData {
  setSearchCriteria: (criteria: BookingSearchCriteria | null) => void;
  setRepriceResult: (data: BookingRepriceData, serverTimestamp?: string | number | Date) => void;
  setRepriceToken: (token: string | null) => void;
  setServerClockOffsetMs: (offsetMs: number) => void;
  setContact: (contact: BookingContact | null) => void;
  setPassengers: (passengers: BookingPassenger[]) => void;
  upsertPassenger: (passenger: BookingPassenger) => void;
  setSeatSelections: (seatSelections: BookingSeatSelection[], quotedTotal?: number) => void;
  setAncillaries: (ancillaries: BookingAncillarySelection[], quotedTotal?: number) => void;
  updateBookingPriceBreakdown: (
    identity: BookingIdentity,
    priceBreakdown: BookingPriceBreakdown,
  ) => void;
  setPromoCode: (promoCode: string | null) => void;
  setSessionId: (sessionId: string | null) => void;
  setBookingCreated: (
    booking: BookingCreatedData | null,
    serverTimestamp?: string | number | Date,
  ) => void;
  resetBooking: () => void;
}

export const BOOKING_STORAGE_KEY = 'fbs-booking-store';

const initialBookingState: BookingStoreData = {
  searchCriteria: null,
  itinerary: null,
  repriceToken: null,
  serverClockOffsetMs: 0,
  contact: null,
  passengers: [],
  seatSelections: [],
  ancillaries: [],
  seatQuoteTotal: null,
  ancillaryQuoteTotal: null,
  promoCode: null,
  sessionId: null,
  bookingCreated: null,
};

function selectionQuote(count: number, amount?: number): number | null {
  if (count === 0) return null;
  return amount !== undefined && Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

export const useBookingStore = create<BookingStoreState>()(
  persist(
    (set) => ({
      ...initialBookingState,
      setSearchCriteria: (searchCriteria) => set({ searchCriteria }),
      setRepriceResult: (data, serverTimestamp) =>
        set((state) => {
          const prevIds =
            state.itinerary?.segments.map((s) => `${s.flightId}:${s.fareClassId}`).join(',') ?? '';
          const nextIds = data.segments.map((s) => `${s.flightId}:${s.fareClassId}`).join(',');
          const itineraryChanged = prevIds !== '' && prevIds !== nextIds;
          const startsNewFlow =
            itineraryChanged || state.itinerary?.repriceToken !== data.repriceToken;

          return {
            itinerary: data,
            seatQuoteTotal: startsNewFlow ? null : state.seatQuoteTotal,
            ancillaryQuoteTotal: startsNewFlow ? null : state.ancillaryQuoteTotal,
            repriceToken: data.repriceToken,
            serverClockOffsetMs:
              serverTimestamp !== undefined
                ? calcServerClockOffset(serverTimestamp)
                : state.serverClockOffsetMs,
            seatSelections: itineraryChanged ? [] : state.seatSelections,
            ancillaries: itineraryChanged ? [] : state.ancillaries,
            bookingCreated: startsNewFlow ? null : state.bookingCreated,
            promoCode: startsNewFlow ? null : state.promoCode,
          };
        }),
      setRepriceToken: (repriceToken) => set({ repriceToken }),
      setServerClockOffsetMs: (serverClockOffsetMs) => set({ serverClockOffsetMs }),
      setContact: (contact) => set({ contact }),
      setPassengers: (passengers) => set({ passengers }),
      upsertPassenger: (passenger) =>
        set((state) => {
          const idx = state.passengers.findIndex((p) => p.tempId === passenger.tempId);
          if (idx === -1) {
            return { passengers: [...state.passengers, passenger] };
          }
          const updated = [...state.passengers];
          updated[idx] = passenger;
          return { passengers: updated };
        }),
      setSeatSelections: (seatSelections, quotedTotal) =>
        set({
          seatSelections,
          seatQuoteTotal: selectionQuote(seatSelections.length, quotedTotal),
        }),
      setAncillaries: (ancillaries, quotedTotal) =>
        set({
          ancillaries,
          ancillaryQuoteTotal: selectionQuote(ancillaries.length, quotedTotal),
        }),
      updateBookingPriceBreakdown: ({ bookingId, pnrCode }, priceBreakdown) =>
        set((state) => {
          const booking = state.bookingCreated;
          if (!booking || booking.bookingId !== bookingId || booking.pnrCode !== pnrCode) {
            return state;
          }
          return { bookingCreated: { ...booking, priceBreakdown } };
        }),
      setPromoCode: (promoCode) => set({ promoCode }),
      setSessionId: (sessionId) => set({ sessionId }),
      setBookingCreated: (bookingCreated, serverTimestamp) =>
        set((state) => ({
          bookingCreated,
          serverClockOffsetMs:
            serverTimestamp !== undefined
              ? calcServerClockOffset(serverTimestamp)
              : state.serverClockOffsetMs,
        })),
      resetBooking: () => set({ ...initialBookingState }),
    }),
    {
      name: BOOKING_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state): BookingStoreData => ({
        searchCriteria: state.searchCriteria,
        itinerary: state.itinerary,
        repriceToken: state.repriceToken,
        serverClockOffsetMs: state.serverClockOffsetMs,
        contact: state.contact,
        passengers: state.passengers,
        seatSelections: state.seatSelections,
        ancillaries: state.ancillaries,
        seatQuoteTotal: state.seatQuoteTotal,
        ancillaryQuoteTotal: state.ancillaryQuoteTotal,
        promoCode: state.promoCode,
        sessionId: state.sessionId,
        bookingCreated: state.bookingCreated,
      }),
    },
  ),
);
