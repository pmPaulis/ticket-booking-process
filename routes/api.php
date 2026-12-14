<?php

use ProcessMaker\Package\TicketBookingProcess\Http\Controllers\TicketBookingProcessController;

Route::group(['middleware' => ['auth:api', 'bindings']], function () {
    Route::get('admin/ticket-booking-process/fetch', [TicketBookingProcessController::class, 'fetch'])
        ->name('package.skeleton.fetch');
    Route::apiResource('admin/ticket-booking-process', TicketBookingProcessController::class);
});
