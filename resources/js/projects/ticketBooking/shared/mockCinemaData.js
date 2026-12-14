// eslint-disable-next-line import/no-unresolved
import posterUrl from './avengerDoms.jpeg?inline';

export const MOVIE = {
  title: 'Avengers: Doomsday',
  tagline: 'World premiere — reserved seating',
  rating: 'PG-13',
  runtime: '2h 48m',
  posterUrl,
};

export const SESSIONS = [
  {
    id: 'premiere-7pm', label: 'Premiere · 7:00 PM', hall: 'IMAX 1', price: 24.5, format: 'IMAX 3D',
  },
  {
    id: 'premiere-1030pm', label: 'Late premiere · 10:30 PM', hall: 'IMAX 1', price: 22.0, format: 'IMAX 3D',
  },
  {
    id: 'nextday-2pm', label: 'Friday · 2:00 PM', hall: 'Dolby 4', price: 18.5, format: 'Dolby Atmos',
  },
];

/** Rows A–H, seats 1–10; X = occupied */
export const OCCUPIED_SEATS = new Set([
  'A3', 'A4', 'B5', 'B6', 'C2', 'C7', 'D4', 'D5', 'E8', 'F1', 'F2', 'G9', 'G10', 'H5',
]);

export const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const SEATS_PER_ROW = 10;

export function seatPriceForSession(sessionId) {
  return SESSIONS.find((s) => s.id === sessionId)?.price ?? 20;
}
