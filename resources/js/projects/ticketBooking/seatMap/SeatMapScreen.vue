<template>
  <div class="seat-map">
    <div class="seat-map__screen">
      SCREEN
    </div>
    <p class="seat-map__hint">
      Select <strong>{{ effectiveTicketCount }}</strong>
      {{ effectiveTicketCount === 1 ? 'seat' : 'seats' }}
      <span v-if="selectedSeats.length">({{ selectedSeats.length }} chosen)</span>
    </p>

    <div class="seat-map__legend">
      <span class="legend-pill legend-pill--free">
        <i class="seat-swatch seat--free" />
        Available
      </span>
      <span class="legend-pill legend-pill--picked">
        <i class="seat-swatch seat--picked" />
        Selected ({{ selectedSeats.length }})
      </span>
      <span class="legend-pill legend-pill--taken">
        <i class="seat-swatch seat--taken">×</i>
        Occupied
      </span>
    </div>

    <div class="seat-map__grid">
      <div
        v-for="row in rows"
        :key="row"
        class="seat-map__row"
      >
        <span class="seat-map__row-label">{{ row }}</span>
        <button
          v-for="n in seatsPerRow"
          :key="row + n"
          type="button"
          class="seat"
          :class="'seat--' + seatState(row, n)"
          :disabled="seatState(row, n) === 'taken'"
          :aria-label="'Seat ' + row + n + ' (' + seatState(row, n) + ')'"
          @click="toggleSeat(row + n)"
        >
          {{ seatState(row, n) === 'taken' ? '×' : n }}
        </button>
      </div>
    </div>

    <footer class="seat-map__footer">
      <div>
        <span class="seat-map__label">Selected Seats</span>
        <span class="seat-map__seats">{{ selectedLabel }}</span>
      </div>
      <div class="seat-map__right">
        <span class="seat-map__total">Subtotal ${{ subtotal }}</span>
        <b-button
          variant="danger"
          class="ml-3"
          :disabled="selectedSeats.length !== effectiveTicketCount"
          @click="onContinue"
        >
          Continue to Checkout →
        </b-button>
      </div>
    </footer>
  </div>
</template>

<script>
import {
  OCCUPIED_SEATS, ROWS, SEATS_PER_ROW, seatPriceForSession,
} from '../shared/mockCinemaData';

export default {
  name: 'SeatMapScreen',
  props: {
    value: {
      type: [Object, Array],
      default: () => ({}),
    },
    submit: {
      type: Function,
      default: null,
    },
    sessionId: { type: String, default: 'premiere-7pm' },
    ticketCount: { type: Number, default: 2 },
  },
  data() {
    return {
      rows: ROWS,
      seatsPerRow: SEATS_PER_ROW,
      occupied: OCCUPIED_SEATS,
    };
  },
  computed: {
    isObjectModel() {
      return this.value && !Array.isArray(this.value) && typeof this.value === 'object';
    },
    effectiveSessionId() {
      return (this.isObjectModel && this.value.sessionId) || this.sessionId;
    },
    effectiveTicketCount() {
      const n = this.isObjectModel ? Number(this.value.ticketCount) : this.ticketCount;
      return Number.isFinite(n) && n > 0 ? n : this.ticketCount;
    },
    selectedSeats() {
      if (Array.isArray(this.value)) return this.value;
      return Array.isArray(this.value?.selectedSeats) ? this.value.selectedSeats : [];
    },
    selectedSet() {
      return new Set(this.selectedSeats);
    },
    selectedLabel() {
      return this.selectedSeats.length
        ? this.selectedSeats.join(', ')
        : '—';
    },
    subtotal() {
      const unit = seatPriceForSession(this.effectiveSessionId);
      return (unit * this.selectedSeats.length).toFixed(2);
    },
  },
  methods: {
    seatState(row, num) {
      const id = `${row}${num}`;
      if (this.occupied.has(id)) return 'taken';
      if (this.selectedSet.has(id)) return 'picked';
      return 'free';
    },
    emitSeats(next) {
      if (Array.isArray(this.value)) {
        this.$emit('input', next);
      } else {
        this.$emit('input', {
          ...(this.value || {}),
          selectedSeats: next,
        });
      }
    },
    toggleSeat(seatId) {
      if (this.occupied.has(seatId)) return;
      const next = [...this.selectedSeats];
      const idx = next.indexOf(seatId);
      if (idx >= 0) {
        next.splice(idx, 1);
      } else if (next.length < this.effectiveTicketCount) {
        next.push(seatId);
        next.sort();
      }
      this.emitSeats(next);
    },
    onContinue() {
      if (typeof this.submit === 'function') {
        this.submit();
      }
    },
  },
};
</script>

<style scoped>
.seat-map {
  --cinema-bg: #0b0f17;
  --cinema-panel: #151b26;
  --cinema-accent: #e50914;
  --cinema-text: #f8fafc;
  --cinema-muted: #94a3b8;
  background: var(--cinema-bg);
  color: var(--cinema-text);
  padding: 1.75rem;
  border-radius: 14px;
  font-family: system-ui, -apple-system, sans-serif;
}
.seat-map__screen {
  margin: 0 auto 1.5rem;
  max-width: 340px;
  text-align: center;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.4em;
  color: #e2e8f0;
  padding: 0.45rem;
  border-radius: 6px 6px 50px 50px;
  background: linear-gradient(180deg, #475569, #1e293b);
  box-shadow: 0 8px 20px rgba(148, 163, 184, 0.25);
}
.seat-map__hint {
  text-align: center;
  color: var(--cinema-muted);
  font-size: 0.95rem;
  margin-bottom: 1rem;
}
.seat-map__legend {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}
.legend-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.8rem;
  border-radius: 999px;
  background: var(--cinema-panel);
  border: 1px solid #263143;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--cinema-text);
}
.seat-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px 6px 3px 3px;
  font-style: normal;
  font-size: 0.75rem;
  font-weight: 700;
}
.seat-map__grid {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}
.seat-map__row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.seat-map__row-label {
  width: 1.5rem;
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--cinema-muted);
  text-align: right;
  margin-right: 0.25rem;
}
.seat {
  width: 32px;
  height: 30px;
  border-radius: 8px 8px 4px 4px;
  cursor: pointer;
  padding: 0;
  font-size: 0.72rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s ease, box-shadow 0.14s ease, filter 0.14s ease;
}
.seat--free {
  background: #10b981;
  border: 2px solid #34d399;
  color: #052e16;
  box-shadow: 0 2px 6px rgba(16, 185, 129, 0.35);
}
.seat--free:hover {
  transform: translateY(-2px) scale(1.06);
  filter: brightness(1.1);
  box-shadow: 0 4px 12px rgba(52, 211, 153, 0.6);
}
.seat--picked {
  background: #f59e0b;
  border: 2px solid #fef08a;
  color: #1c1917;
  transform: scale(1.08);
  box-shadow: 0 0 14px rgba(245, 158, 11, 0.85);
}
.seat--picked:hover {
  filter: brightness(1.08);
}
.seat--taken {
  background: #334155;
  border: 2px solid #475569;
  color: #94a3b8;
  cursor: not-allowed;
  opacity: 0.75;
}
.seat-map__footer {
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid #263143;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.seat-map__right {
  display: flex;
  align-items: center;
}
.seat-map__label {
  display: block;
  font-size: 0.7rem;
  color: var(--cinema-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.seat-map__seats {
  font-weight: 700;
  color: #fbbf24;
}
.seat-map__total {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--cinema-accent);
}
</style>
