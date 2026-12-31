import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import type { ChildProcessByStdio } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import process from 'node:process';
import type { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { clearTimeout, setTimeout } from 'node:timers';

type Chrome = ChildProcessByStdio<null, null, Readable>;

/** The methods of the Chrome DevTools Protocol that printing uses, with what each one answers. */
interface ChromeAnswers {
	'Target.createTarget': { targetId: string };
	'Target.attachToTarget': { sessionId: string };
	'Page.navigate': { errorText?: string };
	'Runtime.evaluate': { result: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } };
	'Page.printToPDF': { data: string };
}

/** What Chrome sends: the answer to a call, which has its id, or an event. */
interface ChromeMessage {
	id?: number;
	result?: unknown;
	error?: { message: string };
}

interface PendingCall {
	resolve: (result: unknown) => void;
	reject: (error: Error) => void;
}

const browsers = [
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/google-chrome-stable',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
];
const assetTypes: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const policy = "default-src 'none'; script-src 'self'; connect-src 'self'; img-src data:; font-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'";

const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

function servePrintView(html: Buffer, document: Buffer, token: string) {
	const answer = async (request: IncomingMessage, response: ServerResponse) => {
		const reply = (type: string, body: Buffer) => response.writeHead(200, {
			'Content-Type': type, 'Content-Security-Policy': policy, 'Cache-Control': 'no-store',
		}).end(body);
		try {
			if (request.url === `/${token}/`) return reply('text/html; charset=utf-8', html);
			if (request.url === `/${token}/document.json`) return reply('application/json', document);
			const file = /^\/build\/assets\/([\w.-]+)$/.exec(request.url ?? '')?.[1];
			const type = file && assetTypes[extname(file)];
			if (type) return reply(type, await readFile(join('public/build/assets', file)));
			return response.writeHead(404).end();
		} catch (error) {
			process.stderr.write(messageOf(error) + '\n');
			return response.writeHead(500).end();
		}
	};
	return createServer((request, response) => void answer(request, response));
}

async function chromeSocket(browser: Chrome) {
	const url = await new Promise<string>((resolve, reject) => {
		let output = '';
		browser.stderr.setEncoding('utf8').on('data', (chunk: string) => {
			output = (output + chunk).slice(-8192);
			const address = /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/\S+)\s/.exec(output)?.[1];
			if (address) resolve(address);
		});
		browser.once('error', reject);
		browser.once('exit', (code, signal) => reject(new Error(`Chrome exited (${signal ?? code ?? 'unknown'}). ${output.trim()}`)));
	});
	return new globalThis.WebSocket(url);
}

async function print(socket: WebSocket, url: string) {
	const waiting = new Map<number, PendingCall>();
	let id = 0;
	const disconnect = () => {
		for (const { reject } of waiting.values()) reject(new Error('Chrome disconnected.'));
		waiting.clear();
	};
	socket.addEventListener('close', disconnect, { once: true });
	socket.addEventListener('message', ({ data }: MessageEvent<string>) => {
		const message = JSON.parse(data) as ChromeMessage;
		const pending = message.id !== undefined && waiting.get(message.id);
		if (!pending || message.id === undefined) return;
		waiting.delete(message.id);
		if (message.error) pending.reject(new Error(message.error.message));
		else pending.resolve(message.result);
	});

	await new Promise<unknown>((resolve, reject) => {
		socket.addEventListener('open', resolve, { once: true });
		socket.addEventListener('error', () => reject(new Error('Could not connect to Chrome.')), { once: true });
	});
	const send = <Method extends keyof ChromeAnswers>(method: Method, params: object, sessionId?: string) => new Promise<unknown>((resolve, reject) => {
		waiting.set(++id, { resolve, reject });
		socket.send(JSON.stringify({ id, method, params, sessionId }));
	}) as Promise<ChromeAnswers[Method]>;

	const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
	const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
	const { errorText } = await send('Page.navigate', { url }, sessionId);
	if (errorText) throw new Error(`Could not open the print document: ${errorText}`);
	let isReady = false;
	while (!isReady) {
		const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: 'window.reportReady', awaitPromise: true, returnByValue: true }, sessionId);
		if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
		isReady = result.value === true;
		if (!isReady) await delay(50);
	}

	const { data } = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true }, sessionId);
	return Buffer.from(data, 'base64');
}

async function main() {
	const binary = process.env.REPORT_PDF_CHROME_BINARY || browsers.find(existsSync);
	if (!binary) throw new Error('Configure REPORT_PDF_CHROME_BINARY with the path of the Chrome or Chromium executable.');
	const html = await readFile('public/build/resources/js/reports/print.html');
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) chunks.push(chunk as Buffer);

	const token = randomUUID();
	const server = servePrintView(html, Buffer.concat(chunks), token);
	const profile = await mkdtemp(join(tmpdir(), 'vera-report-'));
	let browser: Chrome | undefined;
	let socket: WebSocket | undefined;
	let timer: NodeJS.Timeout | undefined;
	try {
		const listening = once(server, 'listening');
		server.listen(0, '127.0.0.1');
		await listening;
		const chrome = spawn(binary, [
			'--headless',
			'--remote-debugging-port=0',
			`--user-data-dir=${profile}`,
			'--no-first-run',
			'--no-default-browser-check',
			'--disable-background-networking',
			'--disable-component-update',
			'--disable-extensions',
			'--disable-sync',
			'--use-mock-keychain',
			'--password-store=basic',
			'--force-prefers-reduced-motion',
			'about:blank',
		], {
			stdio: ['ignore', 'ignore', 'pipe'],
			env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
		});
		browser = chrome;
		// A server that listens on a port has an address with that port.
		const { port } = server.address() as AddressInfo;
		const opening = async () => {
			socket = await chromeSocket(chrome);
			return print(socket, `http://127.0.0.1:${port}/${token}/`);
		};
		const deadline = new Promise<never>((_resolve, reject) => {
			timer = setTimeout(() => reject(new Error('Timed out waiting for the print document.')), 55000);
		});
		process.stdout.write(await Promise.race([opening(), deadline]));
	} finally {
		clearTimeout(timer);
		socket?.close();
		if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
			const exited = once(browser, 'exit');
			browser.kill();
			await exited;
		}
		server.closeAllConnections();
		server.close();
		await rm(profile, { recursive: true, force: true, maxRetries: 3 });
	}
}

try {
	await main();
} catch (error) {
	process.stderr.write(messageOf(error) + '\n');
	process.exitCode = 1;
}
