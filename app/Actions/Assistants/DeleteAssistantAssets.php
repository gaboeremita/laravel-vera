<?php

namespace App\Actions\Assistants;

use App\Actions\Mcp\DisconnectAssistantFromMcpServer;
use App\Actions\Reports\DeleteReportExports;
use App\Actions\StoreUploadedFile;
use App\Models\Assistants\Assistant;
use App\Models\Assistants\PoseAnimationFile;
use App\Models\Conversations\Conversation;
use App\Models\Mcp\AssistantMcpServer;
use App\Models\Media\Image;
use App\Models\Settings;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class DeleteAssistantAssets
{
    public function __construct(
        private readonly DisconnectAssistantFromMcpServer $disconnectFromMcpServer,
        private readonly StoreUploadedFile $storeUploadedFile,
        private readonly DeleteReportExports $reportExports,
    ) {}

    public function handle(Assistant $assistant): void
    {
        AssistantMcpServer::where('assistant_id', $assistant->id)->with('mcpServer')->get()
            ->each(fn (AssistantMcpServer $connection) => $this->disconnectFromMcpServer->handle($connection));

        $assistant->loadMissing(['vrm', 'cardImage', 'emotions.image', 'poses.animationFile']);

        /** @var Collection<int, array{disk: string, path: string}> $files */
        $files = collect([$assistant->vrm, $assistant->cardImage])
            ->merge($assistant->emotions->map(fn ($emotion) => $emotion->image))
            ->filter()
            ->map(fn ($file) => ['disk' => $file->disk, 'path' => $file->path]);
        if ($assistant->vrm?->lod_path !== null) {
            $files->push(['disk' => $assistant->vrm->disk, 'path' => $assistant->vrm->lod_path]);
        }
        /** @var Collection<int, array{disk: string, path: string}> $poseFiles */
        $poseFiles = $assistant->poses->map(fn ($pose) => $pose->animationFile)
            ->filter()
            ->map(fn ($file) => ['disk' => $file->disk, 'path' => $file->path]);
        $brandLogos = Settings::where('assistant_id', $assistant->id)->with('brandLogos')->get()->flatMap(fn (Settings $settings) => $settings->brandLogos);

        DB::transaction(function () use ($assistant): void {
            $this->reportExports->duringConversationDeletion(Conversation::involving($assistant));
            $assistant->delete();
        });

        $files->each(fn (array $file) => Storage::disk($file['disk'])->delete($file['path']));
        $poseFiles->each(fn (array $file) => PoseAnimationFile::releaseStorage($file['disk'], $file['path']));
        $brandLogos->each(fn (Image $logo) => $this->storeUploadedFile->delete($logo));
    }
}
