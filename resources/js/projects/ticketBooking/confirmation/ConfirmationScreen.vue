<template>
  <div class="ticket-pass">
    <div class="ticket-pass__header">
      <img
        :src="posterUrl"
        :alt="movieTitle"
        class="ticket-pass__poster"
      >
      <div>
        <div class="ticket-pass__status">
          Booking Confirmed
        </div>
        <h2 class="ticket-pass__movie">
          {{ movieTitle }}
        </h2>
        <p class="ticket-pass__ref">
          Ref: <strong>{{ bookingReference }}</strong>
        </p>
      </div>
    </div>

    <div class="ticket-pass__details">
      <div>
        <span class="ticket-pass__label">Session</span>
        <span class="ticket-pass__value">{{ sessionLabel }}</span>
      </div>
      <div>
        <span class="ticket-pass__label">Seats</span>
        <span class="ticket-pass__value">{{ seatsLabel }}</span>
      </div>
      <div>
        <span class="ticket-pass__label">Guest</span>
        <span class="ticket-pass__value">{{ customerName }}</span>
      </div>
      <div>
        <span class="ticket-pass__label">Total Paid</span>
        <span class="ticket-pass__value ticket-pass__total">${{ grandTotal }}</span>
      </div>
    </div>

    <p class="ticket-pass__email">
      E-tickets sent to <strong>{{ customerEmail }}</strong>
    </p>

    <b-button
      variant="outline-light"
      block
      @click="onDone"
    >
      Done
    </b-button>
  </div>
</template>

<script>
import { MOVIE, SESSIONS } from '../shared/mockCinemaData';

export default {
  name: 'ConfirmationScreen',
  props: {
    value: {
      type: Object,
      default: () => ({}),
    },
    submit: {
      type: Function,
      default: null,
    },
  },
  computed: {
    movieTitle() {
      return MOVIE.title;
    },
    posterUrl() {
      return MOVIE.posterUrl;
    },
    bookingReference() {
      return this.value?.bookingReference || 'AVD-2026-0001';
    },
    sessionLabel() {
      const session = SESSIONS.find((s) => s.id === this.value?.sessionId) || SESSIONS[0];
      return `${session.label} (${session.hall})`;
    },
    seatsLabel() {
      const seats = this.value?.selectedSeats || [];
      return seats.length ? seats.join(', ') : '—';
    },
    customerName() {
      return this.value?.customerName || 'Guest';
    },
    customerEmail() {
      return this.value?.customerEmail || 'guest@example.com';
    },
    grandTotal() {
      return this.value?.grandTotal || '0.00';
    },
  },
  methods: {
    onDone() {
      if (typeof this.submit === 'function') {
        this.submit();
      }
    },
  },
};
</script>

<style scoped>
.ticket-pass {
  background: #0d1117;
  color: #f0f6fc;
  padding: 1.5rem;
  border-radius: 12px;
  max-width: 440px;
  border: 1px solid #30363d;
  font-family: system-ui, sans-serif;
}
.ticket-pass__header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.25rem;
}
.ticket-pass__poster {
  width: 68px;
  height: 100px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid #30363d;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55);
}
.ticket-pass__status {
  display: inline-block;
  background: #238636;
  color: #fff;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
  margin-bottom: 0.75rem;
}
.ticket-pass__movie {
  margin: 0 0 0.25rem;
  font-size: 1.4rem;
}
.ticket-pass__ref {
  margin: 0 0 1.25rem;
  color: #8b949e;
  font-size: 0.9rem;
}
.ticket-pass__details {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9rem;
  background: #161b22;
  padding: 1rem;
  border-radius: 10px;
  margin-bottom: 1rem;
}
.ticket-pass__label {
  display: block;
  font-size: 0.7rem;
  text-transform: uppercase;
  color: #8b949e;
}
.ticket-pass__value {
  font-weight: 600;
  font-size: 0.92rem;
}
.ticket-pass__total {
  color: #e50914;
}
.ticket-pass__email {
  font-size: 0.85rem;
  color: #8b949e;
  margin-bottom: 1.25rem;
}
</style>
