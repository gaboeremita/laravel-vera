<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class AddDocumentsRequest extends FormRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'files' => ['required', 'list'],
            'files.*' => ['file', 'extensions:md,zip,rar'],
            'fileCount' => ['required', 'integer'],
            'replacesAll' => ['required', 'boolean'],
        ];
    }

    /**
     * PHP drops the files past its max_file_uploads setting without an error,
     * so the client says how many it sent.
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $received = count($this->file('files', []));
            $sent = $this->integer('fileCount');

            if ($received < $sent) {
                $validator->errors()->add('files', "Only {$received} of the {$sent} files arrived, so none were added. Put them in one zip or rar file, or raise max_file_uploads in PHP's settings.");
            }
        }];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['files.*.extensions' => 'Only .md, .zip and .rar files can be added.'];
    }
}
