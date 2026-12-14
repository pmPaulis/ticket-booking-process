<template>
  <div class="checkout">
    <h2 class="checkout__title">
      Complete your booking
    </h2>

    <div class="checkout__card">
      <img
        :src="summary.posterUrl"
        :alt="summary.movieTitle"
        class="checkout__poster"
      >
      <div>
        <h3 class="checkout__movie">
          {{ summary.movieTitle }}
        </h3>
        <p class="checkout__session">
          {{ summary.sessionLabel }} · {{ summary.hall }}
        </p>
        <p class="checkout__seats">
          Seats: {{ summary.seats.join(', ') || '—' }}
        </p>
      </div>
    </div>

    <table class="checkout__table">
      <tbody>
        <tr>
          <td>Tickets ({{ summary.seats.length }})</td>
          <td>${{ lineTickets }}</td>
        </tr>
        <tr>
          <td>Booking fee</td>
          <td>${{ bookingFee }}</td>
        </tr>
        <tr class="checkout__total-row">
          <td>Total</td>
          <td>${{ grandTotal }}</td>
        </tr>
      </tbody>
    </table>

    <b-form @submit.prevent="onPay">
      <b-form-group label="Customer name">
        <b-form-input
          v-model="customerName"
          type="text"
          required
          placeholder="Tony Stark"
        />
      </b-form-group>
      <b-form-group label="Email for e-tickets">
        <b-form-input
          v-model="customerEmail"
          type="email"
          required
          placeholder="you@example.com"
        />
      </b-form-group>
      <b-button
        variant="danger"
        block
        size="lg"
        type="submit"
        :disabled="!canPay"
      >
        Pay ${{ grandTotal }}
      </b-button>
    </b-form>
  </div>
</template>

<script>
import { MOVIE, SESSIONS, seatPriceForSession } from '../shared/mockCinemaData';

export default {
  name: 'CheckoutScreen',
  props: {
    value: {
      type: Object,
      default: () => ({
        sessionId: 'premiere-7pm',
        selectedSeats: ['D6', 'D7'],
        customerName: '',
        customerEmail: '',
      }),
    },
    submit: {
      type: Function,
      default: null,
    },
  },
  data() {
    return {
      customerName: this.value?.customerName || '',
      customerEmail: this.value?.customerEmail || this.value?.email || '',
    };
  },
  computed: {
    summary() {
      const session = SESSIONS.find((s) => s.id === this.value?.sessionId) || SESSIONS[0];
      const seats = this.value?.selectedSeats || this.value?.seats || [];
      return {
        movieTitle: MOVIE.title,
        posterUrl: MOVIE.posterUrl,
        sessionLabel: session.label,
        hall: session.hall,
        seats,
        unitPrice: seatPriceForSession(session.id),
      };
    },
    lineTickets() {
      const n = this.summary.seats.length;
      return (n * this.summary.unitPrice).toFixed(2);
    },
    bookingFee() {
      return this.summary.seats.length ? '2.50' : '0.00';
    },
    grandTotal() {
      if (!this.summary.seats.length) return '0.00';
      return (Number(this.lineTickets) + Number(this.bookingFee)).toFixed(2);
    },
    canPay() {
      return (
        this.summary.seats.length > 0
        && this.customerName.trim().length > 0
        && this.customerEmail.includes('@')
      );
    },
  },
  methods: {
    onPay() {
      this.$emit('input', {
        ...(this.value || {}),
        customerName: this.customerName.trim(),
        customerEmail: this.customerEmail.trim(),
        paid: true,
        grandTotal: this.grandTotal,
      });
      this.$emit('paid', { total: this.grandTotal, email: this.customerEmail.trim() });
      if (typeof this.submit === 'function') {
        this.submit();
      }
    },
  },
};
</script>

<style scoped>
.checkout {
  --cinema-bg: #0d1117;
  --cinema-panel: #161b22;
  --cinema-accent: #e50914;
  --cinema-text: #f0f6fc;
  --cinema-muted: #8b949e;
  background: var(--cinema-bg);
  color: var(--cinema-text);
  padding: 1.5rem;
  border-radius: 12px;
  max-width: 440px;
  font-family: system-ui, sans-serif;
}
.checkout__title {
  font-size: 1.15rem;
  margin: 0 0 1rem;
}
.checkout__card {
  display: flex;
  gap: 1rem;
  background: var(--cinema-panel);
  border-radius: 10px;
  padding: 1rem;
  margin-bottom: 1rem;
}
.checkout__poster {
  width: 78px;
  height: 116px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55);
  border: 1px solid #30363d;
}
.checkout__movie {
  margin: 0 0 0.35rem;
  font-size: 1rem;
}
.checkout__session,
.checkout__seats {
  margin: 0 0 0.25rem;
  font-size: 0.85rem;
  color: var(--cinema-muted);
}
.checkout__table {
  width: 100%;
  margin-bottom: 1.25rem;
  font-size: 0.9rem;
}
.checkout__table td:last-child {
  text-align: right;
}
.checkout__total-row {
  font-weight: 700;
  font-size: 1.05rem;
  color: var(--cinema-accent);
}
</style>
