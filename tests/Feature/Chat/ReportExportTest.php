<?php

use App\DTOs\IncomingChatMessage;
use App\DTOs\SubagentContinuation;
use App\Enums\ReportExportStatus;
use App\Enums\SubagentKind;
use App\Jobs\GenerateReportPdf;
use App\Models\Conversations\Conversation;
use App\Models\Conversations\ReportExport;
use App\Models\Mcp\McpServer;
use App\Services\Chat\Channels\WebChat;
use App\Services\Chat\ChatTurnRunner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('exports the report requested in natural language after replacing the progress text', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    $request = toolCallResponse('call_1', 'export_report_pdf', ['mode' => 'new']);
    $request['choices'][0]['message']['content'] = 'I am checking the sales.';
    $report = "# Sales\n\n> A verbatim quotation.";
    fakeTurn($request, toolCallResponse('call_2', 'deliver_report', ['report' => $report]));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant, 'conversation' => $conversation]), [
        'message' => ['content' => 'Hey Clara, can you give me a quick report about sales? export your response to a pdf.'],
    ])->assertOk()->assertJsonPath('content', $report)->assertJsonPath('reportExport.status', 'queued');

    $export = ReportExport::sole();
    expect($export->reportMessage->content)->toBe($report);
    Queue::assertPushed(GenerateReportPdf::class, fn ($job) => $job->exportId === $export->id);
});

it('opens a PDF request from a slash command with a report brief', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    $report = "# Sales\n\n> A verbatim quotation.";
    fakeTurn(finalAnswerResponse($report));

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant, 'conversation' => $conversation]), [
        'message' => ['content' => '/export-pdf Hey Clara, can you give me a quick report about sales.'],
    ])->assertOk()->assertJsonPath('content', $report)->assertJsonPath('reportExport.status', 'queued');

    $export = ReportExport::sole();
    expect($export->reportMessage->content)->toBe($report)
        ->and(array_column($export->reportMessage->tool_calls, 'name'))->toBe(['deliver_report']);
    Queue::assertPushed(GenerateReportPdf::class);
});

it('instructs the assistant to register the PDF again when finishing a clarified slash command', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    $report = "# Sales\n\nLast quarter improved.";
    fakeTurn(
        toolCallResponse('call_1', 'ask_user', ['message' => 'I can do that.', 'questions' => [
            ['decision' => 'period', 'question' => 'Which period?', 'answer_type' => 'text'],
        ]]),
        toolCallResponse('call_2', 'export_report_pdf', ['mode' => 'new']),
        finalAnswerResponse($report),
    );

    $url = route('conversations.sendMessage', ['assistant' => $assistant, 'conversation' => $conversation]);
    $this->actingAs($user)->postJson($url, ['message' => ['content' => '/export-pdf sales by region']])
        ->assertOk()->assertJsonPath('reportExport.status', 'waiting_for_report');
    $this->postJson($url, ['message' => ['content' => 'Last quarter.']])
        ->assertOk()->assertJsonPath('content', $report)->assertJsonPath('reportExport.status', 'queued');

    $tool = collect(Http::recorded()[1][0]['tools'])->firstWhere('function.name', 'export_report_pdf');
    expect($tool['function']['description'])->toContain('call this tool again with mode new', 'clarification', 'step limit');
    Queue::assertPushed(GenerateReportPdf::class, 1);
});

