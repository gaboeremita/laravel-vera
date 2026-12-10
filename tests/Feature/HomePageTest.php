<?php

it('serves the app at the home page', function () {
    $this->withoutVite()->get('/')->assertSuccessful();
});
