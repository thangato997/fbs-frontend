import { BookingHistoryCard } from './components/BookingHistoryCard';
import { ProfileCard } from './components/ProfileCard';
import { SavedPassengersCard } from './components/SavedPassengersCard';

export function MemberProfilePage() {
  return (
    <div className="flex flex-col gap-5">
      <ProfileCard />
      <div id="saved-passengers">
        <SavedPassengersCard />
      </div>
    </div>
  );
}

export function MemberBookingsPage() {
  return <BookingHistoryCard />;
}