it('carries only the originating PDF request into a subagent continuation', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    fakeTurn(
        toolCallResponse('call_1', 'export_report_pdf', ['mode' => 'new']),
        finalAnswerResponse('I am waiting for the findings.'),
        finalAnswerResponse("# Unrelated report\n\nUnrelated."),
        finalAnswerResponse("# Continued report\n\nFindings reviewed."),
    );
    $url = route('conversations.sendMessage', ['assistant' => $assistant, 'conversation' => $conversation]);
    $this->actingAs($user)->postJson($url, ['message' => ['content' => 'Write the company report and present it as a PDF.']])
        ->assertJsonPath('reportExport.status', 'waiting_for_report');

    $export = ReportExport::sole();
    $question = $conversation->messages()->findOrFail($export->request_message_id);
    $this->actingAs($user)->postJson($url, ['message' => ['content' => 'Write an unrelated report.']])->assertOk();
    expect($export->refresh()->report_message_id)->toBeNull();

    app(ChatTurnRunner::class)->run(new IncomingChatMessage(
        channel: app(WebChat::class),
        assistantUser: $conversation->assistantUser(),
        conversation: $conversation,
        content: 'Here are the findings.',
        continuation: new SubagentContinuation($question, SubagentKind::Researcher, now()->addMinute()),
    ));

    expect($export->refresh()->title)->toBe('Continued report');
    expect(ReportExport::sole()->id)->toBe($export->id);
    Queue::assertPushed(GenerateReportPdf::class, 1);

    $this->getJson(route('conversations.show', ['assistant' => $assistant, 'conversation' => $conversation]))
        ->assertJsonFragment(['id' => $export->report_message_id, 'isReport' => true, 'reportExport' => $export->payload()]);
});

it('downloads a saved report privately, shows its export after reload, and removes its file on deletion', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Storage::fake('local');
    Storage::fake('public');
    Storage::disk('public')->put('test-brand.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    $settings = $conversation->assistantUser()->settings;
    $settings->update(['data' => [...$settings->data, 'branding' => ['name' => 'Northwind', 'mainColor' => '#123456']]]);
    $settings->brandLogos()->create(['role' => 'logo', 'disk' => 'public', 'path' => 'test-brand.svg', 'mime_type' => 'image/svg+xml', 'size' => 41]);
    Http::fake();
    Process::fake(['*' => Process::result(output: '%PDF-1.7 sample')]);

    $delivered = $conversation->messages()->create([
        'role' => 'assistant',
        'content' => "[emotion: default]\n# Company report\n\n> Quotes stay intact.",
        'tool_calls' => [['name' => 'deliver_report', 'result' => ['status' => 'delivered']]],
    ]);
    $conversation->messages()->create(['role' => 'assistant', 'content' => 'A later chat response.']);
    $params = ['assistant' => $assistant, 'conversation' => $conversation];
    $this->actingAs($user)->postJson(route('conversations.sendMessage', $params), [
        'message' => ['content' => '/export-pdf'],
    ])->assertOk()->assertJsonPath('content', null)->assertJsonPath('reportExport.title', 'Company report');
    Http::assertNothingSent();
    Process::assertRan(function (PendingProcess $process) use ($user, $delivered): bool {
        $document = json_decode($process->input, true, flags: JSON_THROW_ON_ERROR);

        return $document['markdown'] === "# Company report\n\n> Quotes stay intact."
            && $document['preparedFor'] === $user->name && $document['writtenAt'] === $delivered->created_at->toJSON()
            && $document['brand']['name'] === 'Northwind' && $document['brand']['mainColor'] === '#123456'
            && str_starts_with($document['brand']['logo'], 'data:image/svg+xml;base64,');
    });

    $export = ReportExport::sole();
    expect($export->report_message_id)->toBe($delivered->id);
    expect($export->payload())->toMatchArray(['filename' => 'company-report.pdf', 'size' => Storage::disk('local')->size($export->path()), 'createdAt' => $export->updated_at->toJSON()]);
    $download = route('conversations.reportExports.download', [...$params, 'reportExport' => $export]);
    $this->get($download)->assertDownload('company-report.pdf');
    $history = $this->getJson(route('conversations.show', $params))->assertOk()->json('messages');
    expect(collect($history)->whereNotNull('reportExport')->pluck('id')->all())->toBe([$delivered->id])
        ->and(collect($history)->firstWhere('id', $delivered->id)['reportExport'])->toBe($export->refresh()->payload());

    $other = Conversation::factory()->forAssistantUser($conversation->assistantUser())->create();
    $this->get(route('conversations.reportExports.download', [...$params, 'conversation' => $other, 'reportExport' => $export]))->assertNotFound();

    $this->deleteJson(route('conversations.destroy', $params))->assertOk();
    Storage::disk('local')->assertMissing($export->path());
});

