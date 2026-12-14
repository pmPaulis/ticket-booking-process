<?php

declare(strict_types=1);

namespace ProcessMaker\Package\TicketBookingProcess\Projects\TicketBooking\Application;

final class ConfirmBookingUseCase
{
    private const SESSION_PRICES = [
        'premiere-7pm' => 24.50,
        'premiere-1030pm' => 22.00,
        'nextday-2pm' => 18.50,
    ];

    private const BOOKING_FEE = 2.50;

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function execute(array $data): array
    {
        $sessionId = (string) ($data['sessionId'] ?? 'premiere-7pm');
        $seats = is_array($data['selectedSeats'] ?? null) ? array_values($data['selectedSeats']) : [];
        $unitPrice = self::SESSION_PRICES[$sessionId] ?? 20.00;
        $seatCount = count($seats);

        $subtotal = $seatCount * $unitPrice;
        $fee = $seatCount > 0 ? self::BOOKING_FEE : 0.00;
        $grandTotal = $subtotal + $fee;

        $reference = sprintf('AVD-%s-%s', date('Ymd'), strtoupper(substr(bin2hex(random_bytes(3)), 0, 4)));

        return array_merge($data, [
            'bookingReference' => $reference,
            'bookingStatus' => 'CONFIRMED',
            'confirmedAt' => date('c'),
            'subtotal' => number_format($subtotal, 2, '.', ''),
            'bookingFee' => number_format($fee, 2, '.', ''),
            'grandTotal' => number_format($grandTotal, 2, '.', ''),
        ]);
    }
}
