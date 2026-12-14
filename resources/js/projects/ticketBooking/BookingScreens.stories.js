/* eslint-disable import/no-extraneous-dependencies */
import '../../../../stories/bootstrap';
import SessionSelectScreen from './sessionSelect/SessionSelectScreen.vue';
import SeatMapScreen from './seatMap/SeatMapScreen.vue';
import CheckoutScreen from './checkout/CheckoutScreen.vue';
import ConfirmationScreen from './confirmation/ConfirmationScreen.vue';

export default {
  title: 'Projects/Ticket Booking/Reservation screens',
};

export const Step1SessionAndTickets = {
  name: '1 · Session & ticket count',
  render: () => ({
    components: { SessionSelectScreen },
    data() {
      return {
        booking: { sessionId: 'premiere-7pm', ticketCount: 2 },
      };
    },
    template: '<session-select-screen v-model="booking" />',
  }),
};

export const Step2SeatMap = {
  name: '2 · Seat map',
  render: () => ({
    components: { SeatMapScreen },
    data() {
      return {
        booking: {
          sessionId: 'premiere-7pm',
          ticketCount: 2,
          selectedSeats: ['D6', 'D7'],
        },
      };
    },
    template: '<seat-map-screen v-model="booking" />',
  }),
};

export const Step2SeatMapEmpty = {
  name: '2 · Seat map (nothing selected)',
  render: () => ({
    components: { SeatMapScreen },
    data() {
      return {
        booking: {
          sessionId: 'premiere-1030pm',
          ticketCount: 3,
          selectedSeats: [],
        },
      };
    },
    template: '<seat-map-screen v-model="booking" />',
  }),
};

export const Step3Checkout = {
  name: '3 · Checkout',
  render: () => ({
    components: { CheckoutScreen },
    data() {
      return {
        checkout: {
          sessionId: 'premiere-7pm',
          selectedSeats: ['D6', 'D7'],
          customerName: 'Tony Stark',
          customerEmail: 'fan@marvel.example',
        },
      };
    },
    template: '<checkout-screen v-model="checkout" />',
  }),
};

export const Step4Confirmation = {
  name: '4 · Booking confirmation',
  render: () => ({
    components: { ConfirmationScreen },
    data() {
      return {
        booking: {
          bookingReference: 'AVD-20261214-7F3A',
          sessionId: 'premiere-7pm',
          selectedSeats: ['D6', 'D7'],
          customerName: 'Tony Stark',
          customerEmail: 'fan@marvel.example',
          grandTotal: '51.50',
        },
      };
    },
    template: '<confirmation-screen v-model="booking" />',
  }),
};
