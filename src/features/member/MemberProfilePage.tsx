import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { BookingHistoryCard } from './components/BookingHistoryCard';
import { ProfileCard } from './components/ProfileCard';
import { SavedPassengersCard } from './components/SavedPassengersCard';

export function MemberProfilePage() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname !== '/member/saved-passengers') return;
    const section = document.getElementById('saved-passengers');
    section?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [pathname]);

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