it('leaves the finished report available when the renderer fails and allows retry', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Storage::fake('local');
    Process::fake(['*' => Process::sequence()->push(Process::result(exitCode: 1, errorOutput: 'Renderer failed'))->push(Process::result(output: '%PDF-1.7 sample'))]);
    $conversation->messages()->create([
        'role' => 'assistant',
        'content' => "# Sales\n\nThe finished report.",
        'tool_calls' => [['name' => 'deliver_report', 'result' => ['status' => 'delivered']]],
    ]);
    $params = ['assistant' => $assistant, 'conversation' => $conversation];
    $this->actingAs($user)->postJson(route('conversations.sendMessage', $params), ['message' => ['content' => '/export-pdf']])->assertOk();
    $export = ReportExport::sole();
    expect($export->status)->toBe(ReportExportStatus::Failed);
    $this->getJson(route('conversations.show', $params))->assertJsonFragment(['content' => "# Sales\n\nThe finished report."]);

    $this->postJson(route('conversations.reportExports.retry', [...$params, 'reportExport' => $export]))->assertOk();
    expect($export->refresh()->status)->toBe(ReportExportStatus::Ready);
});

it('returns an ordinary report in chat without creating an export', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    fakeTurn(finalAnswerResponse("# Report\n\nFinished."), finalAnswerResponse('A regular answer.'));
    $params = ['assistant' => $assistant, 'conversation' => $conversation];

    $result = $this->actingAs($user)->postJson(route('conversations.sendMessage', $params), [
        'message' => ['content' => 'Write the report.'],
    ])->assertOk()->assertJsonPath('content', "# Report\n\nFinished.")
        ->assertJsonMissingPath('reportExport')->json();
    expect($result['assistantMessageId'])->toBe($conversation->messages()->deliveredReports()->sole()->id);

    $this->postJson(route('conversations.sendMessage', $params), ['message' => ['content' => 'Quick follow-up.']])
        ->assertOk()->assertJsonMissingPath('reportExport');
    $this->assertDatabaseCount('report_exports', 0);
    Queue::assertNotPushed(GenerateReportPdf::class);
});

it('registers a full review PDF only when the assistant calls the export tool', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    $server = McpServer::factory()->for($user)->create(['name' => 'Office', 'url' => 'https://fake-mcp.test/mcp', 'capabilities' => offeringSkills()]);
    $connection = $server->assistantMcpServers()->create(['assistant_id' => $assistant->id]);
    $connection->skills()->create(['name' => 'sales-performance-review']);
    fakeMcpServer($server->url, offeringSkills(), skills: [
        'sales-performance-review' => ['SKILL.md' => 'Before handing in the finished report, call export_report_pdf with mode new.'],
    ], skillMetadata: ['sales-performance-review' => ['long-task' => 'true']]);
    $report = "# Sales\n\nThe quarter improved.";
    fakeTurn(
        toolCallResponse('call_1', 'open_skill', ['skill' => 'office__sales-performance-review']),
        finalAnswerResponse('I am waiting for the findings.'),
        toolCallResponse('call_2', 'export_report_pdf', ['mode' => 'new']),
        toolCallResponse('call_3', 'deliver_report', ['report' => $report]),
    );

    $this->actingAs($user)->postJson(route('conversations.sendMessage', ['assistant' => $assistant, 'conversation' => $conversation]), [
        'message' => ['content' => 'Give me the full sales review.'],
    ])->assertOk()->assertJsonMissingPath('reportExport');

    $this->assertDatabaseCount('report_exports', 0);
    Queue::assertNotPushed(GenerateReportPdf::class);
    $question = $conversation->messages()->where('role', 'user')->sole();

    app(ChatTurnRunner::class)->run(new IncomingChatMessage(
        channel: app(WebChat::class),
        assistantUser: $conversation->assistantUser(),
        conversation: $conversation,
        content: 'Here are the findings.',
        continuation: new SubagentContinuation($question, SubagentKind::Researcher, now()->addMinute()),
    ));

    $export = ReportExport::sole();
    expect($export->request_message_id)->toBe($question->id)
        ->and($export->reportMessage->content)->toBe($report);
    Queue::assertPushed(GenerateReportPdf::class, 1);
});

