import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readJson, toFormData } from '../../resources/js/utils/api.ts';

const respond = (body: unknown, status: number) => new Response(body === null ? null : JSON.stringify(body), { status });

test('a successful response gives its body, and one without a body an empty object', async () => {
	assert.deepEqual(await readJson(respond({ id: 4 }, 201)), { id: 4 });
	assert.deepEqual(await readJson(respond(null, 204)), {});
});

test('a failed response throws the server reason with the status', async () => {
	await assert.rejects(readJson(respond({ message: 'They are busy' }, 409)), { message: 'They are busy', status: 409 });
});

test('a validation error names every failing field and keeps them apart by name', async () => {
	const body = { message: 'The name field is required. (and 1 more error)', errors: { name: ['The name field is required.'], price: ['The price must be a number.'] } };

	await assert.rejects(readJson(respond(body, 422)), { message: 'The name field is required. The price must be a number.', status: 422, errors: body.errors });
});

test('a failed response that is not JSON throws with an empty message, so the caller can word its own', async () => {
	await assert.rejects(readJson(new Response('<html>', { status: 502 })), { message: '', status: 502 });
});

test('a form body leaves out the fields without a value and keeps the empty and false ones', () => {
	const form = toFormData({ name: 'Vera', description: null, image: undefined, note: '', hovers: false });

	assert.deepEqual([...form], [['name', 'Vera'], ['note', ''], ['hovers', 'false']]);
});
