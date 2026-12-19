import { useLocation } from 'react-router';
import { BookingHistoryCard } from './components/BookingHistoryCard';
import { ProfileCard } from './components/ProfileCard';
import { SavedPassengersCard } from './components/SavedPassengersCard';

export function MemberProfilePage() {
  const { pathname } = useLocation();
  const isSavedPassengersRoute = pathname === '/member/saved-passengers';

  return (
    <div className="flex flex-col gap-5">
      {!isSavedPassengersRoute ? <ProfileCard /> : null}
      <div id="saved-passengers">
        <SavedPassengersCard />
      </div>
    </div>
  );
}

export function MemberBookingsPage() {
  return <BookingHistoryCard />;
}
