/* eslint-disable import/no-extraneous-dependencies */
import '../../../../stories/bootstrap';
import OperationsDashboardScreen from './operationsDashboard/OperationsDashboardScreen.vue';

export default {
  title: 'Projects/Ticket Booking/Operations Dashboard',
  component: OperationsDashboardScreen,
};

export const HighDemandAlert = {
  name: 'High demand (expansion alert)',
  render: () => ({
    components: { OperationsDashboardScreen },
    template: '<operations-dashboard-screen />',
  }),
};

export const NormalOperations = {
  name: 'Normal operations',
  render: () => ({
    components: { OperationsDashboardScreen },
    data() {
      return {
        snapshot: {
          salesVelocity: 18,
          pendingReservations: 3,
          failedPayments: 1,
          rooms: [
            {
              id: 'r1', hall: 'IMAX 1', showtime: 'Premiere · 7:00 PM', format: 'IMAX 3D', capacity: 80, sold: 44, revenue: 1078,
            },
            {
              id: 'r2', hall: 'IMAX 1', showtime: 'Late · 10:30 PM', format: 'IMAX 3D', capacity: 80, sold: 32, revenue: 704,
            },
            {
              id: 'r3', hall: 'Dolby 4', showtime: 'Friday · 2:00 PM', format: 'Dolby Atmos', capacity: 80, sold: 26, revenue: 481,
            },
          ],
        },
      };
    },
    template: '<operations-dashboard-screen :initial-snapshot="snapshot" />',
  }),
};

export const SoldOutPremiere = {
  name: 'Sold out premiere (critical)',
  render: () => ({
    components: { OperationsDashboardScreen },
    data() {
      return {
        snapshot: {
          salesVelocity: 94,
          pendingReservations: 19,
          failedPayments: 6,
          rooms: [
            {
              id: 'r1', hall: 'IMAX 1', showtime: 'Premiere · 7:00 PM', format: 'IMAX 3D', capacity: 80, sold: 80, revenue: 1960,
            },
            {
              id: 'r2', hall: 'IMAX 1', showtime: 'Late · 10:30 PM', format: 'IMAX 3D', capacity: 80, sold: 80, revenue: 1760,
            },
            {
              id: 'r3', hall: 'Dolby 5', showtime: 'Premiere · 8:00 PM', format: 'Dolby Atmos', capacity: 80, sold: 80, revenue: 1680,
            },
          ],
        },
      };
    },
    template: '<operations-dashboard-screen :initial-snapshot="snapshot" />',
  }),
};
