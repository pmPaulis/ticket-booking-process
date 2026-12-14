<?php

use ProcessMaker\Package\TicketBookingProcess\Http\Controllers\TicketBookingProcessController;

Route::group(['middleware' => ['auth']], function () {
    Route::get('admin/ticket-booking-process', [TicketBookingProcessController::class, 'index'])
        ->name('package.skeleton.index');
    Route::get('ticket-booking-process', [TicketBookingProcessController::class, 'index'])
        ->name('package.skeleton.tab.index');
});
