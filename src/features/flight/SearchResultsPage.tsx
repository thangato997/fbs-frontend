import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertCircle, SearchX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import {
  FareFamilyDrawer,
  type FareFamilyLegSelection,
  type FareFamilyProceedPayload,
} from '@/features/booking';
import { useBookingStore, type BookingSearchCriteria } from '@/stores/useBookingStore';
import {
  searchFlights,
  type FlightItineraryCard,
  type FlightSearchFilterAggregations,
  type FlightSortBy,
} from './api';
import { CompactSearchBar } from './components/CompactSearchBar';
import { FlightCard } from './components/FlightCard';
import { FlightCardSkeleton } from './components/FlightCardSkeleton';
import { FlightFilterSidebar } from './components/FlightFilterSidebar';
import { SearchWidget } from './components/SearchWidget';
import { SelectedOutboundBanner } from './components/SelectedOutboundBanner';
import { SortBar } from './components/SortBar';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import {
  applyFlightFiltersAndSort,
  buildAcceptedRepriceData,
  buildFlightSearchRequest,
  countActiveFilters,
  DEFAULT_FLIGHT_FILTERS,
  type FlightFilterState,
} from './searchFilters';
import { buildSearchQueryParams, parseSearchQueryParams } from './searchParams';

const PRICE_FILTER_DEBOUNCE_MS = 150;

function hasAnyApiFilter(filters: FlightFilterState): boolean {
  return (
    filters.stops.length > 0 ||
    filters.airlineCodes.length > 0 ||
    filters.departureTimeSlots.length > 0 ||
    filters.priceRange !== null
  );
}

interface SearchResultsSessionProps {
  criteria: BookingSearchCriteria;
  searchKey: string;
}

