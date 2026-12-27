import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, type BlockerFunction } from 'react-router';
import { useAuthSessionStore } from '@/api/authSession';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { fetchSavedPassengers, memberQueryKeys } from '@/features/member';
import { useBookingStore } from '@/stores/useBookingStore';
import { advanceBookingWizard } from './bookingWizard';
import { ContactInfoCard } from './components/ContactInfoCard';
import { PassengerCard } from './components/PassengerCard';
import { OrderSummarySidebar } from './components/OrderSummarySidebar';
import { UnsavedChangesGuard } from './components/UnsavedChangesGuard';
import {
  buildInitialPassengerInfoValues,
  createPassengerInfoSchema,
  normalizeContactValues,
  toBookingPassengers,
  type PassengerCounts,
  type PassengerInfoFormValues,
} from './schemas';

const DRAFT_SAVE_DEBOUNCE_MS = 150;

function getTodayIsoDate(): string {
  const now = new Date();
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function resolveInitialCounts(): PassengerCounts {
  const state = useBookingStore.getState();
  const searchCounts = state.searchCriteria?.passengers;
  if (searchCounts) {
    return {
      adult: Math.max(1, searchCounts.adult ?? 1),
      child: Math.max(0, searchCounts.child ?? 0),
      infant: Math.max(0, searchCounts.infant ?? 0),
    };
  }

  if (state.passengers.length > 0) {
    const adult = state.passengers.filter((passenger) => passenger.type === 'ADT').length;
    const child = state.passengers.filter((passenger) => passenger.type === 'CHD').length;
    const infant = state.passengers.filter((passenger) => passenger.type === 'INF').length;
    return {
      adult: Math.max(1, adult),
      child,
      infant,
    };
  }

  return { adult: 1, child: 0, infant: 0 };
}

function countInitialPassengers(
  passengers: PassengerInfoFormValues['passengers'],
): PassengerCounts {
  return {
    adult: passengers.filter((passenger) => passenger.type === 'ADT').length,
    child: passengers.filter((passenger) => passenger.type === 'CHD').length,
    infant: passengers.filter((passenger) => passenger.type === 'INF').length,
  };
}

export function PassengerInfoPage() {
  const { t } = useTranslation('booking');
  const navigate = useNavigate();
  const accessToken = useAuthSessionStore((state) => state.accessToken);
  const authUser = useAuthSessionStore((state) => state.user);
  const isAuthenticated = Boolean(accessToken && authUser);
  const searchCriteria = useBookingStore((state) => state.searchCriteria);
  const itinerary = useBookingStore((state) => state.itinerary);

  const [initialValues] = useState<PassengerInfoFormValues>(() => {
    const state = useBookingStore.getState();
    const user = useAuthSessionStore.getState().user;
    return buildInitialPassengerInfoValues({
      contact: state.contact,
      storedPassengers: state.passengers,
      counts: resolveInitialCounts(),
      fallbackContact: {
        fullName: user?.fullName ?? '',
        email: user?.email ?? '',
        phone: user?.phone ?? '',
      },
    });
  });

  const counts = useMemo(
    () => countInitialPassengers(initialValues.passengers),
    [initialValues.passengers],
  );
  const isInternational = Boolean(itinerary?.isInternational);

  const segmentDepartureDates = useMemo(() => {
    const fromItinerary =
      itinerary?.segments
        .map((segment) => segment.departure.localDateTime)
        .filter((date): date is string => Boolean(date)) ?? [];
    if (fromItinerary.length > 0) {
      return fromItinerary;
    }

    const fromSearch =
      searchCriteria?.segments
        .map((segment) => segment.departDate)
        .filter((date): date is string => Boolean(date)) ?? [];
    return fromSearch.length > 0 ? fromSearch : [getTodayIsoDate()];
  }, [itinerary, searchCriteria]);

  const finalSegmentArrivalDate = useMemo(() => {
    const lastSegment = itinerary?.segments[itinerary.segments.length - 1];
    if (lastSegment?.arrival.localDateTime) {
      return lastSegment.arrival.localDateTime;
    }
    const lastSearchSegment = searchCriteria?.segments[searchCriteria.segments.length - 1];
    return (
      lastSearchSegment?.departDate ??
      segmentDepartureDates[segmentDepartureDates.length - 1] ??
      getTodayIsoDate()
    );
  }, [itinerary, searchCriteria, segmentDepartureDates]);

  const schema = useMemo(
    () =>
      createPassengerInfoSchema(t, {
        isInternational,
        segmentDepartureDates,
        finalSegmentArrivalDate,
      }),
    [t, isInternational, segmentDepartureDates, finalSegmentArrivalDate],
  );

  const {
    control,
    register,
    handleSubmit,
    trigger,
    setValue,
    subscribe,
    formState: { errors, isDirty },
  } = useForm<PassengerInfoFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: initialValues,
  });

  const savedPassengersQuery = useQuery({
    queryKey: memberQueryKeys.savedPassengers(authUser?.id ?? null),
    queryFn: fetchSavedPassengers,
    enabled: isAuthenticated,
  });

  const watchedPassengers = useWatch({
    control,
    name: 'passengers',
    defaultValue: initialValues.passengers,
  });

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingNextPath, setPendingNextPath] = useState<string | null>(null);

  const shouldBlockNavigation = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) => {
      if (!isDirty || pendingNextPath) {
        return false;
      }
      return (
        currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search ||
        currentLocation.hash !== nextLocation.hash
      );
    },
    [isDirty, pendingNextPath],
  );

  // Navigate only after React has committed the updated blocker (pendingNextPath),
  // so a successful submit never triggers the unsaved-changes confirmation.
  useEffect(() => {
    if (!pendingNextPath) {
      return;
    }
    void navigate(pendingNextPath);
  }, [pendingNextPath, navigate]);

  // Persist draft to sessionStorage through the booking store, debounced to
  // avoid writing on every keystroke. Pending changes are flushed on unmount.
  useEffect(() => {
    const saveDraft = (values: PassengerInfoFormValues) => {
      const state = useBookingStore.getState();
      state.setContact(normalizeContactValues(values.contact));
      state.setPassengers(toBookingPassengers(values.passengers, isInternational));
    };

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingValues: PassengerInfoFormValues | null = null;

    const unsubscribe = subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        setSubmitAttempted(false);
        pendingValues = values;
        if (saveTimer !== null) {
          clearTimeout(saveTimer);
        }
        saveTimer = setTimeout(() => {
          saveTimer = null;
          if (pendingValues) {
            saveDraft(pendingValues);
            pendingValues = null;
          }
        }, DRAFT_SAVE_DEBOUNCE_MS);
      },
    });

    return () => {
      unsubscribe();
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
      }
      if (pendingValues) {
        saveDraft(pendingValues);
      }
    };
  }, [subscribe, isInternational]);

  const onSubmit = (values: PassengerInfoFormValues) => {
    const nextPath = advanceBookingWizard('SCR-04');
    if (!nextPath) {
      setSubmitError(t('passengerForm.validation.noNextStep'));
      return;
    }

    const state = useBookingStore.getState();
    state.setContact(normalizeContactValues(values.contact));
    state.setPassengers(toBookingPassengers(values.passengers, isInternational));
    setPendingNextPath(nextPath);
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit, () => setSubmitAttempted(true))}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-brand-primary/20 bg-brand-primary-light px-3 py-2 text-small text-brand-navy">
        <span className="inline-flex items-center gap-1.5">
          <Save className="size-4 shrink-0" aria-hidden="true" />
          {t('passengerForm.draftNotice')}
        </span>
        <Badge variant="default">
          SCR-04 ·{' '}
          {isInternational
            ? t('passengerForm.internationalBadge')
            : t('passengerForm.domesticBadge')}
        </Badge>
      </div>

      {submitAttempted ? (
        <div
          role="alert"
          className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
        >
          {t('passengerForm.errorSummary')}
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2 text-small font-medium text-semantic-danger-foreground"
        >
          {submitError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <ContactInfoCard register={register} errors={errors} />

          <section
            aria-label={t('passengerForm.passengers.sectionTitle')}
            className="flex flex-col gap-4"
          >
            {isAuthenticated && savedPassengersQuery.isError ? (
              <div className="flex flex-col items-start gap-2 rounded-md border border-semantic-danger/40 bg-semantic-danger/10 px-3 py-2">
                <p role="alert" className="text-small font-medium text-semantic-danger-foreground">
                  {t('passengerForm.passengers.quickSelectLoadError')}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void savedPassengersQuery.refetch()}
                >
                  {t('passengerForm.passengers.quickSelectRetry')}
                </Button>
              </div>
            ) : null}
            {initialValues.passengers.map((passenger, index) => (
              <PassengerCard
                key={passenger.tempId}
                index={index}
                type={passenger.type}
                control={control}
                trigger={trigger}
                setValue={setValue}
                allPassengers={watchedPassengers ?? initialValues.passengers}
                isInternational={isInternational}
                showSaveToProfile={isAuthenticated}
                showQuickSelect={isAuthenticated}
                segmentDepartureDates={segmentDepartureDates}
                savedPassengers={
                  isAuthenticated && savedPassengersQuery.isSuccess
                    ? savedPassengersQuery.data
                    : undefined
                }
              />
            ))}
          </section>
        </div>

        <OrderSummarySidebar counts={counts}>
          <div className="flex flex-col gap-2">
            <Button type="submit" variant="accent" size="lg" className="w-full">
              {t('passengerForm.actions.continue')}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void navigate('/flights')}
            >
              {t('passengerForm.actions.back')}
            </Button>
          </div>
          <p className="text-center text-small text-text-muted">
            {t('passengerForm.summary.priceNote')}
          </p>
        </OrderSummarySidebar>
      </div>

      <UnsavedChangesGuard when={isDirty && !pendingNextPath} shouldBlock={shouldBlockNavigation} />
    </form>
  );
}
