<?php

declare(strict_types=1);

use ProcessMaker\Package\TicketBookingProcess\Projects\TicketBooking\Application\ConfirmBookingUseCase;

$useCase = $useCase ?? new ConfirmBookingUseCase();

return $useCase->execute(is_array($data ?? null) ? $data : []);