it('shows an older report without a PDF and reuses its export across repeated commands', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    Http::fake();
    $ordinary = $conversation->messages()->create(['role' => 'assistant', 'content' => 'A regular reply.']);
    $report = $conversation->messages()->create([
        'role' => 'assistant',
        'content' => "# Older report\n\nThe answer.",
        'tool_calls' => [['name' => 'deliver_report', 'result' => ['status' => 'delivered']]],
    ]);
    $params = ['assistant' => $assistant, 'conversation' => $conversation];
    $url = route('conversations.sendMessage', $params);

    $history = $this->actingAs($user)->getJson(route('conversations.show', $params))->assertOk()->json('messages');
    expect(collect($history)->firstWhere('id', $report->id))->toHaveKeys(['isReport', 'reportExport'])
        ->and(collect($history)->firstWhere('id', $report->id)['reportExport'])->toBeNull()
        ->and(collect($history)->firstWhere('id', $ordinary->id))->not->toHaveKey('isReport');
    Queue::assertNothingPushed();

    $command = ['message' => ['content' => '/export-pdf']];
    $record = $this->postJson($url, $command)->assertOk()
        ->assertJsonPath('reportExport.reportMessageId', $report->id)
        ->assertJsonPath('reportExport.status', 'queued')->json('reportExport');
    $this->postJson($url, $command)
        ->assertOk()->assertJsonPath('reportExport.id', $record['id']);
    Http::assertNothingSent();
    Queue::assertPushed(GenerateReportPdf::class, 1);
    expect(ReportExport::sole()->id)->toBe($record['id']);
});

it('returns the existing report export even when the same turn delivers a new report', function () {
    [$user, $assistant, $conversation] = setUpAgentAssistant();
    Queue::fake([GenerateReportPdf::class]);
    $report = $conversation->messages()->create([
        'role' => 'assistant',
        'content' => "# Sales Review\n\nThe answer.",
        'tool_calls' => [['name' => 'deliver_report', 'result' => ['status' => 'delivered']]],
    ]);
    $params = ['assistant' => $assistant, 'conversation' => $conversation];
    $url = route('conversations.sendMessage', $params);
    $record = $this->actingAs($user)
        ->postJson($url, ['message' => ['content' => '/export-pdf']])->assertOk()->json('reportExport');
    $newReport = "# Quarterly Sales\n\nSales increased.";
    fakeTurn(
        toolCallResponse('call_1', 'export_report_pdf', ['mode' => 'title', 'title' => 'Sales Review']),
        toolCallResponse('call_2', 'deliver_report', ['report' => $newReport]),
    );

    $response = $this->postJson($url, [
        'message' => ['content' => 'Export the Sales Review as PDF and write a new quarterly sales report.'],
    ])->assertOk()->assertJsonPath('content', $newReport)
        ->assertJsonPath('reportExport.id', $record['id'])
        ->assertJsonPath('reportExport.reportMessageId', $report->id);

    expect($response->json('assistantMessageId'))->toBe($conversation->messages()->deliveredReports()->latest('id')->firstOrFail()->id);
    Queue::assertPushed(GenerateReportPdf::class, 1);
});
