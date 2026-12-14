<?php

declare(strict_types=1);

use ProcessMaker\Package\TicketBookingProcess\Projects\TicketBooking\Application\ConfirmBookingUseCase;

$input = is_array($data ?? null) ? $data : [];

$sessionLabels = [
    'premiere-7pm' => 'Premiere · 7:00 PM (IMAX 1)',
    'premiere-1030pm' => 'Late premiere · 10:30 PM (IMAX 1)',
    'nextday-2pm' => 'Friday · 2:00 PM (Dolby 4)',
];

$sessionId = (string) ($input['sessionId'] ?? 'premiere-7pm');
$seats = is_array($input['selectedSeats'] ?? null) ? array_values($input['selectedSeats']) : [];
$seatsText = count($seats) > 0 ? implode(', ', $seats) : 'None';
$sessionLabel = $sessionLabels[$sessionId] ?? $sessionId;

if (isset($useCase) || class_exists(ConfirmBookingUseCase::class)) {
    $runner = $useCase ?? new ConfirmBookingUseCase();

    return array_merge($runner->execute($input), [
        'selectedSeatsText' => $seatsText,
        'sessionLabel' => $sessionLabel,
    ]);
}

$sessionPrices = [
    'premiere-7pm' => 24.50,
    'premiere-1030pm' => 22.00,
    'nextday-2pm' => 18.50,
];

$unitPrice = $sessionPrices[$sessionId] ?? 20.00;
$seatCount = count($seats);

$subtotal = $seatCount * $unitPrice;
$bookingFee = $seatCount > 0 ? 2.50 : 0.00;
$grandTotal = $subtotal + $bookingFee;

$reference = sprintf('AVD-%s-%s', date('Ymd'), strtoupper(substr(bin2hex(random_bytes(3)), 0, 4)));

return array_merge($input, [
    'bookingReference' => $reference,
    'bookingStatus' => 'CONFIRMED',
    'confirmedAt' => date('c'),
    'selectedSeatsText' => $seatsText,
    'sessionLabel' => $sessionLabel,
    'subtotal' => number_format($subtotal, 2, '.', ''),
    'bookingFee' => number_format($bookingFee, 2, '.', ''),
    'grandTotal' => number_format($grandTotal, 2, '.', ''),
]);
