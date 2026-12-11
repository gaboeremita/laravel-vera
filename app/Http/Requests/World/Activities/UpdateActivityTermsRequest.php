<?php

namespace App\Http\Requests\World\Activities;

use App\Actions\World\Activities\ValidateActivityResponses;
use App\Models\World\Regions\Region;
use App\Models\World\World;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateActivityTermsRequest extends FormRequest
{
    /** @var array<int, array{condition: ?array, effects: array<int, array<string, mixed>>}> */
    private array $responses = [];

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        /** @var World $world */
        $world = $this->route('world');

        return [
            'responses' => ['present', 'array', 'list', 'max:20'],
            'vendorResidentId' => ['nullable', 'integer', Rule::exists('world_residents', 'id')->where('world_id', $world->id)],
        ];
    }

    /**
     * @return array<int, callable>
     */
    public function after(ValidateActivityResponses $validateActivityResponses): array
    {
        return [
            function (Validator $validator) use ($validateActivityResponses): void {
                /** @var Region $region */
                $region = $this->route('region');
                if (! array_key_exists((string) $this->route('activity'), $region->regionLayout()->objectActivities((string) $this->route('object')))) {
                    $validator->errors()->add('activity', 'That object offers no activity with this id.');
                }
                if (! is_array($this->input('responses'))) {
                    return;
                }
                foreach ($validateActivityResponses->errors($this->input('responses'), $this->route('world')) as $path => $messages) {
                    foreach ($messages as $message) {
                        $validator->errors()->add($path, $message);
                    }
                }
                if ($validator->errors()->isEmpty()) {
                    $this->responses = $validateActivityResponses->normalize($this->input('responses'));
                }
            },
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function attributesForTerms(): array
    {
        return [
            'responses' => $this->responses,
            'vendor_resident_id' => $this->validated('vendorResidentId'),
        ];
    }
}
