<template>
  <div class="cinema-booking">
    <header class="cinema-hero">
      <img
        :src="movie.posterUrl"
        :alt="movie.title"
        class="cinema-hero__poster"
      >
      <div>
        <div class="cinema-hero__badge">
          Premiere
        </div>
        <h1 class="cinema-hero__title">
          {{ movie.title }}
        </h1>
        <p class="cinema-hero__meta">
          {{ movie.rating }} · {{ movie.runtime }} · {{ movie.tagline }}
        </p>
      </div>
    </header>

    <section class="cinema-panel">
      <h2 class="cinema-panel__heading">
        Choose session
      </h2>
      <b-row>
        <b-col
          v-for="session in sessions"
          :key="session.id"
          cols="12"
          md="4"
          class="mb-3"
        >
          <button
            type="button"
            class="session-card"
            :class="{ 'session-card--active': sessionId === session.id }"
            @click="selectSession(session.id)"
          >
            <span class="session-card__format">{{ session.format }}</span>
            <span class="session-card__time">{{ session.label }}</span>
            <span class="session-card__hall">{{ session.hall }}</span>
            <span class="session-card__price">${{ session.price.toFixed(2) }} / ticket</span>
          </button>
        </b-col>
      </b-row>
    </section>

    <section class="cinema-panel">
      <h2 class="cinema-panel__heading">
        Number of tickets
      </h2>
      <input
        class="ticket-count__range"
        type="range"
        :min="minTickets"
        :max="maxTickets"
        :value="ticketCount"
        @input="onTicketCount($event.target.value)"
      >
      <div class="ticket-count__row">
        <div class="ticket-count__display">
          <strong>{{ ticketCount }}</strong>
          {{ ticketCount === 1 ? 'ticket' : 'tickets' }}
        </div>
        <div class="ticket-count__estimate">
          Est. ${{ estimatedTotal }}
        </div>
      </div>
    </section>

    <div class="cinema-actions">
      <b-button
        variant="danger"
        size="lg"
        @click="onContinue"
      >
        Select Seats →
      </b-button>
    </div>
  </div>
</template>

<script>
import { MOVIE, SESSIONS, seatPriceForSession } from '../shared/mockCinemaData';

export default {
  name: 'SessionSelectScreen',
  props: {
    value: {
      type: Object,
      default: () => ({}),
    },
    submit: {
      type: Function,
      default: null,
    },
    minTickets: { type: Number, default: 1 },
    maxTickets: { type: Number, default: 8 },
  },
  data() {
    return {
      movie: MOVIE,
      sessions: SESSIONS,
    };
  },
  computed: {
    sessionId() {
      return this.value?.sessionId || SESSIONS[0].id;
    },
    ticketCount() {
      const n = Number(this.value?.ticketCount);
      return Number.isFinite(n) && n >= this.minTickets ? n : 2;
    },
    estimatedTotal() {
      return (seatPriceForSession(this.sessionId) * this.ticketCount).toFixed(2);
    },
  },
  methods: {
    emitUpdate(patch) {
      this.$emit('input', {
        ...(this.value || {}),
        sessionId: this.sessionId,
        ticketCount: this.ticketCount,
        ...patch,
      });
    },
    selectSession(sessionId) {
      this.emitUpdate({ sessionId, selectedSeats: [] });
    },
    onTicketCount(raw) {
      this.emitUpdate({ ticketCount: Number(raw), selectedSeats: [] });
    },
    onContinue() {
      this.emitUpdate({});
      if (typeof this.submit === 'function') {
        this.submit();
      }
    },
  },
};
</script>

<style scoped>
.cinema-booking {
  --cinema-bg: #0d1117;
  --cinema-panel: #161b22;
  --cinema-accent: #e50914;
  --cinema-text: #f0f6fc;
  --cinema-muted: #8b949e;
  background: var(--cinema-bg);
  color: var(--cinema-text);
  padding: 1.5rem;
  border-radius: 12px;
  font-family: system-ui, -apple-system, sans-serif;
}
.cinema-hero {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  margin-bottom: 1.5rem;
  border-left: 4px solid var(--cinema-accent);
  padding-left: 1rem;
}
.cinema-hero__poster {
  width: 76px;
  height: 112px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid #30363d;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.6);
}
.cinema-hero__badge {
  display: inline-block;
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--cinema-accent);
  margin-bottom: 0.25rem;
}
.cinema-hero__title {
  font-size: 1.75rem;
  font-weight: 700;
  margin: 0 0 0.35rem;
}
.cinema-hero__meta {
  margin: 0;
  color: var(--cinema-muted);
  font-size: 0.9rem;
}
.cinema-panel {
  background: var(--cinema-panel);
  border-radius: 10px;
  padding: 1.25rem;
  margin-bottom: 1rem;
}
.cinema-panel__heading {
  font-size: 1rem;
  margin: 0 0 1rem;
  font-weight: 600;
}
.session-card {
  width: 100%;
  text-align: left;
  border: 2px solid #30363d;
  background: #0d1117;
  color: inherit;
  border-radius: 10px;
  padding: 1rem;
  cursor: pointer;
  transition: border-color 0.15s, transform 0.15s;
}
.session-card:hover {
  border-color: #484f58;
  transform: translateY(-2px);
}
.session-card--active {
  border-color: var(--cinema-accent);
  box-shadow: 0 0 0 1px var(--cinema-accent);
}
.session-card__format {
  display: block;
  font-size: 0.7rem;
  color: var(--cinema-accent);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.session-card__time {
  display: block;
  font-weight: 600;
  margin: 0.35rem 0;
}
.session-card__hall,
.session-card__price {
  display: block;
  font-size: 0.85rem;
  color: var(--cinema-muted);
}
.ticket-count__range {
  width: 100%;
  accent-color: var(--cinema-accent);
}
.ticket-count__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.75rem;
}
.ticket-count__display {
  font-size: 1.1rem;
}
.ticket-count__estimate {
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--cinema-accent);
}
.cinema-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 1rem;
}
</style>
