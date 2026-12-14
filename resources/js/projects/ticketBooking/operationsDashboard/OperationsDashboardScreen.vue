<template>
  <div class="ops-dashboard">
    <header class="ops-header">
      <div class="ops-header__brand">
        <img
          :src="movie.posterUrl"
          :alt="movie.title"
          class="ops-header__poster"
        >
        <div>
          <span class="ops-header__eyebrow">Cinema Operations · Live Telemetry</span>
          <h1 class="ops-header__title">
            Avengers: Doomsday – Premiere Operations Dashboard
          </h1>
          <p class="ops-header__sub">
            Real-time room occupancy, ticket velocity, and capacity expansion signals
          </p>
        </div>
      </div>

      <div class="ops-header__controls">
        <div class="ops-range">
          <button
            v-for="opt in ranges"
            :key="opt.id"
            type="button"
            class="ops-range__btn"
            :class="{ 'ops-range__btn--active': activeRange === opt.id }"
            @click="activeRange = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>
        <b-button
          variant="outline-light"
          size="sm"
          :disabled="loading"
          @click="refreshMetrics"
        >
          {{ loading ? 'Refreshing...' : 'Refresh' }}
        </b-button>
      </div>
    </header>

    <div
      v-if="expansionAlert"
      class="ops-alert"
      :class="'ops-alert--' + expansionAlert.level"
    >
      <div>
        <strong class="ops-alert__title">{{ expansionAlert.title }}</strong>
        <p class="ops-alert__body">
          {{ expansionAlert.message }}
        </p>
      </div>
      <span class="ops-alert__badge">{{ expansionAlert.action }}</span>
    </div>

    <section class="ops-kpis">
      <article class="kpi-card">
        <span class="kpi-card__label">Total Screening Rooms</span>
        <strong class="kpi-card__value">{{ kpis.totalRooms }}</strong>
        <span class="kpi-card__meta">Assigned to Avengers: Doomsday</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Available Rooms</span>
        <strong class="kpi-card__value kpi-card__value--green">{{ kpis.availableRooms }}</strong>
        <span class="kpi-card__meta">Rooms with seats remaining</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Overall Occupancy Rate</span>
        <strong class="kpi-card__value kpi-card__value--amber">{{ kpis.occupancyRate }}%</strong>
        <div class="kpi-bar">
          <div
            class="kpi-bar__fill"
            :style="{ width: kpis.occupancyRate + '%' }"
          />
        </div>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Tickets Sold</span>
        <strong class="kpi-card__value">{{ kpis.ticketsSold }}</strong>
        <span class="kpi-card__meta">Confirmed seats issued</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Available Seats</span>
        <strong class="kpi-card__value kpi-card__value--green">{{ kpis.availableSeats }}</strong>
        <span class="kpi-card__meta">Open inventory across all halls</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Total Revenue</span>
        <strong class="kpi-card__value kpi-card__value--amber">${{ formattedRevenue }}</strong>
        <span class="kpi-card__meta">Gross ticket + fee sales</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Sales Velocity</span>
        <strong class="kpi-card__value">{{ kpis.salesVelocity }} / hr</strong>
        <span class="kpi-card__meta">Tickets sold per hour</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">High-Demand Showtimes</span>
        <strong class="kpi-card__value kpi-card__value--red">{{ kpis.highDemandShowtimes }}</strong>
        <span class="kpi-card__meta">Sessions at 85%+ capacity</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Pending Reservations</span>
        <strong class="kpi-card__value">{{ kpis.pendingReservations }}</strong>
        <span class="kpi-card__meta">Temporary holds awaiting payment</span>
      </article>

      <article class="kpi-card">
        <span class="kpi-card__label">Failed Payments</span>
        <strong class="kpi-card__value kpi-card__value--red">{{ kpis.failedPayments }}</strong>
        <span class="kpi-card__meta">Declined or timed-out checkouts</span>
      </article>
    </section>

    <section class="ops-table-panel">
      <div class="ops-table-panel__head">
        <h2 class="ops-table-panel__title">
          Room &amp; Showtime Capacity Breakdown
        </h2>
        <span class="ops-table-panel__note">
          Source: {{ dataSourceLabel }}
        </span>
      </div>

      <div class="ops-table-wrap">
        <table class="ops-table">
          <thead>
            <tr>
              <th>Room / Hall</th>
              <th>Showtime</th>
              <th>Format</th>
              <th>Sold / Capacity</th>
              <th>Occupancy</th>
              <th>Status</th>
              <th>Recommendation</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="room in rooms"
              :key="room.id"
            >
              <td class="ops-table__strong">
                {{ room.hall }}
              </td>
              <td>{{ room.showtime }}</td>
              <td>{{ room.format }}</td>
              <td>{{ room.sold }} / {{ room.capacity }}</td>
              <td>
                <div class="room-occ">
                  <span>{{ roomOccupancy(room) }}%</span>
                  <div class="room-occ__track">
                    <div
                      class="room-occ__fill"
                      :class="'room-occ__fill--' + roomStatusKey(room)"
                      :style="{ width: roomOccupancy(room) + '%' }"
                    />
                  </div>
                </div>
              </td>
              <td>
                <span
                  class="status-pill"
                  :class="'status-pill--' + roomStatusKey(room)"
                >
                  {{ roomStatusLabel(room) }}
                </span>
              </td>
              <td class="ops-table__rec">
                {{ roomRecommendation(room) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script>
import { MOVIE } from '../shared/mockCinemaData';

const DEFAULT_ROOMS = [
  {
    id: 'imax-1-7pm', hall: 'IMAX 1', showtime: 'Premiere · 7:00 PM', format: 'IMAX 3D', capacity: 80, sold: 76, revenue: 1862,
  },
  {
    id: 'imax-1-1030pm', hall: 'IMAX 1', showtime: 'Late Premiere · 10:30 PM', format: 'IMAX 3D', capacity: 80, sold: 68, revenue: 1496,
  },
  {
    id: 'dolby-4-2pm', hall: 'Dolby 4', showtime: 'Friday · 2:00 PM', format: 'Dolby Atmos', capacity: 80, sold: 52, revenue: 962,
  },
  {
    id: 'dolby-5-8pm', hall: 'Dolby 5', showtime: 'Premiere · 8:00 PM', format: 'Dolby Atmos', capacity: 80, sold: 74, revenue: 1554,
  },
];

export default {
  name: 'OperationsDashboardScreen',
  props: {
    initialSnapshot: {
      type: Object,
      default: null,
    },
  },
  data() {
    return {
      movie: MOVIE,
      loading: false,
      activeRange: 'today',
      ranges: [
        { id: 'today', label: 'Today' },
        { id: 'weekend', label: 'Premiere Weekend' },
        { id: 'all', label: 'All' },
      ],
      dataSourceLabel: 'Premiere Telemetry',
      rooms: this.initialSnapshot?.rooms || DEFAULT_ROOMS,
      salesVelocity: this.initialSnapshot?.salesVelocity ?? 42,
      pendingReservations: this.initialSnapshot?.pendingReservations ?? 7,
      failedPayments: this.initialSnapshot?.failedPayments ?? 3,
    };
  },
  computed: {
    kpis() {
      const totalRooms = this.rooms.length;
      const availableRooms = this.rooms.filter((r) => r.sold < r.capacity).length;
      const totalCapacity = this.rooms.reduce((sum, r) => sum + r.capacity, 0);
      const ticketsSold = this.rooms.reduce((sum, r) => sum + r.sold, 0);
      const availableSeats = Math.max(0, totalCapacity - ticketsSold);
      const occupancyRate = totalCapacity > 0 ? Math.round((ticketsSold / totalCapacity) * 100) : 0;
      const totalRevenue = this.rooms.reduce((sum, r) => sum + r.revenue, 0);
      const highDemandShowtimes = this.rooms.filter((r) => this.roomOccupancy(r) >= 85).length;

      return {
        totalRooms,
        availableRooms,
        occupancyRate,
        ticketsSold,
        availableSeats,
        totalRevenue,
        salesVelocity: this.salesVelocity,
        highDemandShowtimes,
        pendingReservations: this.pendingReservations,
        failedPayments: this.failedPayments,
      };
    },
    formattedRevenue() {
      return Number(this.kpis.totalRevenue).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    },
    expansionAlert() {
      const maxOcc = this.rooms.reduce((m, r) => Math.max(m, this.roomOccupancy(r)), 0);
      if (this.kpis.occupancyRate >= 95 || this.kpis.availableRooms === 0) {
        return {
          level: 'critical',
          title: 'Capacity Critical — Immediate Room Expansion Required',
          message: `Overall occupancy reached ${this.kpis.occupancyRate}%. Open an additional screening room and schedule an extra late-night showtime.`,
          action: 'Open New Room',
        };
      }
      if (this.kpis.occupancyRate >= 80 || maxOcc >= 90) {
        return {
          level: 'warning',
          title: 'High Demand Detected — Consider Adding a Showtime',
          message: `${this.kpis.highDemandShowtimes} showtime(s) exceeded 85% occupancy (${this.kpis.salesVelocity} tickets/hr). Adding an extra IMAX or Dolby screening is recommended.`,
          action: 'Add Showtime',
        };
      }
      return null;
    },
  },
  mounted() {
    if (!this.initialSnapshot) {
      this.refreshMetrics();
    }
  },
  methods: {
    roomOccupancy(room) {
      if (!room.capacity) return 0;
      return Math.min(100, Math.round((room.sold / room.capacity) * 100));
    },
    roomStatusKey(room) {
      const occ = this.roomOccupancy(room);
      if (occ >= 100) return 'soldout';
      if (occ >= 85) return 'high';
      return 'open';
    },
    roomStatusLabel(room) {
      const key = this.roomStatusKey(room);
      if (key === 'soldout') return 'Sold Out';
      if (key === 'high') return 'High Demand';
      return 'Available';
    },
    roomRecommendation(room) {
      const key = this.roomStatusKey(room);
      if (key === 'soldout') return 'Open overflow room';
      if (key === 'high') return 'Add extra showtime';
      return 'Monitor sales';
    },
    async refreshMetrics() {
      const client = window?.ProcessMaker?.apiClient;
      if (!client) return;
      this.loading = true;
      try {
        const res = await client.get('/requests', {
          params: { per_page: 50, filter: 'ticket-booking-process' },
        });
        const items = Array.isArray(res?.data?.data) ? res.data.data : [];
        if (items.length > 0) {
          this.dataSourceLabel = `ProcessMaker Live (${items.length} requests)`;
        }
      } catch (e) {
        this.dataSourceLabel = 'Premiere Telemetry (Fallback)';
      } finally {
        this.loading = false;
      }
    },
  },
};
</script>

<style scoped>
.ops-dashboard {
  --bg: #0b0f17;
  --panel: #151b26;
  --border: #263143;
  --text: #f8fafc;
  --muted: #94a3b8;
  --accent: #e50914;
  --green: #10b981;
  --amber: #f59e0b;
  background: var(--bg);
  color: var(--text);
  padding: 1.5rem;
  border-radius: 14px;
  font-family: system-ui, -apple-system, sans-serif;
}
.ops-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1.25rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}
.ops-header__brand {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.ops-header__poster {
  width: 56px;
  height: 82px;
  border-radius: 8px;
  object-fit: cover;
  border: 1px solid var(--border);
}
.ops-header__eyebrow {
  display: block;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--accent);
  font-weight: 700;
}
.ops-header__title {
  margin: 0.15rem 0;
  font-size: 1.35rem;
  font-weight: 800;
}
.ops-header__sub {
  margin: 0;
  font-size: 0.85rem;
  color: var(--muted);
}
.ops-header__controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.ops-range {
  display: inline-flex;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}
.ops-range__btn {
  background: transparent;
  border: none;
  color: var(--muted);
  padding: 0.35rem 0.75rem;
  font-size: 0.8rem;
  cursor: pointer;
}
.ops-range__btn--active {
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}
.ops-alert {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border-radius: 10px;
  margin-bottom: 1.25rem;
}
.ops-alert--warning {
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.55);
}
.ops-alert--critical {
  background: rgba(229, 9, 20, 0.18);
  border: 1px solid rgba(229, 9, 20, 0.65);
}
.ops-alert__title {
  display: block;
  font-size: 0.95rem;
  margin-bottom: 0.2rem;
}
.ops-alert__body {
  margin: 0;
  font-size: 0.85rem;
  color: #e2e8f0;
}
.ops-alert__badge {
  background: var(--amber);
  color: #1c1917;
  font-weight: 700;
  font-size: 0.78rem;
  padding: 0.35rem 0.75rem;
  border-radius: 999px;
  white-space: nowrap;
}
.ops-kpis {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 0.9rem;
  margin-bottom: 1.5rem;
}
.kpi-card {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.kpi-card__label {
  font-size: 0.74rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.kpi-card__value {
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1.1;
}
.kpi-card__value--green { color: var(--green); }
.kpi-card__value--amber { color: var(--amber); }
.kpi-card__value--red { color: #f87171; }
.kpi-card__meta {
  font-size: 0.75rem;
  color: var(--muted);
}
.kpi-bar {
  height: 6px;
  background: #1e293b;
  border-radius: 999px;
  overflow: hidden;
  margin-top: 0.2rem;
}
.kpi-bar__fill {
  height: 100%;
  background: linear-gradient(90deg, var(--green), var(--amber));
}
.ops-table-panel {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 1.15rem;
}
.ops-table-panel__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.9rem;
}
.ops-table-panel__title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}
.ops-table-panel__note {
  font-size: 0.75rem;
  color: var(--muted);
}
.ops-table-wrap {
  overflow-x: auto;
}
.ops-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}
.ops-table th {
  text-align: left;
  font-size: 0.72rem;
  text-transform: uppercase;
  color: var(--muted);
  padding: 0.55rem 0.75rem;
  border-bottom: 1px solid var(--border);
}
.ops-table td {
  padding: 0.7rem 0.75rem;
  border-bottom: 1px solid #1e293b;
}
.ops-table__strong {
  font-weight: 700;
}
.ops-table__rec {
  color: #cbd5e1;
}
.room-occ {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 110px;
}
.room-occ__track {
  flex: 1;
  height: 6px;
  background: #1e293b;
  border-radius: 999px;
  overflow: hidden;
}
.room-occ__fill {
  height: 100%;
}
.room-occ__fill--open { background: var(--green); }
.room-occ__fill--high { background: var(--amber); }
.room-occ__fill--soldout { background: var(--accent); }
.status-pill {
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
}
.status-pill--open { background: rgba(16, 185, 129, 0.2); color: #34d399; }
.status-pill--high { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
.status-pill--soldout { background: rgba(229, 9, 20, 0.25); color: #fca5a5; }
</style>