function SearchResultsSession({ criteria, searchKey }: SearchResultsSessionProps) {
  const { t, i18n } = useTranslation('flight');
  const navigate = useNavigate();

  const [filters, setFilters] = useState<FlightFilterState>(DEFAULT_FLIGHT_FILTERS);
  const [sortBy, setSortBy] = useState<FlightSortBy>('PRICE_ASC');
  const [activeLegIndex, setActiveLegIndex] = useState<0 | 1>(0);
  const [selectedOutbound, setSelectedOutbound] = useState<FareFamilyLegSelection | null>(null);
  const [drawerItinerary, setDrawerItinerary] = useState<FlightItineraryCard | null>(null);
  const [isEditingSearch, setIsEditingSearch] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [capturedBaseline, setCapturedBaseline] = useState<{
    language: string;
    aggregations: FlightSearchFilterAggregations | null;
    originCityName?: string;
    destinationCityName?: string;
  } | null>(null);

  const activeBaseline = capturedBaseline?.language === i18n.language ? capturedBaseline : null;

  // Debounce priceRange slider updates for backend requests while client-side
  // filtering stays instantaneous.
  const debouncedPriceRange = useDebouncedValue(filters.priceRange, PRICE_FILTER_DEBOUNCE_MS);

  const apiFilters = useMemo<FlightFilterState>(
    () => ({
      ...filters,
      priceRange: debouncedPriceRange,
    }),
    [filters, debouncedPriceRange],
  );

  const requestBody = useMemo(
    () => buildFlightSearchRequest(criteria, apiFilters, sortBy),
    [criteria, apiFilters, sortBy],
  );

  const { data, isPending, isPlaceholderData, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['flights', 'search', searchKey, requestBody, i18n.language],
    queryFn: ({ signal }) => searchFlights(requestBody, signal),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const isResultsLoading = isPending || isPlaceholderData || isFetching;
  const isInitialFilterLoading = isPending && !activeBaseline?.aggregations;

  const isRequestUnfiltered = !hasAnyApiFilter(apiFilters);
  const aggregations =
    (isRequestUnfiltered && !isPlaceholderData ? data?.filterAggregations : null) ??
    activeBaseline?.aggregations ??
    data?.filterAggregations ??
    null;

  const isRoundTrip = criteria.tripType === 'ROUND_TRIP';
  const outboundSeg = criteria.segments[0];
  const inboundSeg = criteria.segments[1];

  const activeSegmentResult =
    data?.segmentResults.find((segment) => segment.segmentIndex === activeLegIndex) ??
    data?.segmentResults[activeLegIndex];

  const visibleFlights = useMemo(
    () => applyFlightFiltersAndSort(activeSegmentResult?.flights ?? [], filters, sortBy),
    [activeSegmentResult, filters, sortBy],
  );

  const requiredSeats = criteria.passengers.adult + criteria.passengers.child;
  const activeFilterCount = countActiveFilters(filters, aggregations?.priceRange);

  const outboundFirstFlight = data?.segmentResults.find((segment) => segment.segmentIndex === 0)
    ?.flights[0];
  const originCityName = activeBaseline?.originCityName ?? outboundFirstFlight?.departure.cityName;
  const destinationCityName =
    activeBaseline?.destinationCityName ?? outboundFirstFlight?.arrival.cityName;

  const captureBaselineIfNeeded = () => {
    if (isPlaceholderData) {
      return;
    }
    const nextAggregations =
      activeBaseline?.aggregations ??
      (isRequestUnfiltered && data?.filterAggregations ? data.filterAggregations : null);
    const nextOriginCityName =
      activeBaseline?.originCityName ?? outboundFirstFlight?.departure.cityName;
    const nextDestinationCityName =
      activeBaseline?.destinationCityName ?? outboundFirstFlight?.arrival.cityName;

    if (!nextAggregations && !nextOriginCityName && !nextDestinationCityName) {
      return;
    }

    if (
      !activeBaseline ||
      activeBaseline.aggregations !== nextAggregations ||
      activeBaseline.originCityName !== nextOriginCityName ||
      activeBaseline.destinationCityName !== nextDestinationCityName
    ) {
      setCapturedBaseline({
        language: i18n.language,
        aggregations: nextAggregations,
        originCityName: nextOriginCityName,
        destinationCityName: nextDestinationCityName,
      });
    }
  };

  const handleFiltersChange = (nextFilters: FlightFilterState) => {
    captureBaselineIfNeeded();
    setFilters(nextFilters);
  };

  const handleSortChange = (nextSort: FlightSortBy) => {
    captureBaselineIfNeeded();
    setSortBy(nextSort);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FLIGHT_FILTERS);
  };

  const handleChangeOutbound = () => {
    setActiveLegIndex(0);
    setSelectedOutbound(null);
    setDrawerItinerary(null);
    setFilters(DEFAULT_FLIGHT_FILTERS);
  };

  const handleSelectOutboundFare = (selection: FareFamilyLegSelection) => {
    setSelectedOutbound(selection);
    setActiveLegIndex(1);
    setFilters(DEFAULT_FLIGHT_FILTERS);
    setDrawerItinerary(null);
  };

  const handleProceedToBooking = (payload: FareFamilyProceedPayload) => {
    const store = useBookingStore.getState();
    store.setSearchCriteria(criteria);
    if (payload.repriceData) {
      store.setRepriceResult(payload.repriceData, payload.serverTimestamp);
    } else {
      store.setRepriceResult(
        buildAcceptedRepriceData(payload),
        payload.acceptedPriceChange.serverTimestamp,
      );
    }
    void navigate('/booking/passengers');
  };

  const handleChooseAnotherFlight = () => {
    setDrawerItinerary(null);
    void refetch();
  };

  const isSelectingOutbound = isRoundTrip && activeLegIndex === 0;

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">{t('searchPage.title')}</h1>

      <CompactSearchBar
        criteria={criteria}
        originCityName={originCityName}
        destinationCityName={destinationCityName}
        isEditing={isEditingSearch}
        onToggleEdit={setIsEditingSearch}
        searchKey={searchKey}
      />

      {isRoundTrip && outboundSeg ? (
        <SelectedOutboundBanner
          activeLegIndex={activeLegIndex}
          outboundOrigin={outboundSeg.origin}
          outboundDestination={outboundSeg.destination}
          selectedOutbound={selectedOutbound}
          onChangeOutbound={handleChangeOutbound}
        />
      ) : null}

      {isRoundTrip && activeLegIndex === 1 && inboundSeg ? (
        <h2 className="text-headline font-bold text-text-primary">
          {t('results.roundTrip.returnLegHeading', {
            origin: inboundSeg.origin,
            destination: inboundSeg.destination,
          })}
        </h2>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[242px_minmax(0,1fr)]">
        {/* Desktop Filter Sidebar — always mounted so only the results list reloads */}
        <aside className="hidden lg:block" aria-label={t('results.filters.title')}>
          <FlightFilterSidebar
            aggregations={aggregations}
            filters={filters}
            onChange={handleFiltersChange}
            onReset={handleResetFilters}
            isInitialLoading={isInitialFilterLoading}
            idPrefix="desktop-filter"
          />
        </aside>

        {/* Results Column */}
        <section className="flex min-w-0 flex-col gap-4">
          <SortBar
            sortBy={sortBy}
            onSortChange={handleSortChange}
            activeFilterCount={activeFilterCount}
            onOpenMobileFilters={() => setMobileFiltersOpen(true)}
          />

          {!isResultsLoading && !isError ? (
            <p className="text-small font-medium text-text-secondary" aria-live="polite">
              {t('results.sort.resultCount', { count: visibleFlights.length })}
            </p>
          ) : null}

          {isResultsLoading ? (
            <FlightCardSkeleton count={5} />
          ) : isError ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-xl border border-semantic-danger/40 bg-surface p-8 text-center shadow-card"
            >
              <AlertCircle className="size-10 text-semantic-danger" aria-hidden="true" />
              <h2 className="text-h3 font-bold text-text-primary">
                {t('results.states.errorTitle')}
              </h2>
              <p className="max-w-md text-body text-text-secondary">
                {error instanceof Error && error.message.trim()
                  ? error.message
                  : t('results.states.errorDescription')}
              </p>
              <Button type="button" variant="outline" onClick={() => void refetch()}>
                {t('results.states.retry')}
              </Button>
            </div>
          ) : visibleFlights.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface p-8 text-center shadow-card">
              <SearchX className="size-10 text-text-muted" aria-hidden="true" />
              <h2 className="text-h3 font-bold text-text-primary">
                {activeFilterCount > 0
                  ? t('results.states.emptyFilteredTitle')
                  : t('results.states.emptyTitle')}
              </h2>
              <p className="max-w-md text-body text-text-secondary">
                {activeFilterCount > 0
                  ? t('results.states.emptyFilteredDescription')
                  : t('results.states.emptyDescription')}
              </p>
              {activeFilterCount > 0 ? (
                <Button type="button" variant="accent" onClick={handleResetFilters}>
                  {t('results.states.clearFilters')}
                </Button>
              ) : (
                <Button type="button" variant="accent" onClick={() => setIsEditingSearch(true)}>
                  {t('results.compactBar.editSearch')}
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {visibleFlights.map((flight) => (
                <FlightCard
                  key={flight.itineraryId}
                  itinerary={flight}
                  requiredSeats={requiredSeats}
                  onSelect={(itinerary) => setDrawerItinerary(itinerary)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Mobile Filter Drawer */}
      <Drawer
        open={mobileFiltersOpen}
        onOpenChange={setMobileFiltersOpen}
        side="left"
        title={t('results.filters.mobileDrawerTitle')}
        description={t('results.filters.mobileDrawerDescription')}
        footer={
          <Button
            type="button"
            variant="accent"
            className="w-full"
            onClick={() => setMobileFiltersOpen(false)}
          >
            {t('results.filters.applyMobile', { count: visibleFlights.length })}
          </Button>
        }
      >
        <FlightFilterSidebar
          embedded
          aggregations={aggregations}
          filters={filters}
          onChange={handleFiltersChange}
          onReset={handleResetFilters}
          isInitialLoading={isInitialFilterLoading}
          idPrefix="mobile-filter"
        />
      </Drawer>

      {/* SCR-03 Fare Family Drawer */}
      <FareFamilyDrawer
        open={drawerItinerary !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDrawerItinerary(null);
          }
        }}
        itinerary={drawerItinerary}
        passengers={criteria.passengers}
        mode={isSelectingOutbound ? 'select' : 'reprice'}
        confirmLabel={
          isSelectingOutbound ? t('results.roundTrip.selectOutboundConfirm') : undefined
        }
        additionalLegs={!isSelectingOutbound && selectedOutbound ? [selectedOutbound] : undefined}
        onSelectFare={handleSelectOutboundFare}
        onProceedToBooking={handleProceedToBooking}
        onChooseAnotherFlight={handleChooseAnotherFlight}
      />
    </div>
  );
}

export function SearchResultsPage() {
  const { t } = useTranslation('flight');
  const [searchParams, setSearchParams] = useSearchParams();
  const storedCriteria = useBookingStore((state) => state.searchCriteria);

  const hasQueryParams = searchParams.toString().length > 0;
  const parsedFromUrl = useMemo(() => parseSearchQueryParams(searchParams), [searchParams]);

  useEffect(() => {
    if (!hasQueryParams && storedCriteria) {
      const params = buildSearchQueryParams(storedCriteria);
      if (params.toString().length > 0) {
        setSearchParams(params, { replace: true });
      }
    }
  }, [hasQueryParams, storedCriteria, setSearchParams]);

  const effectiveCriteria = parsedFromUrl ?? (!hasQueryParams ? storedCriteria : null);

  if (!effectiveCriteria) {
    return (
      <div className="flex flex-col gap-6">
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-semantic-warning/40 bg-surface p-6 shadow-card sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <h1 className="text-h2 font-bold text-text-primary">
              {t('results.states.invalidTitle')}
            </h1>
            <p className="text-body text-text-secondary">
              {t('results.states.invalidDescription')}
            </p>
          </div>
          <Button asChild variant="outline" className="shrink-0">
            <Link to="/">{t('results.states.backHome')}</Link>
          </Button>
        </div>

        <SearchWidget />
      </div>
    );
  }

  const searchKey = buildSearchQueryParams(effectiveCriteria).toString();

  return (
    <SearchResultsSession key={searchKey} criteria={effectiveCriteria} searchKey={searchKey} />
  );
}
